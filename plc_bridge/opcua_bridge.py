"""
OPC UA ↔ PLC ↔ Supabase 통합 브릿지

┌──────────────┐   OPC UA   ┌─────────────────┐   MC Protocol   ┌──────────┐
│ Factory I/O  │◄──────────►│  opcua_bridge   │◄───────────────►│ GX Sim3  │
│  (3D 씬)     │            │                 │                 │ (래더)   │
└──────────────┘            │        ↓        │                 └──────────┘
                            │     Supabase    │
                            │        ↓        │
                            └─────────────────┘
                                     ↓
                                  [웹 대시보드]

═══════════════════════════════════════════════════════════════════════════
 ⚠️ 웹과의 계약 (이것만 지키면 대시보드가 알아서 동작함)
═══════════════════════════════════════════════════════════════════════════

[ 브릿지가 READ 하는 것 ]
  orders              : status='대기' 인 주문 → PLC에 전송 후 '생산중' 으로 변경
                        status='생산중' 주문의 target_qty 달성 → '완료' 로 변경

[ 브릿지가 WRITE 하는 것 ]
  factory_status (id=1, 단일 행, UPDATE만)
    ├─ current_process : string  ("대기"/"비전 검사..." 등, 에러 시 "⚠️ 에러: ...")
    ├─ good_qty        : int     (D20)
    ├─ defect_qty      : int     (D21)
    ├─ current_weight  : numeric (D50, 단위 g)
    └─ updated_at      : ISO timestamp ← 웹이 이 값으로 "브릿지 연결 상태" 감지함!
                                         최소 1초에 1번 이상 업데이트 필수.

  io_status (id=1, 단일 행, UPDATE만)
    ├─ x010_emergency, x020_supply_sensor, x021_vision_sensor : bool
    ├─ y020_supply_cylinder ~ y050_elevator                  : bool (12개)
    ├─ m10_system_start, m101_good, m102_defect, m500_hmi_alarm : bool
    ├─ d200_weight       : numeric  (컬럼 이름은 d200이지만 실제로 D50 값 저장.
    │                                공정 설계 확정 전까진 그대로 사용)
    ├─ c1_good_count     : int      (= good_qty 와 동일값)
    ├─ c2_defect_count   : int      (= defect_qty 와 동일값)
    ├─ defect_screw_count, defect_scratch_count : int (누적, 유형별)
    └─ updated_at        : ISO timestamp

  production_logs (INSERT, 이벤트 기록)
    이벤트 발생 시마다 1 row INSERT:
    ├─ event_type   : "good" | "defect_screw" | "defect_scratch"
    │                 | "error" | "process_change" | "weight_check"
    ├─ process_step : int (0~6)
    ├─ description  : string  (한글 설명, 예: "양품 생산 (누적 42)")
    ├─ order_id     : uuid (현재 '생산중' orders.id, 없으면 null)
    ├─ defect_type  : "screw" | "scratch" (defect 이벤트일 때)
    └─ weight       : numeric (weight_check 이벤트일 때)

[ 쓰기 주기 ]
  Factory I/O ↔ PLC 비트 동기화  : IO_SYNC_INTERVAL (기본 20ms)
  Supabase factory_status 업데이트 : POLL_INTERVAL (기본 1s)

⚙️ 런타임 설정 (DB 기반)
  PLC IP/포트, OPC UA 엔드포인트, 위 주기 값들은 모두 Supabase 의
  bridge_settings 테이블(id=1) 에서 로드합니다. 웹 대시보드의 "브릿지 설정"
  탭에서 수정 가능. config.py 의 값은 폴백 기본값으로만 사용.
  설정 변경은 다음 폴링 주기에 자동 반영 (PLC IP 변경 시 자동 재연결).

[ macOS 로컬 개발 ]
  GX Sim3 가 macOS 에서 안 돌아가므로, 환경변수 MOCK_PLC=1 을 세팅하면
  내부 _MockPLC 가 pymcprotocol 대신 사용돼 PLC 통신 없이도 OPC UA 서버 기동 +
  Supabase factory_status 의 updated_at 이 1초마다 갱신되는 것만 확인 가능.
"""

import asyncio
import os
import sys
from typing import Optional

import pymcprotocol
from asyncua import Server, ua
from supabase import Client, create_client

# config.py 가 번들 인식하는 올바른 .env 경로로 load_dotenv 호출 후 환경변수 주입.
from bridge import PLCBridge
from config import (
    OPCUA_SERVER_NAME,
    FI_TO_PLC, PLC_TO_FI,
    make_plc,
    V2_ONLY, D_CURRENT_QTY_V2,
)
from settings import BridgeSettings  # PLC IP/포트, OPC UA 엔드포인트, 주기 등 DB 로딩

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY")
MOCK_PLC = os.getenv("MOCK_PLC", "0") == "1"


# ══════════════════════════════════════════════════════════════════════════
#  macOS 로컬 개발용 스텁: pymcprotocol.Type3E 인터페이스를 흉내내는 메모리 PLC
# ══════════════════════════════════════════════════════════════════════════
class _MockPLC:
    """실제 PLC 없이 브릿지 동작을 확인할 때 사용. 값은 전부 0 으로 반환."""

    def __init__(self) -> None:
        self._words: dict[str, int] = {}
        self._bits: dict[str, int] = {}

    def connect(self, ip: str, port: int) -> None:
        print(f"[MOCK PLC] 가짜 연결: {ip}:{port}")

    def close(self) -> None:
        pass

    def batchread_wordunits(self, headdevice: str, readsize: int) -> list:
        return [self._words.get(a, 0) for a in self._seq_words(headdevice, readsize)]

    def batchwrite_wordunits(self, headdevice: str, values: list) -> None:
        for a, v in zip(self._seq_words(headdevice, len(values)), values):
            self._words[a] = int(v)

    def batchread_bitunits(self, headdevice: str, readsize: int) -> list:
        return [self._bits.get(a, 0) for a in self._seq_bits(headdevice, readsize)]

    def batchwrite_bitunits(self, headdevice: str, values: list) -> None:
        for a, v in zip(self._seq_bits(headdevice, len(values)), values):
            self._bits[a] = int(v) & 1

    @staticmethod
    def _seq_words(head: str, count: int) -> list:
        prefix, num = head[0], int(head[1:])
        return [f"{prefix}{num + i}" for i in range(count)]

    @staticmethod
    def _seq_bits(head: str, count: int) -> list:
        # Mitsubishi X/Y/M 주소는 8진수. "Y020" → 다음은 "Y021"
        prefix, rest = head[0], head[1:]
        width = len(rest)
        start = int(rest, 8)
        return [f"{prefix}{oct(start + i)[2:].zfill(width)}" for i in range(count)]


# ══════════════════════════════════════════════════════════════════════════
#  OPCUABridge: PLCBridge 를 상속해서 Supabase 로직을 재사용하고
#  앞단에 OPC UA 서버 + 고주파 I/O 동기화 루프를 추가
# ══════════════════════════════════════════════════════════════════════════
class OPCUABridge(PLCBridge):
    """
    3방향 동기화 브릿지:
      Factory I/O  ←OPC UA→  이 클래스  ←MC Protocol→  GX Sim3
                                 ↓
                             Supabase
    """

    def __init__(self) -> None:
        # PLCBridge.__init__ 은 _connect_plc() 를 자동 호출하므로
        # 여기서는 상위를 호출하지 않고 상태만 수동 초기화함.
        self.sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        # 런타임 설정 (PLC IP, OPC UA endpoint, 주기들...) — DB 우선, 폴백 config.py
        self.settings: BridgeSettings = BridgeSettings.load(self.sb)
        self.plc = _MockPLC() if MOCK_PLC else make_plc()

        # PLCBridge 변화 감지용 상태
        self.prev_good_qty: Optional[int] = None
        self.prev_defect_qty: Optional[int] = None
        self.prev_error_code = 0
        self.prev_process_step = -1
        self.prev_weight = 0.0
        # v2.0 NG 플래그 상승엣지 감지용 (_track_v2_defects 에서 사용)
        self.prev_v2_flags: dict[str, bool] = {
            "m21_v1_ng": False,
            "x017_v2_ng": False,
            "loadcell_fail": False,
        }
        self.current_order_id: Optional[str] = None
        self.last_order_sync = 0.0

        # OPC UA 서버 상태
        self.opc_server: Optional[Server] = None
        self.opc_ns: int = 0
        self.opc_nodes: dict = {}

        # PLC 접근 직렬화용 락 (첫 acquire 시점의 이벤트 루프에 바인딩)
        self.plc_lock: Optional[asyncio.Lock] = None

    # ══════════════════════════════════════════
    #  1. OPC UA 서버 기동
    # ══════════════════════════════════════════
    async def start_opcua_server(self) -> None:
        endpoint = self.settings.opcua_endpoint
        namespace = self.settings.opcua_namespace

        server = Server()
        await server.init()
        server.set_endpoint(endpoint)
        server.set_server_name(OPCUA_SERVER_NAME)
        # Factory I/O OPC UA Client 는 NoSecurity 로 붙으면 됨
        server.set_security_policy([ua.SecurityPolicyType.NoSecurity])

        ns = await server.register_namespace(namespace)
        self.opc_ns = ns

        objects = server.nodes.objects
        sensors = await objects.add_folder(ns, "Sensors")
        actuators = await objects.add_folder(ns, "Actuators")

        # Sensors: Factory I/O 가 쓰고, 브릿지가 읽어서 PLC X 비트로 전달
        for fi_tag in FI_TO_PLC.keys():
            name = fi_tag.split("/")[-1]  # "Sensor/EmergencyStop" → "EmergencyStop"
            node = await sensors.add_variable(ns, name, False)
            await node.set_writable()
            self.opc_nodes[fi_tag] = node

        # Actuators: 브릿지가 PLC Y 비트 읽어서 쓰고, Factory I/O 가 읽어감
        for fi_tag in PLC_TO_FI.values():
            name = fi_tag.split("/")[-1]
            node = await actuators.add_variable(ns, name, False)
            self.opc_nodes[fi_tag] = node

        self.opc_server = server
        await server.start()
        print(f"[OPC UA] 서버 시작: {endpoint}")
        print(f"  Namespace idx: {ns} ({namespace})")
        print(f"  Sensors  ({len(FI_TO_PLC)}): {list(FI_TO_PLC.keys())}")
        print(f"  Actuators({len(PLC_TO_FI)}): {list(PLC_TO_FI.values())}")

    # ══════════════════════════════════════════
    #  2. PLC 연결
    # ══════════════════════════════════════════
    def connect_plc(self) -> None:
        if MOCK_PLC:
            print("[PLC] MOCK 모드 — 실제 PLC 연결 생략")
            self.plc.connect(self.settings.plc_ip, self.settings.plc_port)
            return
        # bridge.py 의 지수 백오프 재연결 로직 그대로 사용 (self.settings 참조)
        self._connect_plc()

    def _reconnect_plc(self) -> None:
        # MOCK 모드에서는 재연결 필요 없음
        if MOCK_PLC:
            return
        super()._reconnect_plc()

    # ══════════════════════════════════════════
    #  3. 고주파 I/O 동기화 (Factory I/O ↔ PLC)
    # ══════════════════════════════════════════
    async def loop_io_sync(self) -> None:
        if self.plc_lock is None:
            self.plc_lock = asyncio.Lock()

        print(f"[IO] Factory I/O ↔ PLC 동기화 시작 "
              f"({self.settings.io_sync_interval * 1000:.0f}ms)")

        error_printed = False
        while True:
            try:
                async with self.plc_lock:
                    # (a) FI → PLC: OPC UA 센서 노드 → X 비트
                    for fi_tag, plc_addr in FI_TO_PLC.items():
                        val = bool(await self.opc_nodes[fi_tag].read_value())
                        await asyncio.to_thread(
                            self.plc.batchwrite_bitunits,
                            plc_addr, [1 if val else 0],
                        )
                    # (b) PLC → FI: Y 비트 → OPC UA 액추에이터 노드
                    for plc_addr, fi_tag in PLC_TO_FI.items():
                        bits = await asyncio.to_thread(
                            self.plc.batchread_bitunits, plc_addr, 1,
                        )
                        await self.opc_nodes[fi_tag].write_value(bool(bits[0]))
                error_printed = False

            except (ConnectionError, OSError, BrokenPipeError) as e:
                if not error_printed:
                    print(f"[IO] PLC 연결 오류: {e} → Supabase 루프의 재연결 대기")
                    error_printed = True
                await asyncio.sleep(1.0)
            except Exception as e:
                if not error_printed:
                    print(f"[IO] 오류: {e}")
                    error_printed = True

            # 주기는 매 사이클 self.settings 에서 다시 읽음 → UI 변경 즉시 반영
            await asyncio.sleep(self.settings.io_sync_interval)

    # ══════════════════════════════════════════
    #  4. 저주파 Supabase 동기화 (1초 주기)
    # ══════════════════════════════════════════
    async def _reload_settings(self) -> None:
        """
        DB 에서 설정 다시 읽고, 변경 감지 시 필요한 액션 수행.
        - PLC IP/포트 변경 → 재연결 (락 안에서)
        - OPC UA 엔드포인트 변경 → 경고만 (런타임 재시작은 어렵기 때문에 사용자에게 안내)
        - 주기/모드 변경 → self.settings 갱신만으로 다음 사이클부터 자동 적용
        """
        new = await asyncio.to_thread(BridgeSettings.load, self.sb)
        prev = self.settings
        diff = new.diff(prev)
        if not diff:
            self.settings = new
            return

        for k, (a, b) in diff.items():
            print(f"  [설정] {k}: {a} → {b}")

        self.settings = new

        if new.requires_plc_reconnect(prev) and not MOCK_PLC:
            print("[설정] PLC 접속 정보 변경 → 재연결")
            assert self.plc_lock is not None
            async with self.plc_lock:
                await asyncio.to_thread(self._reconnect_plc)
                await asyncio.to_thread(self.init_state)

        if new.requires_opcua_restart(prev):
            print("[설정] OPC UA 엔드포인트/네임스페이스 변경 — 적용하려면 브릿지 재시작 필요")

    async def loop_supabase_sync(self) -> None:
        if self.plc_lock is None:
            self.plc_lock = asyncio.Lock()

        print(f"[SB] Supabase 동기화 시작 ({self.settings.poll_interval}s 주기)")

        # 초기 상태 세팅 (가짜 이벤트 방지)
        async with self.plc_lock:
            await asyncio.to_thread(self.init_state)

        while True:
            try:
                # ── 설정 reload (변경 시 PLC 재연결까지) ──
                await self._reload_settings()

                # ── 일시정지 모드 ──
                if not self.settings.bridge_enabled:
                    await asyncio.sleep(self.settings.poll_interval)
                    continue

                # PLC 읽기 (락 잠그고 순차)
                async with self.plc_lock:
                    if V2_ONLY:
                        # v2 전용: v2 주소만 읽고 모든 값 파생 (bridge.py 와 동일)
                        # 연결 끊김 감지용 raw 프로브 → ConnectionError 전파
                        await asyncio.to_thread(
                            self.plc.batchread_wordunits, D_CURRENT_QTY_V2, 1,
                        )
                        v2_bits = await asyncio.to_thread(self.read_v2_io)
                        production = self.production_from_v2(v2_bits)
                        weight = self.weight_from_v2(v2_bits)
                        error = {"code": 0, "message": "정상"}
                        io_bits: dict = {}
                        process_step = self._estimate_process_step(v2_bits)
                        if 0 <= process_step <= 6:
                            v2_bits["current_step"] = process_step
                    else:
                        production = await asyncio.to_thread(self.read_production)
                        weight = await asyncio.to_thread(self.read_weight)
                        error = await asyncio.to_thread(self.read_error)
                        io_bits = await asyncio.to_thread(self.read_io_bits)
                        process_step = await asyncio.to_thread(
                            self.read_process_step, io_bits,
                        )
                        v2_bits = {}
                        try:
                            v2_bits = await asyncio.to_thread(self.read_v2_io)
                            if 0 <= process_step <= 6:
                                v2_bits["current_step"] = process_step
                        except Exception as e:
                            print(f"  [V2 읽기] 부분 실패: {e}")

                # Supabase 쓰기 (PLC 안 건드리므로 락 해제)
                await asyncio.to_thread(
                    self.detect_and_log_changes,
                    production, error, process_step, weight, io_bits,
                )
                await asyncio.to_thread(
                    self.update_factory_status,
                    production, weight, error, process_step,
                )
                await asyncio.to_thread(
                    self.update_io_status, io_bits, production, weight, v2_bits,
                )
                await asyncio.to_thread(self._track_v2_defects, v2_bits)

                # 주문 동기화는 내부적으로 PLC 쓰기 가능 → 락 필요
                async with self.plc_lock:
                    await asyncio.to_thread(self.sync_orders, production)

            except (ConnectionError, OSError, BrokenPipeError) as e:
                print(f"[SB] PLC 연결 오류: {e} → 재연결")
                async with self.plc_lock:
                    await asyncio.to_thread(self._reconnect_plc)
                    await asyncio.to_thread(self.init_state)
            except Exception as e:
                print(f"[SB] 오류: {e}")

            await asyncio.sleep(self.settings.poll_interval)

    # ══════════════════════════════════════════
    #  엔트리포인트
    # ══════════════════════════════════════════
    async def run(self) -> None:
        await self.start_opcua_server()
        self.connect_plc()
        try:
            await asyncio.gather(
                self.loop_io_sync(),
                self.loop_supabase_sync(),
            )
        finally:
            if self.opc_server is not None:
                try:
                    await self.opc_server.stop()
                except Exception:
                    pass


def main() -> None:
    # 번들(.app/.exe) 실행 시 stdout 이 line-buffered 가 아니면 부모(트레이 앱)에서
    # 로그 스트림을 실시간으로 못 받는다. 명시적으로 line buffering 켠다.
    try:
        sys.stdout.reconfigure(line_buffering=True)
        sys.stderr.reconfigure(line_buffering=True)
    except Exception:
        pass

    print(f"[BRIDGE] 진입 (frozen={getattr(sys, 'frozen', False)}, cwd={os.getcwd()})", flush=True)

    if not SUPABASE_URL or not SUPABASE_KEY:
        print("[에러] .env 파일에 SUPABASE_URL, SUPABASE_SERVICE_KEY 설정 필요", flush=True)
        sys.exit(1)

    bridge = OPCUABridge()
    try:
        asyncio.run(bridge.run())
    except KeyboardInterrupt:
        print("\n[종료] Ctrl+C", flush=True)


if __name__ == "__main__":
    main()

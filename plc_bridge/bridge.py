"""
PLC ↔ Supabase 실시간 브릿지 v2  [레퍼런스 구현]
pymcprotocol로 PLC 데이터를 읽어 Supabase에 동기화

⚠️ 이 파일은 Factory I/O 연동이 없는 "PLC 단독" 버전입니다.
   Factory I/O + OPC UA 통합은 opcua_bridge.py 에서 구현하세요.
   이 파일의 Supabase 쓰기 로직(update_factory_status, insert_production_log,
   detect_and_log_changes, sync_orders)은 opcua_bridge.py 에서 그대로 재사용
   가능합니다.

사용법:
  1) .env 파일에 SUPABASE_URL, SUPABASE_SERVICE_KEY 설정
  2) python bridge.py
  3) 대시보드에서 실시간 확인

동작:
  - 1초마다 PLC 상태 읽기 → factory_status, io_status 업데이트
  - 양품/불량 카운트 변화 감지 → production_logs 자동 기록
  - 에러코드 변화 감지 → production_logs에 에러/복구 이벤트 기록
  - 5초마다 주문 상태 동기화 (Supabase → PLC)
  - PLC/Supabase 연결 끊김 시 자동 재연결 (지수 백오프)

⚙️ 런타임 설정 (PLC IP/포트, 폴링 주기, USE_D110_PROCESS 등)은
   Supabase 의 bridge_settings 테이블에서 매 폴링마다 로드됩니다.
   웹 대시보드의 "브릿지 설정" 탭에서 값을 바꾸면 다음 폴링 주기에 자동 반영됨.
   DB 접근 실패 시 config.py 의 값으로 폴백.
"""

import os
import sys
import time
from datetime import datetime

import pymcprotocol
from supabase import create_client, Client

# config.py 가 .env 를 이미 번들-인식 경로로 로드함. 아래 import 한 번으로 env 주입됨.
from config import (
    RECONNECT_MAX_RETRIES, RECONNECT_BASE_DELAY,
    D_TARGET_QTY, D_CURRENT_QTY,
    D_WEIGHT, D_ERROR_CODE, D_PROCESS_STEP,
    WEIGHT_SCALE,
    X_BITS, Y_BITS, M_BITS,
    ERROR_CODES, PROCESS_STEPS, RECIPE_MAP,
    make_plc,
    # v2.0 시나리오 (PLC1~6 통합 매핑)
    V2_ONLY, D_TARGET_QTY_V2, D_CURRENT_QTY_V2,
    V2_INPUTS, V2_OUTPUTS, V2_DREGS, V2_DEFECT_TYPE_MAP,
)
from settings import BridgeSettings

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("[에러] .env 파일에 SUPABASE_URL, SUPABASE_SERVICE_KEY를 설정하세요.")
    sys.exit(1)


class PLCBridge:
    """PLC ↔ Supabase 실시간 동기화 브릿지"""

    def __init__(self):
        # ── Supabase 클라이언트 ──
        self.sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

        # ── 런타임 설정 (DB → 매 루프 갱신) ──
        self.settings: BridgeSettings = BridgeSettings.load(self.sb)

        # ── PLC 연결 ──
        self.plc = pymcprotocol.Type3E()
        self._connect_plc()

        # ── 이전 상태 (변화 감지용) ──
        self.prev_good_qty: int | None = None   # None = 초기화 전
        self.prev_defect_qty: int | None = None
        self.prev_error_code = 0
        self.prev_process_step = -1
        self.prev_weight = 0.0
        # v2.0 NG 플래그 상승엣지 감지용
        self.prev_v2_flags: dict[str, bool] = {
            "m21_v1_ng": False,
            "x017_v2_ng": False,
            "loadcell_fail": False,
        }

        # ── 현재 주문 ──
        self.current_order_id: str | None = None

        # ── 타이머 ──
        self.last_order_sync = 0.0

    # ══════════════════════════════════════════
    #  연결 관리
    # ══════════════════════════════════════════

    def _connect_plc(self):
        """PLC 연결 (재연결 지원).
        - PLC 시리즈/프레임 (Type3E/4E, ASCII/binary 등): config.make_plc() — .env 의 PLC_TYPE/PLC_FRAME
        - IP / 포트: self.settings (DB: bridge_settings, 웹 UI 에서 수정 가능)
        """
        ip = self.settings.plc_ip
        port = self.settings.plc_port
        for attempt in range(1, RECONNECT_MAX_RETRIES + 1):
            try:
                print(f"[PLC] {ip}:{port} 연결 중... (시도 {attempt})")
                self.plc = make_plc()
                self.plc.connect(ip, port)
                print(f"[PLC] 연결 완료")
                return
            except Exception as e:
                delay = min(RECONNECT_BASE_DELAY * (2 ** (attempt - 1)), 60)
                print(f"[PLC] 연결 실패: {e} → {delay:.0f}초 후 재시도")
                time.sleep(delay)
        print("[PLC] 최대 재시도 횟수 초과. 종료합니다.")
        sys.exit(1)

    def _reconnect_plc(self):
        """PLC 재연결 (루프 중 끊김 시)"""
        print("[PLC] 연결 끊김 감지 → 재연결 시도")
        try:
            self.plc.close()
        except Exception:
            pass
        self._connect_plc()

    # ══════════════════════════════════════════
    #  PLC 읽기
    # ══════════════════════════════════════════

    def read_production(self) -> dict:
        """D20~D22: 생산 현황"""
        vals = self.plc.batchread_wordunits(D_CURRENT_QTY, 3)
        return {
            "good_qty": vals[0],
            "defect_qty": vals[1],
            "total_accumulated": vals[2],
        }

    def read_weight(self) -> float:
        """D50: 로드셀 측정값"""
        raw = self.plc.batchread_wordunits(D_WEIGHT, 1)[0]
        if WEIGHT_SCALE > 1:
            return raw / float(WEIGHT_SCALE)
        return float(raw)

    def read_error(self) -> dict:
        """D100: 에러코드"""
        code = self.plc.batchread_wordunits(D_ERROR_CODE, 1)[0]
        return {
            "code": code,
            "message": ERROR_CODES.get(code, f"알 수 없는 에러({code})"),
        }

    def read_process_step(self, io_bits: dict | None = None) -> int:
        """현재 공정 단계 (D110 또는 I/O 신호 기반 추정)"""
        if self.settings.use_d110_process:
            return self.plc.batchread_wordunits(D_PROCESS_STEP, 1)[0]
        # D110 미사용 → I/O 신호로 공정 단계 추정
        return self._estimate_process_step(io_bits)

    def _estimate_process_step(self, io_bits: dict | None) -> int:
        """
        Y출력/M릴레이 신호 기반 공정 단계 추정
        우선순위 역순 (뒤쪽 공정이 높은 우선순위)
          - Y042(robot3) → 5: 적재+무게검사
          - Y041(robot2) → 4: 불량제거
          - Y030~Y035(conv) → 3: 컨베이어 이송
          - X021(vision) → 2: 비전검사
          - Y020(cylinder) → 1: 공급
          - M10(system) 켜져있는데 위 해당없음 → 0: 대기
        """
        if not io_bits:
            return self.prev_process_step if self.prev_process_step >= 0 else 0

        if io_bits.get("y042_robot3", False):
            return 5
        if io_bits.get("y041_robot2", False):
            return 4
        # 컨베이어 중 하나라도 동작 중
        conveyors = ["y030_conv1", "y031_conv2", "y032_conv3",
                      "y033_conv4", "y034_conv5", "y035_conv6"]
        if any(io_bits.get(c, False) for c in conveyors):
            return 3
        if io_bits.get("x021_vision_sensor", False):
            return 2
        if io_bits.get("y020_supply_cylinder", False):
            return 1
        return 0

    def read_io_bits(self) -> dict:
        """X/Y/M 비트 배치 읽기 (개별 읽기 대신 최적화)"""
        result = {}

        # X 입력 — 개수 적으므로 개별 읽기
        for addr, col in X_BITS.items():
            val = self.plc.batchread_bitunits(addr, 1)[0]
            result[col] = bool(val)

        # Y 출력 — Y020~Y050 배치 읽기
        y_addrs = sorted(Y_BITS.keys())
        if y_addrs:
            start = y_addrs[0]
            # 8진수 주소 차이 계산 (Y020~Y050)
            start_num = int(start[1:], 8)
            end_num = int(y_addrs[-1][1:], 8)
            count = end_num - start_num + 1
            try:
                y_vals = self.plc.batchread_bitunits(start, count)
                for addr, col in Y_BITS.items():
                    offset = int(addr[1:], 8) - start_num
                    if 0 <= offset < len(y_vals):
                        result[col] = bool(y_vals[offset])
                    else:
                        result[col] = False
            except Exception:
                # 배치 실패 시 개별 읽기 폴백
                for addr, col in Y_BITS.items():
                    val = self.plc.batchread_bitunits(addr, 1)[0]
                    result[col] = bool(val)

        # M 릴레이 — 주소가 떨어져 있으므로 개별 읽기
        for addr, col in M_BITS.items():
            val = self.plc.batchread_bitunits(addr, 1)[0]
            result[col] = bool(val)

        return result

    # ══════════════════════════════════════════
    #  PLC 쓰기
    # ══════════════════════════════════════════

    def write_order_to_plc(self, target_qty: int, recipe: int, mode: int = 0):
        """주문 정보 PLC에 전송.
        v2: D100=목표수량, D101=현재수량 0 리셋 (시나리오 Cnt_Target/Cnt_Current).
        legacy: D0~D2 + D20~22 리셋.
        """
        if V2_ONLY:
            self.plc.batchwrite_wordunits(D_TARGET_QTY_V2, [int(target_qty)])
            try:
                self.plc.batchwrite_wordunits(D_CURRENT_QTY_V2, [0])
            except Exception as e:
                print(f"[PLC←] D101 리셋 경고: {e}")
        else:
            # 생산 카운터 리셋
            self.plc.batchwrite_wordunits(D_CURRENT_QTY, [0, 0, 0])
            # 주문 설정
            self.plc.batchwrite_wordunits(D_TARGET_QTY, [target_qty, recipe, mode])

        # prev 카운터도 리셋 (가짜 이벤트 방지)
        self.prev_good_qty = 0
        self.prev_defect_qty = 0

        mode_str = "자동" if mode == 0 else "수동"
        product = RECIPE_MAP.get(recipe, f"레시피{recipe}")
        print(f"[PLC←] 주문 전송: {product} × {target_qty}개 ({mode_str})")

    def clear_error(self):
        """D100 에러코드 클리어"""
        self.plc.batchwrite_wordunits(D_ERROR_CODE, [0])
        print("[PLC←] 에러코드 클리어")

    # ══════════════════════════════════════════
    #  Supabase 업데이트
    # ══════════════════════════════════════════

    def _sb_safe(self, operation: str, func):
        """Supabase API 호출 래퍼 — 실패 시 로그 남기고 계속 진행"""
        try:
            return func()
        except Exception as e:
            print(f"  [SB 에러] {operation}: {e}")
            return None

    def update_factory_status(self, production: dict, weight: float,
                               error: dict, process_step: int):
        """factory_status 테이블 업데이트 (id=1)"""
        if error["code"] != 0:
            current_process = f"⚠️ 에러: {error['message']}"
        else:
            current_process = PROCESS_STEPS.get(process_step, f"단계 {process_step}")

        self._sb_safe("factory_status", lambda: (
            self.sb.table("factory_status").update({
                "good_qty": production["good_qty"],
                "defect_qty": production["defect_qty"],
                "current_weight": weight,
                "current_process": current_process,
                "updated_at": datetime.utcnow().isoformat(),
            }).eq("id", 1).execute()
        ))

    def update_io_status(self, io_bits: dict, production: dict,
                          weight: float, v2_bits: dict | None = None):
        """io_status 테이블 업데이트 (id=1)

        v2_bits: v2.0 시나리오 X/Y/M/D 비트/워드 (read_v2_io 결과). None 이면 기존만 씀.
        """
        data = {
            **io_bits,
            **(v2_bits or {}),
            "c1_good_count": production["good_qty"],
            "c2_defect_count": production["defect_qty"],
            "d200_weight": weight,
            "updated_at": datetime.utcnow().isoformat(),
        }
        self._sb_safe("io_status", lambda: (
            self.sb.table("io_status").update(data).eq("id", 1).execute()
        ))

    # ══════════════════════════════════════════
    #  v2.0 시나리오 — 다중 PLC (PLC1~6) 읽기
    # ══════════════════════════════════════════
    def read_v2_io(self, plcs: dict | None = None) -> dict:
        """V2_INPUTS/OUTPUTS/DREGS 매핑을 따라 모든 PLC 의 비트/워드를 읽음.

        Args:
            plcs: {plc_id: pymcprotocol_instance} dict.
                  None 이면 self.plc 단일 PLC 에서 모든 매핑을 시도 (개발/시뮬레이션 용).
                  실제 운용에서는 6대 PLC 인스턴스를 넘겨야 함.

        Returns:
            io_status 컬럼명 → 값 (bool 또는 int) 의 dict.
            연결되지 않은 PLC 의 매핑은 스킵하고 결과에 포함하지 않음.
        """
        result: dict = {}

        # 단일 PLC 모드 (시뮬레이션) — 모든 PLC ID 가 self.plc 를 가리킴
        if plcs is None:
            plcs = {pid: self.plc for pid in (1, 2, 3, 4, 5, 6)}

        for plc_id, plc in plcs.items():
            if plc is None:
                continue

            # ── 입력 + 메모리 비트 ──
            for addr, col in V2_INPUTS.get(plc_id, {}).items():
                try:
                    if addr.startswith(("X", "M", "Y")):
                        result[col] = bool(plc.batchread_bitunits(addr, 1)[0])
                except Exception as e:
                    print(f"  [V2 PLC{plc_id}] {addr}->{col} 읽기 실패: {e}")

            # ── 출력 비트 ──
            for addr, col in V2_OUTPUTS.get(plc_id, {}).items():
                try:
                    result[col] = bool(plc.batchread_bitunits(addr, 1)[0])
                except Exception as e:
                    print(f"  [V2 PLC{plc_id}] {addr}->{col} 읽기 실패: {e}")

            # ── D 워드 레지스터 ──
            for addr, col in V2_DREGS.get(plc_id, {}).items():
                try:
                    if addr.startswith("D"):
                        val = plc.batchread_wordunits(addr, 1)[0]
                        result[col] = int(val)
                    elif addr.startswith("M"):
                        # 일부 매핑은 단계 코드(M400 step_ng) 등 비트지만 정수처럼 해석
                        val = plc.batchread_bitunits(addr, 1)[0]
                        result[col] = int(bool(val))
                except Exception as e:
                    print(f"  [V2 PLC{plc_id}] {addr}->{col} 읽기 실패: {e}")

        # 분기 / 단계 추정 (편의)
        if result.get("m100_route_ok"):
            result["branch_route"] = "OK"
        elif result.get("m200_route_ng"):
            result["branch_route"] = "NG"

        return result

    # ══════════════════════════════════════════
    #  v2.0 단일 PLC 모드 — 생산량/무게 파생
    # ══════════════════════════════════════════
    def production_from_v2(self, v2_bits: dict) -> dict:
        """v2 D 레지스터에서 생산 현황 파생.
        good = D102(Cnt_OK), defect = D103(NG total), total = good+defect.
        """
        good = int(v2_bits.get("d102_ok_total", 0) or 0)
        defect = int(v2_bits.get("d103_ng_total", 0) or 0)
        return {
            "good_qty": good,
            "defect_qty": defect,
            "total_accumulated": good + defect,
        }

    def weight_from_v2(self, v2_bits: dict) -> float:
        """v2 로드셀 실측 (D502, 단위 g)."""
        return float(v2_bits.get("d502_weight_g", 0) or 0)

    def _track_v2_defects(self, v2_bits: dict):
        """v2.0 NG 플래그(M21/X017/로드셀 실패)의 상승엣지를 감지하면
        defect_analytics 누적 카운터를 1 증가."""
        defect_type = int(v2_bits.get("d300_defect_type", 0) or 0)

        cur_v1 = bool(v2_bits.get("m21_v1_ng", False))
        if cur_v1 and not self.prev_v2_flags["m21_v1_ng"]:
            self.update_defect_analytics("VISION1")
        self.prev_v2_flags["m21_v1_ng"] = cur_v1

        cur_v2 = bool(v2_bits.get("x017_v2_ng", False))
        if cur_v2 and not self.prev_v2_flags["x017_v2_ng"]:
            self.update_defect_analytics("VISION2", defect_type_code=defect_type)
        self.prev_v2_flags["x017_v2_ng"] = cur_v2

        # 로드셀 실패는 X018 ON 인데 |측정-예상| > 허용오차 일 때
        loadcell_done = bool(v2_bits.get("x018_loadcell_done", False))
        wg = float(v2_bits.get("d502_weight_g", 0) or 0)
        wg_exp = float(v2_bits.get("d504_weight_expected", 0) or 0)
        wg_tol = float(v2_bits.get("d506_weight_tolerance", 0) or 0)
        loadcell_fail = (
            loadcell_done and wg_exp > 0
            and abs(wg - wg_exp) > max(wg_tol, 0.001)
        )
        if loadcell_fail and not self.prev_v2_flags["loadcell_fail"]:
            self.update_defect_analytics("LOADCELL")
        self.prev_v2_flags["loadcell_fail"] = loadcell_fail

    def update_defect_analytics(self, stage: str, defect_type_code: int = 0):
        """defect_analytics 누적 카운터 +1.

        Args:
            stage: 'VISION1' | 'VISION2' | 'LOADCELL' | 'ROBOT1' | 'ROBOT2' | 'ROBOT3' | 'OTHER'
            defect_type_code: D300 코드 (1=핀벤딩, 2=크랙, 3=이물질, 4=치수). 0 이면 미분류.
        """
        col_stage = {
            "VISION1": "ng_v1_count",
            "VISION2": "ng_v2_count",
            "LOADCELL": "ng_loadcell_count",
            "ROBOT1": "ng_robot1_count",
            "ROBOT2": "ng_robot2_count",
            "ROBOT3": "ng_robot3_count",
        }.get(stage.upper(), "ng_other_count")
        col_type = V2_DEFECT_TYPE_MAP.get(defect_type_code)

        def _bump():
            row = self.sb.table("defect_analytics").select("*").eq("id", 1).single().execute().data
            if not row:
                return
            patch = {col_stage: int(row.get(col_stage, 0)) + 1}
            if col_type:
                patch[col_type] = int(row.get(col_type, 0)) + 1
            self.sb.table("defect_analytics").update(patch).eq("id", 1).execute()

        self._sb_safe("defect_analytics", _bump)

    def insert_production_log(self, event_type: str, process_step: int,
                               description: str, defect_type: str | None = None,
                               weight: float | None = None):
        """production_logs 테이블에 이벤트 기록"""
        row = {
            "event_type": event_type,
            "process_step": process_step,
            "description": description,
            "order_id": self.current_order_id,
        }
        if defect_type:
            row["defect_type"] = defect_type
        if weight is not None:
            row["weight"] = weight

        self._sb_safe("production_log", lambda: (
            self.sb.table("production_logs").insert(row).execute()
        ))

    # ══════════════════════════════════════════
    #  초기 상태 동기화
    # ══════════════════════════════════════════

    def init_state(self):
        """
        브릿지 시작 시 PLC 현재값으로 prev 초기화
        → 재시작해도 가짜 이벤트 발생 안 함
        """
        if V2_ONLY:
            v2 = self.read_v2_io()
            production = self.production_from_v2(v2)
            weight = self.weight_from_v2(v2)
            self.prev_good_qty = production["good_qty"]
            self.prev_defect_qty = production["defect_qty"]
            self.prev_error_code = 0
            self.prev_weight = weight
            self.prev_process_step = 0
            print(f"[초기화/v2] 양품={self.prev_good_qty}, 불량={self.prev_defect_qty}, "
                  f"무게={weight:.1f}g")
            return

        production = self.read_production()
        error = self.read_error()
        weight = self.read_weight()

        self.prev_good_qty = production["good_qty"]
        self.prev_defect_qty = production["defect_qty"]
        self.prev_error_code = error["code"]
        self.prev_weight = weight

        if self.settings.use_d110_process:
            self.prev_process_step = self.plc.batchread_wordunits(D_PROCESS_STEP, 1)[0]
        else:
            self.prev_process_step = 0

        print(f"[초기화] 양품={self.prev_good_qty}, 불량={self.prev_defect_qty}, "
              f"에러={error['code']}, 무게={weight:.1f}g")

    # ══════════════════════════════════════════
    #  변화 감지 → 이벤트 기록
    # ══════════════════════════════════════════

    def detect_and_log_changes(self, production: dict, error: dict,
                                process_step: int, weight: float,
                                io_bits: dict):
        """이전 상태와 비교 → 변화가 있으면 production_logs에 기록"""

        good_qty = production["good_qty"]
        defect_qty = production["defect_qty"]

        # ── 양품 증가 ──
        if good_qty > self.prev_good_qty:
            diff = good_qty - self.prev_good_qty
            for _ in range(diff):
                self.insert_production_log(
                    event_type="good",
                    process_step=process_step,
                    description=f"양품 생산 (누적 {good_qty})",
                )
            print(f"  [로그] 양품 +{diff} (총 {good_qty})")

        # ── 불량 증가 ──
        if defect_qty > self.prev_defect_qty:
            diff = defect_qty - self.prev_defect_qty
            defect_type = self._classify_defect(process_step, io_bits)
            for _ in range(diff):
                self.insert_production_log(
                    event_type=f"defect_{defect_type}",
                    process_step=process_step,
                    description=f"{defect_type} 불량 감지 (누적 {defect_qty})",
                    defect_type=defect_type,
                )
            # io_status 유형별 카운터도 업데이트
            self._update_defect_counters(diff, defect_type)
            print(f"  [로그] 불량 +{diff} ({defect_type}, 총 {defect_qty})")

        # ── 무게 측정 변화 (유의미한 변화만, 적재 공정일 때) ──
        if (weight > 0
                and abs(weight - self.prev_weight) > 0.5
                and process_step == 5):
            self.insert_production_log(
                event_type="weight_check",
                process_step=process_step,
                description=f"무게 측정: {weight:.1f}g",
                weight=weight,
            )
            print(f"  [로그] 무게 측정: {weight:.1f}g")

        # ── 에러 발생 ──
        if error["code"] != 0 and error["code"] != self.prev_error_code:
            self.insert_production_log(
                event_type="error",
                process_step=process_step,
                description=f"에러 발생: {error['message']} (코드: {error['code']})",
            )
            print(f"  [로그] ⚠️ 에러: {error['message']}")

        # ── 에러 해제 (복구) ──
        if error["code"] == 0 and self.prev_error_code != 0:
            prev_msg = ERROR_CODES.get(self.prev_error_code, f"코드 {self.prev_error_code}")
            self.insert_production_log(
                event_type="process_change",
                process_step=process_step,
                description=f"에러 해제: {prev_msg} → 정상 복귀",
            )
            print(f"  [로그] ✓ 에러 해제: {prev_msg}")

        # ── 공정 단계 변화 ──
        if process_step != self.prev_process_step and self.prev_process_step >= 0:
            step_name = PROCESS_STEPS.get(process_step, f"단계 {process_step}")
            self.insert_production_log(
                event_type="process_change",
                process_step=process_step,
                description=f"공정 변경: {step_name}",
            )

        # ── 상태 저장 ──
        self.prev_good_qty = good_qty
        self.prev_defect_qty = defect_qty
        self.prev_error_code = error["code"]
        self.prev_process_step = process_step
        self.prev_weight = weight

    def _classify_defect(self, process_step: int, io_bits: dict) -> str:
        """
        불량 유형 판별
        - M101(양품)/M102(불량) 펄스 참고
        - 공정 2(비전검사) = 스크래치
        - 공정 4(Robot2 불량제거) = 나사
        - 에러코드 10(비전 미수신) = 스크래치
        """
        if process_step == 2:
            return "scratch"
        elif process_step == 4:
            return "screw"
        elif self.prev_error_code == 10:
            return "scratch"
        else:
            return "screw"  # 기본값

    def _update_defect_counters(self, diff: int, defect_type: str):
        """io_status의 유형별 불량 카운터 증분 업데이트"""
        io = (self.sb.table("io_status")
              .select("defect_screw_count, defect_scratch_count")
              .eq("id", 1)
              .single()
              .execute())

        if not io.data:
            return

        screw = io.data["defect_screw_count"]
        scratch = io.data["defect_scratch_count"]

        if defect_type == "screw":
            screw += diff
        else:
            scratch += diff

        self.sb.table("io_status").update({
            "defect_screw_count": screw,
            "defect_scratch_count": scratch,
        }).eq("id", 1).execute()

    # ══════════════════════════════════════════
    #  주문 동기화 (Supabase → PLC)
    # ══════════════════════════════════════════

    def sync_orders(self, production: dict):
        """
        Supabase 주문 상태 → PLC 동기화
        - '대기' 주문이 있고 현재 생산 중이 아니면 → PLC에 전송 & '생산중'으로 변경
        - '생산중' 주문의 목표 달성 → '완료'로 변경
        """
        now = time.time()
        if now - self.last_order_sync < self.settings.order_sync_interval:
            return
        self.last_order_sync = now

        # ── 현재 생산중인 주문 확인 ──
        active = (self.sb.table("orders")
                  .select("*")
                  .eq("status", "생산중")
                  .order("created_at", desc=True)
                  .limit(1)
                  .execute())

        if active.data:
            order = active.data[0]
            self.current_order_id = order["id"]

            # 목표 수량 달성 확인
            if (order["target_qty"] > 0
                    and production["good_qty"] >= order["target_qty"]):
                self.sb.table("orders").update({
                    "status": "완료",
                    "updated_at": datetime.utcnow().isoformat(),
                }).eq("id", order["id"]).execute()
                self.current_order_id = None
                print(f"[주문] 완료: {order['product_type']} × {order['target_qty']}")
                return

        else:
            self.current_order_id = None

            # ── 대기 주문 확인 → PLC에 전송 ──
            pending = (self.sb.table("orders")
                       .select("*")
                       .eq("status", "대기")
                       .order("created_at", desc=False)
                       .limit(1)
                       .execute())

            if pending.data:
                order = pending.data[0]
                product_type = order["product_type"]
                target_qty = order["target_qty"]

                # 레시피 결정. 웹/현장 입력이 "8P", "8핀", "8pin"처럼
                # 섞여 들어와도 같은 8핀 주문으로 취급한다.
                product_key = str(product_type).replace(" ", "").upper()
                recipe = 1 if any(token in product_key for token in ("8P", "8PIN", "8핀")) else 2

                # PLC에 주문 전송
                self.write_order_to_plc(
                    target_qty=target_qty,
                    recipe=recipe,
                    mode=0,
                )

                # 주문 상태 변경
                self.sb.table("orders").update({
                    "status": "생산중",
                    "updated_at": datetime.utcnow().isoformat(),
                }).eq("id", order["id"]).execute()

                self.current_order_id = order["id"]
                print(f"[주문] 시작: {product_type} × {target_qty}개")

    # ══════════════════════════════════════════
    #  메인 루프
    # ══════════════════════════════════════════

    def _reload_settings(self):
        """
        DB 에서 설정 다시 읽고, 변경사항 감지 시 로그 + 필요한 액션 수행.
        - PLC IP/포트 변경 → 재연결
        - 그 외(주기, 모드 등) → 다음 루프에 자동 반영 (self.settings 갱신만)
        """
        new = BridgeSettings.load(self.sb)
        prev = self.settings
        diff = new.diff(prev)
        if not diff:
            self.settings = new
            return

        # 변경 사항 로그
        for k, (a, b) in diff.items():
            print(f"  [설정] {k}: {a} → {b}")

        self.settings = new

        if new.requires_plc_reconnect(prev):
            print("[설정] PLC 접속 정보 변경 감지 → 재연결")
            try:
                self.plc.close()
            except Exception:
                pass
            self._connect_plc()
            self.init_state()

    def run(self):
        """실시간 모니터링 + Supabase 동기화 루프"""

        # ── 초기 상태 동기화 ──
        self.init_state()

        print()
        print("=" * 72)
        print("  PLC ↔ Supabase 브릿지 v2  (Ctrl+C 종료)")
        print("=" * 72)
        s = self.settings
        print(f"  PLC : {s.plc_ip}:{s.plc_port}  (MC Protocol)")
        print(f"  SB  : {SUPABASE_URL[:50]}...")
        print(f"  모드: {'v2.0 시나리오 전용 (단일 PLC)' if V2_ONLY else '레거시 단독 래더'}"
              f"  |  주기: {s.poll_interval}초")
        print(f"  설정 소스: Supabase.bridge_settings (id=1) — 웹 UI 에서 수정")
        print("=" * 72)
        print()
        print(f"  {'시간':>8s} | {'양품':>4s} | {'불량':>4s} | "
              f"{'누적':>5s} | {'무게':>6s} | {'공정':>8s} | 상태")
        print("-" * 72)

        while True:
            try:
                # ── 설정 reload (변경 시 PLC 재연결까지) ──
                self._reload_settings()

                # ── 일시정지 모드 ──
                if not self.settings.bridge_enabled:
                    print(f"  {datetime.now().strftime('%H:%M:%S')} | [일시정지] "
                          f"브릿지 비활성화 상태 (웹 설정에서 다시 켜세요)")
                    time.sleep(self.settings.poll_interval)
                    continue

                now_str = datetime.now().strftime("%H:%M:%S")

                # ── PLC 읽기 ──
                if V2_ONLY:
                    # v2 전용: 단일 PLC 에서 v2 주소만 읽고 모든 값을 파생.
                    # (레거시 D20~22/D50/D100/X010·Y020·M10 은 v2 래더에
                    #  존재하지 않거나 충돌하므로 건너뜀)
                    # read_v2_io 는 주소별 예외를 삼키므로, 연결 끊김 감지를
                    # 위해 먼저 raw 프로브 1회 (ConnectionError → 재연결 핸들러).
                    self.plc.batchread_wordunits(D_CURRENT_QTY_V2, 1)
                    v2_bits = self.read_v2_io()
                    production = self.production_from_v2(v2_bits)
                    weight = self.weight_from_v2(v2_bits)
                    error = {"code": 0, "message": "정상"}
                    io_bits = {}
                    process_step = self._estimate_process_step(v2_bits)
                    if 0 <= process_step <= 6:
                        v2_bits["current_step"] = process_step
                else:
                    production = self.read_production()
                    weight = self.read_weight()
                    error = self.read_error()
                    io_bits = self.read_io_bits()
                    process_step = self.read_process_step(io_bits)

                    # ── v2.0 비트/워드 (단일 PLC 모드 — 매핑된 주소만 시도) ──
                    v2_bits: dict = {}
                    try:
                        v2_bits = self.read_v2_io()
                        if 0 <= process_step <= 6:
                            v2_bits["current_step"] = process_step
                    except Exception as e:
                        print(f"  [V2 읽기] 부분 실패: {e}")

                # ── 공정명 ──
                step_name = PROCESS_STEPS.get(process_step, f"단계{process_step}")
                status_str = step_name
                if error["code"] != 0:
                    status_str = f"⚠️ {error['message']}"

                # ── 콘솔 출력 ──
                print(
                    f"  {now_str:>8s} | "
                    f"{production['good_qty']:>4d} | "
                    f"{production['defect_qty']:>4d} | "
                    f"{production['total_accumulated']:>5d} | "
                    f"{weight:>5.1f}g | "
                    f"{step_name:>8s} | "
                    f"{status_str}"
                )

                # ── 변화 감지 → production_logs ──
                self.detect_and_log_changes(
                    production, error, process_step, weight, io_bits
                )

                # ── Supabase 테이블 업데이트 ──
                self.update_factory_status(
                    production, weight, error, process_step
                )
                self.update_io_status(io_bits, production, weight, v2_bits=v2_bits)

                # ── v2.0 NG 플래그 상승엣지 → defect_analytics +1 ──
                self._track_v2_defects(v2_bits)

                # ── 주문 동기화 ──
                self.sync_orders(production)

                time.sleep(self.settings.poll_interval)

            except KeyboardInterrupt:
                print("\n")
                print("=" * 72)
                print("  브릿지 종료")
                print("=" * 72)
                break

            except (ConnectionError, OSError, BrokenPipeError) as e:
                print(f"\n[통신] 연결 오류: {e}")
                self._reconnect_plc()
                # 재연결 후 상태 재초기화
                self.init_state()

            except Exception as e:
                print(f"\n[에러] {e}")
                time.sleep(self.settings.poll_interval)


# ══════════════════════════════════════════════
#  엔트리포인트
# ══════════════════════════════════════════════

if __name__ == "__main__":
    bridge = PLCBridge()
    bridge.run()

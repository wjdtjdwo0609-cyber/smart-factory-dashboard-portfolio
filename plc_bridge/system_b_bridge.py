"""
시스템 B (Blue + Green 동시 생산) PLC ↔ Supabase 브릿지

동작:
  1) PLC의 X/Y/D 값을 폴링해서 io_status_b.raw_io (JSONB)에 통째로 업데이트
  2) 웹에서 누른 START/STOP/RESET 버튼(raw_io.X0/X1/X4 = true)을 감지해서
     PLC X0/X1/X4 비트를 펄스로 ON → 자동으로 다시 OFF
  3) D20(Blue) / D21(Green) / D22(불량) 카운터 변화는 production_logs에도 기록

사용법:
  cd plc_bridge
  python system_b_bridge.py

사전 준비:
  - .env에 SUPABASE_URL, SUPABASE_SERVICE_KEY 설정
  - config.py의 PLC_IP / PLC_PORT가 시스템 B PLC 주소와 일치
  - io_status_b 테이블 존재 (이미 마이그레이션됨)
"""

import os
import sys
import time
from datetime import datetime

import pymcprotocol
from dotenv import load_dotenv
from supabase import create_client, Client

from config import (
    PLC_IP, PLC_PORT,
    RECONNECT_MAX_RETRIES, RECONNECT_BASE_DELAY,
)
from system_b_config import (
    X_BITS_B, Y_BITS_B, D_WORDS_B, WEB_PULSE_BITS,
    POLL_INTERVAL_B, WEB_CHECK_INTERVAL, PULSE_DURATION,
    SUPABASE_TABLE_B,
)
from plc_mapping_loader import PlcMappingLoader

# ──────────────────────────────────────────────
#  태그명 ↔ 기본 주소 (DB plc_mapping이 비어있을 때 fallback)
#  PlcMappingPage의 "시스템 B 핵심 주소 일괄 등록" 시드와 동일한 태그명 사용
# ──────────────────────────────────────────────
TAG_BTN_START   = "BTN_START"     # 기본 X0
TAG_BTN_STOP    = "BTN_STOP"      # 기본 X1
TAG_BTN_RESET   = "BTN_RESET"     # 기본 X4
TAG_CNT_BLUE    = "CNT_BLUE"      # 기본 D20
TAG_CNT_GREEN   = "CNT_GREEN"     # 기본 D21
TAG_CNT_DEFECT  = "CNT_DEFECT"    # 기본 D22

DEFAULT_PULSE_TAGS = [
    (TAG_BTN_START, "X0"),
    (TAG_BTN_STOP,  "X1"),
    (TAG_BTN_RESET, "X4"),
]
DEFAULT_COUNTER_TAGS = {
    "blue":   (TAG_CNT_BLUE,   "D20"),
    "green":  (TAG_CNT_GREEN,  "D21"),
    "defect": (TAG_CNT_DEFECT, "D22"),
}

# ──────────────────────────────────────────────
#  환경 변수
# ──────────────────────────────────────────────
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("[에러] .env 파일에 SUPABASE_URL, SUPABASE_SERVICE_KEY를 설정하세요.")
    sys.exit(1)


class SystemBBridge:
    """시스템 B 전용 브릿지 — raw_io JSONB 단일 컬럼으로 통신"""

    def __init__(self):
        # Supabase
        self.sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

        # PLC 주소 매핑 로더 (plc_mapping 테이블, system='B')
        self.mapping = PlcMappingLoader(self.sb, system='B', refresh_interval=30.0)
        self.mapping.refresh(force=True)

        # PLC
        self.plc = pymcprotocol.Type3E()
        self._connect_plc()

        # 변화 감지용 prev 카운터
        self.prev_blue: int | None = None
        self.prev_green: int | None = None
        self.prev_defect: int | None = None

        # 웹 펄스 처리 중 (재진입 방지)
        self.pulsing: dict[str, float] = {}  # addr -> off_at_timestamp

        self.last_web_check = 0.0

    # ══════════════════════════════════════════
    #  매핑 조회 헬퍼
    # ══════════════════════════════════════════

    def _pulse_tag_to_addr(self) -> dict[str, str]:
        """{태그: 주소}로 펄스 매핑 반환 (DB 우선, 없으면 default)."""
        return {tag: self.mapping.addr(tag, default) for tag, default in DEFAULT_PULSE_TAGS}

    def _counter_addr(self, key: str) -> str:
        tag, default = DEFAULT_COUNTER_TAGS[key]
        return self.mapping.addr(tag, default) or default

    # ══════════════════════════════════════════
    #  PLC 연결
    # ══════════════════════════════════════════

    def _connect_plc(self):
        for attempt in range(1, RECONNECT_MAX_RETRIES + 1):
            try:
                print(f"[PLC-B] {PLC_IP}:{PLC_PORT} 연결 중... (시도 {attempt})")
                self.plc = pymcprotocol.Type3E()
                self.plc.connect(PLC_IP, PLC_PORT)
                print("[PLC-B] 연결 완료")
                return
            except Exception as e:
                delay = min(RECONNECT_BASE_DELAY * (2 ** (attempt - 1)), 60)
                print(f"[PLC-B] 연결 실패: {e} → {delay:.0f}초 후 재시도")
                time.sleep(delay)
        print("[PLC-B] 최대 재시도 횟수 초과. 종료합니다.")
        sys.exit(1)

    def _reconnect_plc(self):
        print("[PLC-B] 연결 끊김 감지 → 재연결")
        try:
            self.plc.close()
        except Exception:
            pass
        self._connect_plc()

    # ══════════════════════════════════════════
    #  PLC 읽기
    # ══════════════════════════════════════════

    def read_all_io(self) -> dict:
        """PLC의 모든 X/Y/D를 읽어서 dict로 반환 (raw_io 형식)"""
        result: dict = {}

        # X 비트 — 개별 읽기 (주소가 흩어져 있음)
        for addr in X_BITS_B:
            try:
                val = self.plc.batchread_bitunits(addr, 1)[0]
                result[addr] = bool(val)
            except Exception as e:
                # 단일 비트 읽기 실패 → 해당 비트만 건너뜀
                print(f"  [읽기 실패] {addr}: {e}")

        # Y 비트 — 개별 읽기
        for addr in Y_BITS_B:
            try:
                val = self.plc.batchread_bitunits(addr, 1)[0]
                result[addr] = bool(val)
            except Exception as e:
                print(f"  [읽기 실패] {addr}: {e}")

        # D 워드 — 개별 읽기 (D40~D50은 FLOAT지만 일단 raw int로)
        for addr in D_WORDS_B:
            try:
                val = self.plc.batchread_wordunits(addr, 1)[0]
                result[addr] = int(val)
            except Exception as e:
                print(f"  [읽기 실패] {addr}: {e}")

        return result

    # ══════════════════════════════════════════
    #  PLC 쓰기 (웹 → PLC 펄스)
    # ══════════════════════════════════════════

    def pulse_plc_bit(self, addr: str, duration: float = PULSE_DURATION):
        """PLC X 비트를 ON → duration 초 후 OFF"""
        try:
            self.plc.batchwrite_bitunits(addr, [1])
            self.pulsing[addr] = time.time() + duration
            print(f"  [PLC←] {addr} ON (펄스 {duration}s)")
        except Exception as e:
            print(f"  [PLC← 에러] {addr} ON 실패: {e}")

    def _release_pulses(self):
        """예약된 OFF 시점 도래한 비트들을 OFF"""
        now = time.time()
        done = [addr for addr, off_at in self.pulsing.items() if now >= off_at]
        for addr in done:
            try:
                self.plc.batchwrite_bitunits(addr, [0])
                print(f"  [PLC←] {addr} OFF")
            except Exception as e:
                print(f"  [PLC← 에러] {addr} OFF 실패: {e}")
            self.pulsing.pop(addr, None)

    # ══════════════════════════════════════════
    #  Supabase 통신
    # ══════════════════════════════════════════

    def _sb_safe(self, op: str, fn):
        try:
            return fn()
        except Exception as e:
            print(f"  [SB 에러] {op}: {e}")
            return None

    def fetch_web_pulses(self) -> set[str]:
        """raw_io에서 웹이 ON 시킨 펄스 비트(BTN_START/STOP/RESET → 매핑된 주소) 검출"""
        res = self._sb_safe("fetch raw_io", lambda: (
            self.sb.table(SUPABASE_TABLE_B)
                .select("raw_io")
                .eq("id", 1)
                .single()
                .execute()
        ))
        if not res or not res.data:
            return set()
        raw = res.data.get("raw_io") or {}
        # 웹 UI는 raw_io에 "주소" 키로 저장하므로 (예: X0:true), 현재 매핑된 주소 기준으로 검사
        addrs = list(self._pulse_tag_to_addr().values())
        # 호환성: WEB_PULSE_BITS(고정 X0/X1/X4)도 함께 검사
        for a in WEB_PULSE_BITS:
            if a not in addrs:
                addrs.append(a)
        return {a for a in addrs if bool(raw.get(a))}

    def update_raw_io(self, raw: dict):
        """raw_io 통째 업데이트 (PLC → Supabase)

        주의: 웹이 펄스로 켜둔 비트는 덮어쓰지 않도록 PLC에서 읽은 값으로만 갱신.
        브릿지가 이미 PLC에 펄스를 전달했으면 PLC X0이 ON으로 읽혀서 자연스럽게 동기화됨.
        """
        self._sb_safe("update raw_io", lambda: (
            self.sb.table(SUPABASE_TABLE_B)
                .update({"raw_io": raw, "updated_at": datetime.utcnow().isoformat()})
                .eq("id", 1)
                .execute()
        ))

    def insert_log(self, event_type: str, description: str,
                   defect_type: str | None = None):
        row = {
            "event_type": event_type,
            "description": description,
        }
        if defect_type:
            row["defect_type"] = defect_type
        self._sb_safe("insert log", lambda: (
            self.sb.table("production_logs").insert(row).execute()
        ))

    # ══════════════════════════════════════════
    #  변화 감지 → 로그
    # ══════════════════════════════════════════

    def detect_and_log(self, raw: dict):
        blue_addr = self._counter_addr("blue")
        green_addr = self._counter_addr("green")
        defect_addr = self._counter_addr("defect")
        blue = int(raw.get(blue_addr, 0))
        green = int(raw.get(green_addr, 0))
        defect = int(raw.get(defect_addr, 0))

        if self.prev_blue is None:
            # 초기화
            self.prev_blue, self.prev_green, self.prev_defect = blue, green, defect
            print(f"[초기화] Blue={blue}, Green={green}, 불량={defect}")
            return

        if blue > self.prev_blue:
            diff = blue - self.prev_blue
            for _ in range(diff):
                self.insert_log("good", f"Blue 완제품 +1 (총 {blue})")
            print(f"  [로그] Blue +{diff} (총 {blue})")

        if green > self.prev_green:
            diff = green - self.prev_green
            for _ in range(diff):
                self.insert_log("good", f"Green 완제품 +1 (총 {green})")
            print(f"  [로그] Green +{diff} (총 {green})")

        if defect > self.prev_defect:
            diff = defect - self.prev_defect
            for _ in range(diff):
                self.insert_log("defect_metal", f"불량(Metal) +1 (총 {defect})", "metal")
            print(f"  [로그] 불량 +{diff} (총 {defect})")

        self.prev_blue, self.prev_green, self.prev_defect = blue, green, defect

    # ══════════════════════════════════════════
    #  메인 루프
    # ══════════════════════════════════════════

    def run(self):
        print("=" * 60)
        print("시스템 B 브릿지 시작")
        print(f"  PLC:        {PLC_IP}:{PLC_PORT}")
        print(f"  Supabase:   {SUPABASE_URL}")
        print(f"  Table:      {SUPABASE_TABLE_B}")
        print(f"  Poll:       {POLL_INTERVAL_B}s | Web check: {WEB_CHECK_INTERVAL}s")
        # 동적 매핑 현황 출력
        pulse_map = self._pulse_tag_to_addr()
        print(f"  펄스 매핑: " + ", ".join(f"{t}={a}" for t, a in pulse_map.items()))
        print(f"  카운터 매핑: Blue={self._counter_addr('blue')}, "
              f"Green={self._counter_addr('green')}, Defect={self._counter_addr('defect')}")
        print("=" * 60)

        while True:
            loop_start = time.time()

            try:
                # 1) 웹 → PLC: 펄스 검출 (빠른 주기)
                if loop_start - self.last_web_check >= WEB_CHECK_INTERVAL:
                    pulses = self.fetch_web_pulses()
                    for addr in pulses:
                        if addr not in self.pulsing:  # 이미 펄스 중이면 스킵
                            self.pulse_plc_bit(addr)
                    self.last_web_check = loop_start

                # 2) 예약된 비트 OFF
                self._release_pulses()

                # 3) PLC → Supabase: 전체 I/O 동기화
                raw = self.read_all_io()
                self.update_raw_io(raw)
                self.detect_and_log(raw)

            except (ConnectionError, OSError) as e:
                print(f"[루프 에러] PLC 통신 실패: {e}")
                self._reconnect_plc()
            except Exception as e:
                print(f"[루프 에러] 예외: {e}")

            # 폴링 간격 유지
            elapsed = time.time() - loop_start
            sleep_for = max(0.0, POLL_INTERVAL_B - elapsed)
            time.sleep(sleep_for)


if __name__ == "__main__":
    bridge = SystemBBridge()
    try:
        bridge.run()
    except KeyboardInterrupt:
        print("\n[종료] 사용자 중단")
        try:
            bridge.plc.close()
        except Exception:
            pass
"""
MX OPC Server 6.10  →  Supabase  →  웹 대시보드 브릿지

흐름:
  GX Works2 래더 ─→ GX Simulator2 ─→ MX OPC Server 6.10
                                          │ (OPC DA, Siemens DA Wrapper)
                                          ▼
                                       Python (이 파일)
                                          │
                                          ▼
                                       Supabase
                                          │
                                          ▼
                                  build-my-factory.lovable.app

매핑 (디지털 트윈 프로젝트 / test1.gxw):
  Dev01.D20  →  Blue 조립 완제품 수
  Dev01.D21  →  Green 조립 완제품 수
  Dev01.D22  →  Metal 불량 카운터
  Dev01.X0   →  Start Button (optional)
  Dev01.X1   →  Stop Button  (optional)
  Dev01.D110 →  공정 단계 (0~6, optional)

Supabase 푸시 매핑:
  factory_status.good_qty   ← D20 + D21 (Blue+Green 합산 양품)
  factory_status.defect_qty ← D22 (Metal 불량)
  factory_status.blue_qty   ← D20
  factory_status.green_qty  ← D21
  io_status.x0_start_button ← X0
  io_status.x1_stop_button  ← X1

종료: Ctrl+C
"""
from __future__ import annotations

import os
import signal
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import pythoncom
import win32com.client
from dotenv import load_dotenv
from supabase import Client, create_client

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

URL = os.getenv("SUPABASE_URL")
KEY = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_PUBLISHABLE_KEY")
if not URL or not KEY:
    print("[err] SUPABASE_URL / SUPABASE_SERVICE_KEY missing in .env")
    sys.exit(1)

# ─────────────────────────────────────────────────────────────────────
# OPC 설정
# ─────────────────────────────────────────────────────────────────────
OPC_PROGID = "Mitsubishi.MXOPC.6"
OPC_HOST = "localhost"
OPC_WRAPPER = "OPC.SiemensDAAuto"

# 필수 태그 — AddItem 실패 시 brige 종료
TAG_D20 = "Dev01.D20"  # Blue 조립 완제품
TAG_D21 = "Dev01.D21"  # Green 조립 완제품
TAG_D22 = "Dev01.D22"  # Metal 불량
REQUIRED_TAGS = [TAG_D20, TAG_D21, TAG_D22]

# 선택 태그 — 미등록이어도 brige 계속 동작 (None 처리)
# 주의: MX Configurator 에 X 비트는 X00, X01 처럼 두 자리 형식으로 등록되어있음.
TAG_D110 = "Dev01.D110"  # 공정 단계 (0~6)
TAG_X00 = "Dev01.X00"    # Start Button — read+write
TAG_X01 = "Dev01.X01"    # Stop Button  — read+write
TAG_X04 = "Dev01.X04"    # Reset Button — write only (사용자 명령)
OPTIONAL_TAGS = [TAG_D110, TAG_X00, TAG_X01, TAG_X04]

# Write 가능한 X 비트 — 웹 → PLC 명령 채널 (io_status 의 cmd 컬럼 polling 후 OPC Write)
WRITE_TAGS_MAP = {
    "x0_start_button": TAG_X00,   # 웹의 Start 버튼 → X00 ON/OFF
    "x1_stop_button":  TAG_X01,   # 웹의 Stop  버튼 → X01 ON/OFF
    "x4_reset_button": TAG_X04,   # 웹의 Reset 버튼 → X04 ON/OFF
}

# 공정 단계 이름 — frontend 의 PROCESS_STEPS 와 정확히 일치해야 stepper active 동작
PROCESS_NAMES = [
    "대기",
    "소켓 공급 (실린더)",
    "비전 검사 + Robot1 배치",
    "컨베이어 이송",
    "Robot2 불량 제거",
    "Robot3 적재 + 무게 검사",
    "출하 완료",
]

# 외부 클라이언트 (lovable hosted dashboard 등) 가 같은 row 를 약 1.5초 주기로 0 으로
# reset 하는 케이스 발견 (2026-04-29). brige 가 그것보다 5배 빠르게 push 해서 화면에서
# 깜빡임이 시각적으로 거의 안 보이게 우세. supabase 무료 tier rate limit 안에서 안전.
POLL_INTERVAL = 0.3  # 초


# ─────────────────────────────────────────────────────────────────────
# Supabase
# ─────────────────────────────────────────────────────────────────────
sb: Client = create_client(URL, KEY)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_int(v) -> int:
    return int(v) if v is not None else 0


def _to_bool(v) -> bool:
    if v is None:
        return False
    if isinstance(v, bool):
        return v
    return bool(int(v))


def push(
    d20: int | None,
    d21: int | None,
    d22: int | None,
    step_name: str,
    x0: bool | None,
    x1: bool | None,
) -> None:
    """factory_status / io_status 갱신.

    blue_qty, green_qty 새 컬럼은 20260429 마이그레이션 적용 후 동작.
    적용 전이면 첫 시도가 PostgrestError 로 실패하고, 기본 컬럼만 다시 push.

    중요: x0_start_button, x1_stop_button, x4_reset_button 컬럼은 더 이상
    brige 가 push 하지 않음 (frontend → brige 명령 채널로 사용).
    brige 가 push 하면 자기 명령을 자기가 덮어써 race 발생.
    """
    blue = _to_int(d20)
    green = _to_int(d21)
    defect = _to_int(d22)
    good_total = blue + green

    fs_full = {
        "id": 1,
        "current_process": step_name,
        "good_qty": good_total,
        "defect_qty": defect,
        "blue_qty": blue,
        "green_qty": green,
        "current_weight": 0.0,
        "updated_at": now_iso(),
    }
    fs_basic = {k: v for k, v in fs_full.items() if k not in {"blue_qty", "green_qty"}}

    # io_status: x0/x1/x4 명령 컬럼은 절대 push 하지 않음 (frontend 가 소유)
    io_full = {
        "id": 1,
        "c1_good_count": good_total,
        "c2_defect_count": defect,
        "m10_system_start": _to_bool(x0),  # X0 ON 이면 시스템 시작 표시
        "updated_at": now_iso(),
    }
    io_basic = io_full  # 컬럼 차이 없음 (x*_button 둘 다 제외했으므로)

    try:
        sb.table("factory_status").update(fs_full).eq("id", 1).execute()
    except Exception:
        try:
            sb.table("factory_status").update(fs_basic).eq("id", 1).execute()
        except Exception as e:
            print(f"  [warn] factory_status: {e}")

    try:
        sb.table("io_status").update(io_full).eq("id", 1).execute()
    except Exception:
        try:
            sb.table("io_status").update(io_basic).eq("id", 1).execute()
        except Exception as e:
            print(f"  [warn] io_status: {e}")


def on_exit(*_args):  # noqa: ANN001
    print("\n[bridge] 종료")
    sys.exit(0)


signal.signal(signal.SIGINT, on_exit)
signal.signal(signal.SIGTERM, on_exit)


# ─────────────────────────────────────────────────────────────────────
# OPC read helpers
# ─────────────────────────────────────────────────────────────────────
def _read_value(handle):
    """quality=Good 이면 raw value, 아니면 None."""
    try:
        v = handle.Read(1)  # 1=DEVICE
        if isinstance(v, tuple):
            raw, q = v[0], v[1]
            if q != 192:
                return None
            return raw
        return v
    except Exception:
        return None


def _write_bit(handle, value: bool) -> bool:
    """OPC BIT 태그에 0/1 쓰기. 성공이면 True."""
    try:
        handle.Write(1 if value else 0)
        return True
    except Exception:
        return False


def fetch_commands() -> dict[str, bool]:
    """frontend 가 io_status 에 set 한 명령 (x0/x1/x4) 을 read.

    각 cmd_* 컬럼이 true 면 해당 X 비트를 ON, false 면 OFF 로 OPC 에 쓰기.
    컬럼 미존재 (마이그레이션 미적용) 시 모두 false 처리해서 동작.
    """
    try:
        r = sb.table("io_status").select(
            "x0_start_button,x1_stop_button,x4_reset_button"
        ).eq("id", 1).single().execute()
        d = r.data or {}
        return {
            "x0_start_button": bool(d.get("x0_start_button", False)),
            "x1_stop_button":  bool(d.get("x1_stop_button", False)),
            "x4_reset_button": bool(d.get("x4_reset_button", False)),
        }
    except Exception:
        return {"x0_start_button": False, "x1_stop_button": False, "x4_reset_button": False}


# ─────────────────────────────────────────────────────────────────────
# Connect (재시도 가능)
# ─────────────────────────────────────────────────────────────────────
RETRY_DELAY = 5.0  # OPC connect / AddItem 실패 시 재시도 간격


def connect_opc():
    """OPC 서버 connect + AddItem. 실패하면 None 반환 (호출자가 재시도)."""
    try:
        w = win32com.client.Dispatch(OPC_WRAPPER)
        w.Connect(OPC_PROGID, OPC_HOST)
    except Exception as e:
        print(f"  [warn] OPC Connect 실패: {type(e).__name__}: {str(e)[:120]}")
        return None
    print(f"[bridge] OPC connect OK → {OPC_PROGID}@{OPC_HOST}  ServerState={w.ServerState}")

    try:
        g = w.OPCGroups.Add("bridge_grp")
        g.IsActive = True
        g.UpdateRate = 500
        items = g.OPCItems
    except Exception as e:
        print(f"  [warn] OPCGroups.Add 실패: {type(e).__name__}: {str(e)[:120]}")
        return None

    handles: dict[str, object] = {}
    next_handle = 1
    try:
        for tag in REQUIRED_TAGS:
            handles[tag] = items.AddItem(tag, next_handle)
            next_handle += 1
            print(f"  AddItem OK: {tag}")
    except Exception as e:
        print(f"  [warn] AddItem(필수태그) 실패: {type(e).__name__}: {str(e)[:120]}")
        return None

    optional: dict[str, object] = {}
    for tag in OPTIONAL_TAGS:
        try:
            optional[tag] = items.AddItem(tag, next_handle)
            next_handle += 1
            print(f"  AddItem OK (optional): {tag}")
        except Exception:
            pass  # optional 미등록은 정상

    return w, handles, optional


# ─────────────────────────────────────────────────────────────────────
# Main loop — OPC fail 시 자동 reconnect
# ─────────────────────────────────────────────────────────────────────
def main() -> int:
    pythoncom.CoInitialize()

    print(f"[bridge] supabase target → {URL}")
    print(f"[bridge] {POLL_INTERVAL:.2f}s 주기 polling, OPC fail 시 자동 reconnect")
    print("[bridge] Ctrl+C 로 종료\n")

    tick = 0
    consecutive_bad = 0  # quality=Bad 연속 횟수
    BAD_THRESHOLD = 20   # 0.3s × 20 = 6s 동안 모두 Bad 면 reconnect

    # 첫 connect — 성공할 때까지 RETRY_DELAY 마다 재시도
    state = None
    while state is None:
        state = connect_opc()
        if state is None:
            print(f"  [bridge] OPC 미준비 → {RETRY_DELAY:.0f}s 후 재시도\n")
            # OPC 끊긴 동안에도 supabase 에 '대기' 상태 push (화면에 brige 살아있다고 보이게)
            try:
                push(None, None, None, "대기", None, None)
            except Exception:
                pass
            time.sleep(RETRY_DELAY)
    w, handles, optional = state

    last_cmd: dict[str, bool] = {}  # 같은 값 반복 write 방지 위한 캐시

    while True:
        tick += 1

        d20_raw = _read_value(handles[TAG_D20])
        d21_raw = _read_value(handles[TAG_D21])
        d22_raw = _read_value(handles[TAG_D22])
        d20 = int(d20_raw) if d20_raw is not None else None
        d21 = int(d21_raw) if d21_raw is not None else None
        d22 = int(d22_raw) if d22_raw is not None else None

        # 모든 필수 read 가 None 이면 OPC 끊긴 것으로 간주
        if d20 is None and d21 is None and d22 is None:
            consecutive_bad += 1
        else:
            consecutive_bad = 0

        if consecutive_bad >= BAD_THRESHOLD:
            print(f"\n[bridge] OPC quality {BAD_THRESHOLD} 연속 Bad → 강제 reconnect")
            consecutive_bad = 0
            state = None
            while state is None:
                state = connect_opc()
                if state is None:
                    push(None, None, None, "대기", None, None)
                    time.sleep(RETRY_DELAY)
            w, handles, optional = state
            last_cmd = {}  # reconnect 후 명령 캐시 초기화 (재전송 강제)
            continue

        # D110 → 공정 단계
        step_name = "대기"
        step_idx: int | None = None
        if TAG_D110 in optional:
            raw = _read_value(optional[TAG_D110])
            if raw is not None:
                idx = int(raw)
                if 0 <= idx < len(PROCESS_NAMES):
                    step_idx = idx
                    step_name = PROCESS_NAMES[idx]

        # X 상태 read (현재 OPC 측 값) — 모니터링 목적, push 에는 m10_system_start 로만 반영
        x0_raw = _read_value(optional[TAG_X00]) if TAG_X00 in optional else None
        x1_raw = _read_value(optional[TAG_X01]) if TAG_X01 in optional else None
        x0 = bool(int(x0_raw)) if x0_raw is not None else None
        x1 = bool(int(x1_raw)) if x1_raw is not None else None

        push(d20, d21, d22, step_name, x0, x1)

        # 웹 → PLC 명령 채널: io_status 의 cmd 컬럼 read → OPC X 에 쓰기.
        # 매 tick 동일 값을 다시 쓰면 OPC 부하 + race 가능성 → 변경된 cmd 만 write.
        cmd = fetch_commands()
        for col, tag in WRITE_TAGS_MAP.items():
            if tag not in optional:
                continue  # 태그 미등록 (X4 등)이면 skip
            target = cmd[col]
            if last_cmd.get(col) == target:
                continue  # 이전과 같은 값이면 write 안 함
            if _write_bit(optional[tag], target):
                last_cmd[col] = target
                if tick % 1 == 0:  # 명령 변경은 항상 출력
                    print(f"  [cmd] {col} → {tag} {'ON' if target else 'OFF'}")

        # 0.3초 주기라 매 tick 출력은 너무 많음 — 10 tick (= 3초) 마다 한 번만
        if tick % 10 == 1:
            step_disp = f"step={step_idx}({step_name})" if step_idx is not None else "step=대기"
            print(
                f"[tick {tick:>5}]  "
                f"D20={d20}(Blue) D21={d21}(Green) D22={d22}(Defect)  "
                f"X0={x0} X1={x1}  {step_disp}"
            )
        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        on_exit()
    finally:
        try:
            pythoncom.CoUninitialize()
        except Exception:
            pass

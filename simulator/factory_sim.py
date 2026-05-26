"""
Factory cycle simulator — writes to Supabase io_status / factory_status as if
the real GX Works 2 PLC + OPC UA bridge were running.

Use when you want to test the web dashboard end-to-end without any hardware.

Cycle (≈ 15s per part):
  1. 공급 실린더 ON → 공급 센서 ON
  2. 컨베이어 1~3 ON → 비전 센서 ON (랜덤 양/불 판정)
  3. Robot 1 투입 → 컨베이어 4~6 → Robot 2 (불량 제거) OR Robot 3 (적재)
  4. 서보 엘리베이터 ON → 중량 검사 → 다음 사이클

Run:
  cd plc_bridge && source venv/bin/activate && cd ..
  python simulator/factory_sim.py
"""
from __future__ import annotations

import os
import random
import signal
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from supabase import Client, create_client

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / "plc_bridge" / ".env")

URL = os.getenv("SUPABASE_URL")
KEY = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_PUBLISHABLE_KEY")
if not URL or not KEY:
    print("[error] SUPABASE_URL / SUPABASE_SERVICE_KEY 가 .env 에 없음")
    sys.exit(1)

sb: Client = create_client(URL, KEY)


# ────────────────────────────── state ─────────────────────────────────
IO_DEFAULTS = {
    "id": 1,
    "x010_emergency": False,
    "x020_supply_sensor": False,
    "x021_vision_sensor": False,
    "y020_supply_cylinder": False,
    "y025_buzzer": False,
    "y030_conv1": False, "y031_conv2": False, "y032_conv3": False,
    "y033_conv4": False, "y034_conv5": False, "y035_conv6": False,
    "y040_robot1": False, "y041_robot2": False, "y042_robot3": False,
    "y050_elevator": False,
    "m10_system_start": True,
    "m101_good": False, "m102_defect": False, "m500_hmi_alarm": False,
    "d200_weight": 0.0,
    "c1_good_count": 0, "c2_defect_count": 0,
    "defect_screw_count": 0, "defect_scratch_count": 0,
}
io = dict(IO_DEFAULTS)

good = 0
defect = 0
defect_screw = 0
defect_scratch = 0


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def push_io() -> None:
    payload = {**io, "updated_at": now_iso()}
    try:
        sb.table("io_status").update(payload).eq("id", 1).execute()
    except Exception as e:  # noqa: BLE001
        print(f"[warn] io_status update 실패: {e}")


def push_status(current_process: str) -> None:
    payload = {
        "id": 1,
        "current_process": current_process,
        "good_qty": good,
        "defect_qty": defect,
        "current_weight": io["d200_weight"],
        "updated_at": now_iso(),
    }
    try:
        sb.table("factory_status").update(payload).eq("id", 1).execute()
    except Exception as e:  # noqa: BLE001
        print(f"[warn] factory_status update 실패: {e}")


def log_event(event_type: str, process_step: int, description: str,
              defect_type: str | None = None, weight: float | None = None) -> None:
    row = {
        "event_type": event_type,
        "process_step": process_step,
        "description": description,
    }
    if defect_type is not None:
        row["defect_type"] = defect_type
    if weight is not None:
        row["weight"] = weight
    try:
        sb.table("production_logs").insert(row).execute()
    except Exception as e:  # noqa: BLE001
        print(f"[warn] production_logs insert 실패: {e}")


# ─────────────────────────── cycle step helpers ───────────────────────
def step(seconds: float, process: str) -> None:
    push_status(process)
    push_io()
    sleep_tick = 0.2
    t_end = time.monotonic() + seconds
    while time.monotonic() < t_end:
        time.sleep(sleep_tick)
        push_status(process)


def cycle(part_no: int) -> None:
    global good, defect, defect_screw, defect_scratch

    print(f"[cycle {part_no}] 시작")

    # (1) 공급
    io["y020_supply_cylinder"] = True
    step(1.0, "공급 실린더 작동")
    io["x020_supply_sensor"] = True
    step(0.5, "공급 센서 감지")
    io["y020_supply_cylinder"] = False
    io["x020_supply_sensor"] = False

    # (2) 컨베이어 + 비전
    io["y030_conv1"] = io["y031_conv2"] = io["y032_conv3"] = True
    step(1.5, "컨베이어 1~3 이송")
    io["x021_vision_sensor"] = True
    is_good = random.random() > 0.25  # 75% 양품
    step(1.0, "비전 검사 중")
    io["x021_vision_sensor"] = False

    # (3) Robot 1 투입
    io["y040_robot1"] = True
    step(1.8, "Robot 1 — 투입 동작")
    io["y040_robot1"] = False
    io["y030_conv1"] = io["y031_conv2"] = io["y032_conv3"] = False

    # (4) Robot 2 or 3 분기
    io["y033_conv4"] = io["y034_conv5"] = io["y035_conv6"] = True
    step(1.2, "컨베이어 4~6 이송")

    if is_good:
        io["y042_robot3"] = True
        io["m101_good"] = True
        step(1.8, "Robot 3 — 적재")
        io["y042_robot3"] = False
        io["m101_good"] = False
        good += 1
        io["c1_good_count"] = good
        log_event("good", 5, f"양품 생산 (누적 {good})")
    else:
        io["y041_robot2"] = True
        io["m102_defect"] = True
        defect_reason = random.choice(["screw", "scratch"])
        step(1.6, f"Robot 2 — 불량 제거 ({defect_reason})")
        io["y041_robot2"] = False
        io["m102_defect"] = False
        defect += 1
        if defect_reason == "screw":
            defect_screw += 1
        else:
            defect_scratch += 1
        io["c2_defect_count"] = defect
        io["defect_screw_count"] = defect_screw
        io["defect_scratch_count"] = defect_scratch
        log_event("defect_" + defect_reason, 4,
                  f"{('나사' if defect_reason == 'screw' else '스크래치')} 불량",
                  defect_type=defect_reason)

    io["y033_conv4"] = io["y034_conv5"] = io["y035_conv6"] = False

    # (5) 중량 검사 + 엘리베이터 (양품만)
    if is_good:
        io["d200_weight"] = round(random.uniform(98.5, 102.5), 1)
        io["y050_elevator"] = True
        step(1.5, f"중량 검사 {io['d200_weight']}g")
        log_event("weight_check", 6, f"중량 {io['d200_weight']}g", weight=io["d200_weight"])
        io["y050_elevator"] = False
        io["d200_weight"] = 0.0

    # idle 간격
    step(0.8, "대기")


def reset_all() -> None:
    for k in IO_DEFAULTS:
        io[k] = IO_DEFAULTS[k]
    io["m10_system_start"] = False
    push_io()
    push_status("시뮬 종료")


def on_exit(*_args):  # noqa: ANN001
    print("\n[sim] 정리 중…")
    reset_all()
    sys.exit(0)


signal.signal(signal.SIGINT, on_exit)
signal.signal(signal.SIGTERM, on_exit)


# ─────────────────────────────── main ─────────────────────────────────
def main() -> None:
    print(f"[sim] connecting to {URL}")
    print("[sim] Ctrl+C 로 종료")
    push_io()
    push_status("시뮬 시작")
    n = 0
    while True:
        n += 1
        cycle(n)


if __name__ == "__main__":
    main()

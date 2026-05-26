"""
factory_status row 의 current_process / good_qty / updated_at 을 1초 주기로
fetch해서 누가/언제 row 를 갱신하는지 확인하는 일회성 진단 도구.

mxopc_bridge.py 가 보내는 텍스트 ('GX Works2 LIVE ...') 사이에 다른 텍스트
('대기' 등) 가 끼어들면 즉시 보임.

종료: Ctrl+C
"""
from __future__ import annotations

import os
import signal
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from supabase import Client, create_client

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

URL = os.getenv("SUPABASE_URL")
KEY = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_PUBLISHABLE_KEY")
if not URL or not KEY:
    print("[err] SUPABASE_URL / KEY missing")
    sys.exit(1)

sb: Client = create_client(URL, KEY)


def on_exit(*_args):  # noqa: ANN001
    print("\n[trace] 종료")
    sys.exit(0)


signal.signal(signal.SIGINT, on_exit)
signal.signal(signal.SIGTERM, on_exit)


def main() -> None:
    print(f"[trace] {URL}")
    print("[trace] 1.0s 마다 factory_status + io_status fetch — 누가 push 하는지 시그니처 식별")

    # 먼저 모든 row + 다른 system_* 테이블 있는지 한 번 dump
    print("\n=== factory_status 모든 row ===")
    try:
        all_fs = sb.table("factory_status").select("*").execute().data
        for r in all_fs:
            print(f"  {r}")
    except Exception as e:
        print(f"  err: {e}")

    print("\n=== io_status 모든 row ===")
    try:
        all_io = sb.table("io_status").select("*").execute().data
        for r in all_io:
            print(f"  {r}")
    except Exception as e:
        print(f"  err: {e}")

    # 시스템 B 관련 테이블 추측 (system_b_bridge.py 라는 이름이니 system_b_status 등 있을지)
    print("\n=== 추측 테이블들 (있는지 확인) ===")
    for tbl in ["system_b_status", "factory_status_b", "system_status", "system_a_status", "bridges", "bridge_status"]:
        try:
            r = sb.table(tbl).select("*").limit(3).execute()
            print(f"  {tbl}: EXISTS, rows={len(r.data)} — sample: {r.data[:1]}")
        except Exception as e:
            msg = str(e)[:80]
            print(f"  {tbl}: 없음 ({msg})")
    print()

    last_fs_upd = None
    last_io_upd = None
    tick = 0
    while True:
        tick += 1
        fs = sb.table("factory_status").select("*").eq("id", 1).single().execute().data
        io = sb.table("io_status").select("*").eq("id", 1).single().execute().data

        fs_upd = fs["updated_at"]
        io_upd = io["updated_at"]
        fs_changed = "*" if last_fs_upd != fs_upd else " "
        io_changed = "*" if last_io_upd != io_upd else " "

        # 시그니처로 누가 push 하는지 추측 가능한 핵심 필드들
        proc = fs.get("current_process", "")
        good = fs.get("good_qty")
        defect = fs.get("defect_qty")
        blue = fs.get("blue_qty", "N/A")
        green = fs.get("green_qty", "N/A")
        weight = fs.get("current_weight")

        c1 = io.get("c1_good_count")
        c2 = io.get("c2_defect_count")
        m10 = io.get("m10_system_start")
        x0 = io.get("x0_start_button", "N/A")

        print(
            f"[{tick:>3}] fs{fs_changed}upd={fs_upd[-15:]}  good={good} def={defect} blue={blue} green={green} weight={weight} proc={proc!r:<25}"
        )
        print(
            f"      io{io_changed}upd={io_upd[-15:]}  c1={c1} c2={c2} m10={m10} x0={x0}"
        )

        last_fs_upd = fs_upd
        last_io_upd = io_upd
        time.sleep(1.0)


if __name__ == "__main__":
    main()

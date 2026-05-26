"""
Factory scripting DSL — imperative scenarios in Python, live to the web dashboard.

from factory_api import f

f.process("테스트")
f.robot(1).on()
f.robot(1).pose([0.3, -0.5, 0.9, 0, 0.6, 0])
f.wait(2)
f.robot(1).off()
f.good(weight=101.2)

Everything writes to Supabase immediately:
  • io_status  : ON/OFF signals (robots, conveyors, supply, elevator, sensors)
  • factory_status : current_process + counters
  • production_logs : good/defect/weight events
  • realtime broadcast "factory"/"robot_pose" : live joint angles for the 3D viewer

Ctrl+C cleans up to idle state automatically.
"""
from __future__ import annotations

import atexit
import os
import signal
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Optional

import requests
from dotenv import load_dotenv
from supabase import Client, create_client

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / "plc_bridge" / ".env")

URL = os.getenv("SUPABASE_URL")
KEY = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_PUBLISHABLE_KEY")
if not URL or not KEY:
    raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_KEY missing in plc_bridge/.env")

_DEFAULT_IO = {
    "id": 1,
    "x010_emergency": False,
    "x020_supply_sensor": False, "x021_vision_sensor": False,
    "y020_supply_cylinder": False, "y025_buzzer": False,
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

_ROBOT_SIG_KEY = {1: "y040_robot1", 2: "y041_robot2", 3: "y042_robot3"}
_CONV_SIG_KEY = {1: "y030_conv1", 2: "y031_conv2", 3: "y032_conv3",
                 4: "y033_conv4", 5: "y034_conv5", 6: "y035_conv6"}


class _Factory:
    """Singleton, imported as `f`."""

    def __init__(self) -> None:
        self._sb: Client = create_client(URL, KEY)
        self._io: dict = dict(_DEFAULT_IO)
        self._good = 0
        self._defect = 0
        self._defect_screw = 0
        self._defect_scratch = 0
        self._alive = True
        self._lock = threading.Lock()

        signal.signal(signal.SIGINT, self._on_signal)
        signal.signal(signal.SIGTERM, self._on_signal)
        atexit.register(self._cleanup)

        print(f"[factory] ✓ connected  {URL}")
        self._push_io()
        self._push_status("시나리오 시작")

    # ── lifecycle ────────────────────────────────────────────
    def _on_signal(self, *_a):
        print("\n[factory] 정리 중…")
        self._cleanup()
        sys.exit(0)

    def _cleanup(self) -> None:
        if not self._alive:
            return
        self._alive = False
        for k, v in _DEFAULT_IO.items():
            if isinstance(v, bool):
                self._io[k] = False
        self._io["d200_weight"] = 0.0
        self._push_io()
        self._push_status("대기")

    # ── low-level writers ───────────────────────────────────
    @staticmethod
    def _now() -> str:
        return datetime.now(timezone.utc).isoformat()

    def _push_io(self) -> None:
        try:
            self._sb.table("io_status").update({**self._io, "updated_at": self._now()}).eq("id", 1).execute()
        except Exception as e:
            print(f"[warn] io_status update 실패: {e}")

    def _push_status(self, process: str) -> None:
        try:
            self._sb.table("factory_status").update({
                "current_process": process,
                "good_qty": self._good,
                "defect_qty": self._defect,
                "current_weight": self._io.get("d200_weight", 0.0),
                "updated_at": self._now(),
            }).eq("id", 1).execute()
        except Exception as e:
            print(f"[warn] factory_status update 실패: {e}")

    def _broadcast(self, event: str, payload: dict) -> None:
        try:
            requests.post(
                f"{URL}/realtime/v1/api/broadcast",
                headers={
                    "apikey": KEY,
                    "Authorization": f"Bearer {KEY}",
                    "Content-Type": "application/json",
                },
                json={"messages": [{"topic": "factory", "event": event, "payload": payload}]},
                timeout=1.0,
            )
        except Exception:
            pass  # broadcast is best-effort

    def _insert_log(self, **row) -> None:
        try:
            self._sb.table("production_logs").insert(row).execute()
        except Exception as e:
            print(f"[warn] production_logs insert 실패: {e}")

    # ── user-facing: flow control ───────────────────────────
    def wait(self, seconds: float) -> "_Factory":
        end = time.monotonic() + max(0.0, seconds)
        while self._alive and time.monotonic() < end:
            time.sleep(min(0.2, end - time.monotonic()))
        return self

    def process(self, name: str) -> "_Factory":
        print(f"[process] {name}")
        self._push_status(name)
        return self

    # ── user-facing: equipment ─────────────────────────────
    def robot(self, id: int) -> "_Robot":
        if id not in _ROBOT_SIG_KEY:
            raise ValueError(f"robot id must be 1~3, got {id}")
        return _Robot(self, id)

    def conveyor(self, id: int) -> "_Conveyor":
        if id not in _CONV_SIG_KEY:
            raise ValueError(f"conveyor id must be 1~6, got {id}")
        return _Conveyor(self, id)

    @property
    def supply(self) -> "_Signal":
        return _Signal(self, "y020_supply_cylinder", name="공급 실린더")

    @property
    def elevator(self) -> "_Signal":
        return _Signal(self, "y050_elevator", name="엘리베이터")

    @property
    def buzzer(self) -> "_Signal":
        return _Signal(self, "y025_buzzer", name="부저")

    def vision(self, *, detected: bool = True, duration: float = 0.4) -> "_Factory":
        self._io["x021_vision_sensor"] = bool(detected)
        self._push_io()
        if duration > 0:
            self.wait(duration)
            self._io["x021_vision_sensor"] = False
            self._push_io()
        return self

    def sensor_supply(self, on: bool = True) -> "_Factory":
        self._io["x020_supply_sensor"] = on
        self._push_io()
        return self

    # ── user-facing: events / counters ──────────────────────
    def weight(self, grams: float) -> "_Factory":
        self._io["d200_weight"] = float(grams)
        self._push_io()
        self._broadcast("weight", {"g": grams})
        self._insert_log(event_type="weight_check", process_step=6,
                         description=f"중량 {grams}g", weight=grams)
        return self

    def good(self, weight: Optional[float] = None) -> "_Factory":
        self._good += 1
        self._io["c1_good_count"] = self._good
        self._io["m101_good"] = True
        if weight is not None:
            self._io["d200_weight"] = float(weight)
        self._push_io()
        self._insert_log(event_type="good", process_step=5,
                         description=f"양품 생산 (누적 {self._good})")
        time.sleep(0.15)
        self._io["m101_good"] = False
        self._push_io()
        return self

    def defect(self, type: str = "screw") -> "_Factory":
        if type not in ("screw", "scratch"):
            raise ValueError('defect type must be "screw" or "scratch"')
        self._defect += 1
        self._io["c2_defect_count"] = self._defect
        if type == "screw":
            self._defect_screw += 1
            self._io["defect_screw_count"] = self._defect_screw
        else:
            self._defect_scratch += 1
            self._io["defect_scratch_count"] = self._defect_scratch
        self._io["m102_defect"] = True
        self._push_io()
        self._insert_log(event_type=f"defect_{type}", process_step=4,
                         description=f"{'나사' if type == 'screw' else '스크래치'} 불량",
                         defect_type=type)
        time.sleep(0.15)
        self._io["m102_defect"] = False
        self._push_io()
        return self

    def reset(self) -> "_Factory":
        for k, v in _DEFAULT_IO.items():
            if isinstance(v, bool):
                self._io[k] = False
        self._io["d200_weight"] = 0.0
        self._good = 0
        self._defect = 0
        self._defect_screw = 0
        self._defect_scratch = 0
        self._io["c1_good_count"] = 0
        self._io["c2_defect_count"] = 0
        self._io["defect_screw_count"] = 0
        self._io["defect_scratch_count"] = 0
        self._push_io()
        self._push_status("초기화")
        return self


# ── sub-objects ─────────────────────────────────────────────
class _Signal:
    """A simple ON/OFF boolean column in io_status."""
    def __init__(self, f: _Factory, key: str, *, name: str = "") -> None:
        self._f = f
        self._key = key
        self._name = name or key

    def on(self) -> "_Signal":
        self._f._io[self._key] = True
        self._f._push_io()
        return self

    def off(self) -> "_Signal":
        self._f._io[self._key] = False
        self._f._push_io()
        return self

    def pulse(self, duration: float = 0.3) -> "_Signal":
        self.on()
        self._f.wait(duration)
        self.off()
        return self


class _Robot:
    def __init__(self, f: _Factory, id: int) -> None:
        self._f = f
        self._id = id
        self._key = _ROBOT_SIG_KEY[id]

    def on(self) -> "_Robot":
        self._f._io[self._key] = True
        self._f._push_io()
        self._f._broadcast("robot_active", {"id": self._id, "active": True})
        return self

    def off(self) -> "_Robot":
        self._f._io[self._key] = False
        self._f._push_io()
        self._f._broadcast("robot_active", {"id": self._id, "active": False})
        return self

    def pose(self, joints: Iterable[float]) -> "_Robot":
        """Send joints [j0..j5] to the 3D viewer. Viewer lerps smoothly."""
        j = [float(x) for x in joints]
        if len(j) != 6:
            raise ValueError(f"pose expects 6 joints, got {len(j)}")
        self._f._broadcast("robot_pose", {"id": self._id, "joints": j})
        return self

    def move_to(self, joints: Iterable[float], *, duration: float = 1.5) -> "_Robot":
        """pose() + wait()."""
        self.pose(joints)
        self._f.wait(duration)
        return self


class _Conveyor:
    def __init__(self, f: _Factory, id: int) -> None:
        self._f = f
        self._id = id
        self._key = _CONV_SIG_KEY[id]

    def on(self) -> "_Conveyor":
        self._f._io[self._key] = True
        self._f._push_io()
        return self

    def off(self) -> "_Conveyor":
        self._f._io[self._key] = False
        self._f._push_io()
        return self


# ── the singleton that gets imported ───────────────────────
f = _Factory()

__all__ = ["f"]

"""
LoadCell → Supabase 브리지.

데이터 흐름:
    Arduino UNO Q (HX711) → Intel5 loadcell GUI → ipc/loadcell_*.json
       → 이 스크립트가 watch + 변화 감지 → Supabase 4개 테이블에 push

동작:
    - 0.2 초 폴링으로 4개 IPC 파일 읽음
        ipc/loadcell_sample.json   → loadcell_samples + loadcell_live.weight_g
        ipc/loadcell_status.json   → loadcell_live (connection/health/uptime/...)
        ipc/loadcell_quality.json  → loadcell_verdicts (새 verdict 감지 시 1행)
        ipc/loadcell_robot_command.json  (선택, seq 변화 감지)
    - verdict 가 늘어나면 트리거가 production_logs / defect_analytics 자동 갱신
    - 0.5 초마다 loadcell_live 싱글턴 upsert
    - 끊김 / 재연결 자동 처리, 끊긴 동안 샘플 버퍼링

필요한 환경변수 (`plc_bridge/.env` 파일에서 자동 로드):
    SUPABASE_URL=https://xxx.supabase.co
    SUPABASE_SERVICE_KEY=eyJ...
    LOADCELL_IPC_DIR=/path/to/Intel5/ipc    (기본: ../Intel5/ipc 또는 환경변수)

실행:
    cd plc_bridge
    python loadcell_bridge.py

또는 macOS에서:
    ./run_loadcell_bridge.command
"""

from __future__ import annotations

import json
import os
import sys
import time
from collections import deque
from pathlib import Path
from statistics import pstdev
from typing import Any, Optional

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env")
except Exception:
    pass

from supabase import Client, create_client

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("[error] SUPABASE_URL / SUPABASE_SERVICE_KEY not set in env.", file=sys.stderr)
    sys.exit(1)

IPC_DIR = Path(
    os.getenv("LOADCELL_IPC_DIR")
    or os.path.expanduser("~/Documents/Intel Project Tool/Intel5/ipc")
).resolve()

SAMPLE_FILE  = IPC_DIR / "loadcell_sample.json"
STATUS_FILE  = IPC_DIR / "loadcell_status.json"
QUALITY_FILE = IPC_DIR / "loadcell_quality.json"

POLL_INTERVAL_S        = 0.2
LIVE_UPSERT_INTERVAL_S = 0.5
SAMPLE_BATCH_FLUSH_S   = 2.0
SAMPLE_BATCH_MAX       = 50          # max samples per batch insert
HEALTH_INTERVAL_S      = 5.0
CLEANUP_INTERVAL_S     = 300         # call cleanup_loadcell_samples() every 5 min

NOISE_WINDOW = 100  # rolling window for std-based health


def _read_json(path: Path) -> Optional[dict]:
    """Read a JSON file atomically. Returns None on miss / parse error."""
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return None
    except OSError:
        return None


def _nominal(min_g: Optional[float], max_g: Optional[float]) -> Optional[float]:
    if min_g is None or max_g is None:
        return None
    return (float(min_g) + float(max_g)) / 2.0


def _classify_for_live(sample: dict, ranges: list) -> dict:
    """Compute UI fields for loadcell_live based on the latest sample alone.

    `ranges` comes from the latest quality record's history or static config
    we inline below as a fallback; for the digital-twin card we re-derive
    locally so the *live* widget never lags behind sample arrivals.
    """
    w = float(sample.get("weight_g") or 0)
    matched = None
    for r in ranges:
        rmin = float(r["min_g"])
        rmax = float(r["max_g"])
        if rmin <= w < rmax:
            matched = r
            break
    if matched is not None:
        nominal = _nominal(matched["min_g"], matched["max_g"])
        return {
            "verdict": "PASS",
            "product_class": matched["name"],
            "range_min_g": matched["min_g"],
            "range_max_g": matched["max_g"],
            "range_nominal_g": nominal,
            "deviation_g": w - nominal if nominal is not None else None,
            "deviation_pct": ((w - nominal) / nominal * 100) if nominal else None,
        }
    if abs(w) < 5.0:
        return {
            "verdict": "IDLE",
            "product_class": None,
            "range_min_g": None,
            "range_max_g": None,
            "range_nominal_g": None,
            "deviation_g": None,
            "deviation_pct": None,
        }
    # Outside any range — NG, report nearest class for context
    closest, closest_d = None, float("inf")
    for r in ranges:
        nominal = _nominal(r["min_g"], r["max_g"])
        if nominal is None:
            continue
        d = abs(w - nominal)
        if d < closest_d:
            closest, closest_d = r, d
    if closest is not None:
        nominal = _nominal(closest["min_g"], closest["max_g"])
        return {
            "verdict": "NG",
            "product_class": None,
            "range_min_g": None,
            "range_max_g": None,
            "range_nominal_g": nominal,
            "deviation_g": w - nominal if nominal else None,
            "deviation_pct": ((w - nominal) / nominal * 100) if nominal else None,
        }
    return {
        "verdict": "NG",
        "product_class": None,
        "range_min_g": None,
        "range_max_g": None,
        "range_nominal_g": None,
        "deviation_g": None,
        "deviation_pct": None,
    }


# Static fallback (±5%, matches loadcell.yaml). The bridge also pulls the
# authoritative ranges live from the GUI /api/snapshot so it never desyncs
# from the loadcell config again.
DEFAULT_RANGES = [
    {"name": "8pin",  "min_g": 46.55, "max_g": 51.45},
    {"name": "12pin", "min_g": 78.85, "max_g": 87.15},
]

import urllib.request as _urlreq

def _fetch_gui_ranges(url: str = "http://127.0.0.1:8765/api/snapshot"):
    """Authoritative ranges from the loadcell GUI. None on failure."""
    try:
        with _urlreq.urlopen(url, timeout=2) as r:
            d = json.loads(r.read())
        rs = d.get("ranges")
        if rs and all("min_g" in x and "max_g" in x and "name" in x for x in rs):
            return [{"name": x["name"], "min_g": float(x["min_g"]),
                     "max_g": float(x["max_g"])} for x in rs]
    except Exception:
        pass
    return None

class LoadCellBridge:
    def __init__(self):
        self.sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

        self.last_sample_ts: Optional[float] = None
        self.last_quality_ts: Optional[float] = None
        self.pending_samples: list[dict] = []
        self.recent_weights: deque[float] = deque(maxlen=NOISE_WINDOW)
        self.baseline_std: Optional[float] = None
        self.last_health_at: float = 0
        self.last_live_at: float = 0
        self.last_cleanup_at: float = 0
        self.last_sample_flush_at: float = 0
        self.prev_connection: Optional[str] = None
        self.drop_events_local: int = 0
        self.reconnect_total_local: int = 0
        self.session_started_at = time.time()
        gui = _fetch_gui_ranges()
        self.ranges = gui or list(DEFAULT_RANGES)
        self.last_ranges_fetch = time.time()

        print(f"[loadcell-bridge] watching {IPC_DIR}", flush=True)
        print(f"[loadcell-bridge] supabase {SUPABASE_URL}", flush=True)
        print(f"[loadcell-bridge] ranges {'from GUI' if gui else 'DEFAULT'}: "
              f"{[(r['name'], r['min_g'], r['max_g']) for r in self.ranges]}", flush=True)

    # ------------------------------------------------------------------
    # main loop
    # ------------------------------------------------------------------
    def run(self) -> None:
        while True:
            try:
                self._tick()
            except KeyboardInterrupt:
                print("\n[loadcell-bridge] stopped by user", flush=True)
                return
            except Exception as exc:
                print(f"[loadcell-bridge] tick error: {exc!r}", flush=True)
            time.sleep(POLL_INTERVAL_S)

    def _tick(self) -> None:
        now = time.time()

        # 0) Keep ranges in sync with the GUI config (every 30 s) so a
        #    tolerance change in loadcell.yaml propagates without a restart.
        if now - self.last_ranges_fetch >= 30.0:
            self.last_ranges_fetch = now
            gui = _fetch_gui_ranges()
            if gui and gui != self.ranges:
                self.ranges = gui
                print(f"[loadcell-bridge] ranges updated from GUI: "
                      f"{[(r['name'], r['min_g'], r['max_g']) for r in gui]}",
                      flush=True)

        # 1) Read all IPC files
        sample = _read_json(SAMPLE_FILE)
        status = _read_json(STATUS_FILE)
        quality = _read_json(QUALITY_FILE)

        # 2) New sample → buffer for batch insert
        if sample is not None and isinstance(sample.get("timestamp"), (int, float)):
            ts = float(sample["timestamp"])
            if self.last_sample_ts is None or ts > self.last_sample_ts:
                self.last_sample_ts = ts
                self.pending_samples.append({
                    "ts": _ts_to_iso(ts),
                    "weight_g": float(sample.get("weight_g") or 0),
                    "raw": _safe_int(sample.get("raw")),
                    "source": sample.get("source") or "",
                })
                self.recent_weights.append(float(sample.get("weight_g") or 0))

        # 3) New verdict → 1 row
        if quality is not None and isinstance(quality.get("timestamp"), (int, float)):
            qts = float(quality["timestamp"])
            if self.last_quality_ts is None or qts > self.last_quality_ts:
                self.last_quality_ts = qts
                self._insert_verdict(quality)

        # 4) Track connection drops for health
        if status is not None:
            cur = status.get("connection")
            if cur and self.prev_connection and cur != self.prev_connection:
                if cur in ("DISCONNECTED", "ERROR") and self.prev_connection == "CONNECTED":
                    self.drop_events_local += 1
                if cur == "CONNECTED" and self.prev_connection in ("CONNECTING", "DISCONNECTED", "ERROR"):
                    self.reconnect_total_local += 1
            self.prev_connection = cur

        # 5) Flush sample batch
        if self.pending_samples and (
            now - self.last_sample_flush_at >= SAMPLE_BATCH_FLUSH_S
            or len(self.pending_samples) >= SAMPLE_BATCH_MAX
        ):
            self._flush_samples()
            self.last_sample_flush_at = now

        # 6) loadcell_live singleton upsert
        if now - self.last_live_at >= LIVE_UPSERT_INTERVAL_S:
            self._update_live(sample, status)
            self.last_live_at = now

        # 7) loadcell_health singleton update
        if now - self.last_health_at >= HEALTH_INTERVAL_S:
            self._update_health()
            self.last_health_at = now

        # 8) Periodic cleanup of old samples (server-side)
        if now - self.last_cleanup_at >= CLEANUP_INTERVAL_S:
            self._cleanup_samples()
            self.last_cleanup_at = now

    # ------------------------------------------------------------------
    # writers
    # ------------------------------------------------------------------
    def _flush_samples(self) -> None:
        if not self.pending_samples:
            return
        rows = self.pending_samples
        self.pending_samples = []
        try:
            self.sb.table("loadcell_samples").insert(rows).execute()
        except Exception as exc:
            # Push back to head for retry — but cap to avoid unbounded growth
            print(f"[loadcell-bridge] samples insert failed: {exc}", flush=True)
            if len(rows) <= SAMPLE_BATCH_MAX * 4:
                self.pending_samples = rows + self.pending_samples

    def _insert_verdict(self, q: dict) -> None:
        rng = q.get("range_used") or None
        nominal = _nominal(
            (rng or {}).get("min_g"),
            (rng or {}).get("max_g"),
        )
        weight = float(q.get("weight_g") or 0)
        product_class = (rng or {}).get("name") if rng else None
        row = {
            "ts": _ts_to_iso(q.get("timestamp")),
            "verdict": q.get("verdict") or "NG",
            "weight_g": weight,
            "product_class": product_class,
            "range_nominal_g": nominal,
            "deviation_g": (weight - nominal) if nominal is not None else None,
            "deviation_pct": ((weight - nominal) / nominal * 100) if nominal else None,
            "reason": q.get("reason"),
            "confidence": float(q.get("confidence") or 1.0),
        }
        try:
            self.sb.table("loadcell_verdicts").insert(row).execute()
            print(
                f"[loadcell-bridge] verdict {row['verdict']:9s} "
                f"weight={row['weight_g']:.2f}g class={row.get('product_class')}",
                flush=True,
            )
        except Exception as exc:
            print(f"[loadcell-bridge] verdict insert failed: {exc}", flush=True)

    def _update_live(self, sample: Optional[dict], status: Optional[dict]) -> None:
        if sample is None and status is None:
            return
        # Use the live-classifier we already maintain so users never see lag
        live: dict[str, Any] = {"id": 1}
        if sample is not None:
            w = float(sample.get("weight_g") or 0)
            live["weight_g"] = w
            cls = _classify_for_live(sample, self.ranges)
            live.update(cls)
        if status is not None:
            live.update({
                "connection": status.get("connection") or "DISCONNECTED",
                "health":     status.get("health") or "DEAD",
                "adapter":    status.get("adapter"),
                "sample_hz_target":   _safe_float(status.get("sample_hz_target"), 10.0),
                "last_sample_age_s":  _safe_float(status.get("last_sample_age_s"), None),
                "uptime_s":           _safe_float(status.get("uptime_s"), 0.0),
                "total_samples":      int(status.get("total_samples") or 0),
                "total_failures":     int(status.get("total_failures") or 0),
                "consecutive_failures": int(status.get("consecutive_failures") or 0),
                "reconnect_attempts":   int(status.get("reconnect_attempts") or 0),
            })
        # The id=1 row is created by the migration. Use UPDATE (not upsert) so
        # we only need the UPDATE RLS policy — anon/publishable keys can't
        # INSERT into the singleton tables, and upsert is INSERT..ON CONFLICT.
        live.pop("id", None)
        try:
            self.sb.table("loadcell_live").update(live).eq("id", 1).execute()
        except Exception as exc:
            print(f"[loadcell-bridge] live update failed: {exc}", flush=True)

    def _update_health(self) -> None:
        if len(self.recent_weights) < 10:
            return
        try:
            std_recent = pstdev(self.recent_weights)
        except Exception:
            return
        if self.baseline_std is None:
            self.baseline_std = std_recent
        drift_ratio = (std_recent / self.baseline_std) if self.baseline_std > 1e-9 else None

        patch = {
            "noise_std_g_recent": std_recent,
            "noise_std_g_baseline": self.baseline_std,
            "noise_drift_ratio": drift_ratio,
            "drop_events": self.drop_events_local,
            "reconnect_total": self.reconnect_total_local,
        }
        try:
            self.sb.table("loadcell_health").update(patch).eq("id", 1).execute()
        except Exception as exc:
            print(f"[loadcell-bridge] health update failed: {exc}", flush=True)

    def _cleanup_samples(self) -> None:
        try:
            self.sb.rpc("cleanup_loadcell_samples", {"keep_hours": 24}).execute()
        except Exception as exc:
            # function may not be available on older deployments — non-fatal
            print(f"[loadcell-bridge] cleanup skipped: {exc}", flush=True)


def _ts_to_iso(ts) -> str:
    if ts is None:
        return _now_iso()
    try:
        from datetime import datetime, timezone
        return datetime.fromtimestamp(float(ts), tz=timezone.utc).isoformat()
    except Exception:
        return _now_iso()


def _now_iso() -> str:
    from datetime import datetime, timezone
    return datetime.now(tz=timezone.utc).isoformat()


def _safe_int(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


def _safe_float(x, default=None):
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


def main() -> int:
    bridge = LoadCellBridge()
    bridge.run()
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env bash
# Launch the LoadCell → Supabase bridge.
#   - Looks for SUPABASE_URL / SUPABASE_SERVICE_KEY in plc_bridge/.env
#   - Watches the Intel5 loadcell GUI's IPC files (override via LOADCELL_IPC_DIR)
set -euo pipefail
cd "$(dirname "$0")"

PY=""
for cand in \
    "../.venv/bin/python3" "../.venv/bin/python" \
    "/opt/homebrew/Caskroom/miniforge/base/bin/python" \
    "/usr/bin/python3" "python3"; do
  if [ -x "$cand" ] || command -v "$cand" >/dev/null 2>&1; then
    if "$cand" -c 'import supabase, dotenv' >/dev/null 2>&1; then
      PY="$cand"; break
    fi
  fi
done

if [ -z "$PY" ]; then
  echo "supabase or python-dotenv not installed on any candidate python."
  echo "Install with:  pip install supabase python-dotenv"
  exit 1
fi

echo "[run_loadcell_bridge] using $PY"
exec "$PY" loadcell_bridge.py "$@"

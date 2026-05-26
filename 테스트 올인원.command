#!/usr/bin/env bash
# 테스트 올인원 — 시뮬레이터 + 대시보드 한번에 실행
# 더블클릭하면:
#   1) Python 시뮬레이터 (가상 PLC) 백그라운드 실행
#   2) Vite 대시보드 시작
#   3) 브라우저 자동 오픈 (공장 배치도 탭으로 이동 권장)
#   Ctrl+C → 둘 다 종료
set -e

cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# ── node_modules 없으면 설치 ───────────────────────
if [ ! -d node_modules ]; then
  echo "[setup] node_modules 없음 → npm install"
  npm install
fi

# ── 기존 죽은 프로세스 청소 ───────────────────────
pkill -f factory_sim.py 2>/dev/null || true
pkill -f "simulator/scenarios" 2>/dev/null || true

# ── 시뮬레이터 백그라운드 ───────────────────────
PYBIN="$(pwd)/plc_bridge/venv/bin/python"
if [ ! -x "$PYBIN" ]; then
  echo "[err] plc_bridge venv 없음. plc_bridge 폴더에서 먼저 venv 세팅 필요."
  exit 1
fi

# 기본 시나리오: simulator/scenarios/my_scenario.py
# 다른 시나리오 돌리려면 SCENARIO 환경변수로 override
SCENARIO="${SCENARIO:-simulator/scenarios/my_scenario.py}"

echo "[sim] 시나리오: $SCENARIO"
export PYTHONPATH="$(pwd)/simulator"
"$PYBIN" -u "$SCENARIO" > /tmp/factory_sim.log 2>&1 &
SIM_PID=$!

# Ctrl+C 때 시뮬도 같이 종료
trap 'echo "[stop] 시뮬 종료"; kill $SIM_PID 2>/dev/null; exit 0' INT TERM

# ── 브라우저 자동 오픈 ───────────────────────
(sleep 3 && open "http://localhost:8080/") &

# ── 대시보드 (Vite) ─────────────────────────
echo "[run] 대시보드 시작 — http://localhost:8080"
echo "[run] 종료: Ctrl+C"
echo ""
echo "💡 페이지 로딩 후 왼쪽 메뉴에서 '공장 배치도' 클릭"
echo "💡 3D Indy7 3대가 시뮬 사이클에 맞춰 반응해야 함"
echo ""

npm run dev

# Vite 끝나면 시뮬도 정리
kill $SIM_PID 2>/dev/null || true

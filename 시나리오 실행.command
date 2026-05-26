#!/usr/bin/env bash
# 시나리오 실행 — simulator/scenarios/my_scenario.py 를 실행
#
# 편집 → 저장 → 이 파일 더블클릭 → 웹 대시보드에서 즉시 반영.
# 대시보드가 안 떠 있으면 "테스트 올인원.command" 또는
# "대시보드 실행.command" 를 먼저 실행하세요.
#
# 다른 시나리오 실행하려면 첫 번째 인자로 파일 경로를 넘기면 됨:
#   ./시나리오 실행.command simulator/scenarios/other.py
set -e

cd "$(dirname "$0")"

PROJECT_ROOT="$(pwd)"
PYBIN="$PROJECT_ROOT/plc_bridge/venv/bin/python"

if [ ! -x "$PYBIN" ]; then
  echo "[err] Python venv 없음: $PYBIN"
  exit 1
fi

# default scenario: simulator/scenarios/my_scenario.py
SCENARIO_ARG="${1:-simulator/scenarios/my_scenario.py}"

# normalize to absolute
case "$SCENARIO_ARG" in
  /*) SCENARIO_PATH="$SCENARIO_ARG" ;;
  *)  SCENARIO_PATH="$PROJECT_ROOT/$SCENARIO_ARG" ;;
esac

if [ ! -f "$SCENARIO_PATH" ]; then
  echo "[err] 시나리오 파일 없음: $SCENARIO_PATH"
  exit 1
fi

echo "================================================================"
echo "[scenario] $SCENARIO_PATH"
echo "[stop]     Ctrl+C"
echo "================================================================"
echo ""

pkill -f "factory_sim.py" 2>/dev/null || true
pkill -f "simulator/scenarios/" 2>/dev/null || true

# PYTHONPATH 에 simulator/ 를 넣어 `from factory_api import f` 가 동작하게
cd "$PROJECT_ROOT/simulator"
export PYTHONPATH="$PROJECT_ROOT/simulator"
exec "$PYBIN" -u "$SCENARIO_PATH"

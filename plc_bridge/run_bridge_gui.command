#!/bin/bash
# macOS 더블클릭 실행기 — 트레이(메뉴바) 앱 버전.
#
# plc_bridge/ 안에 두고 Finder 에서 더블클릭하면:
#   - venv 없으면 자동 생성 + requirements 설치 (최초 1회)
#   - 이미 venv 있으면 PySide6 만 설치 여부 확인
#   - tray_app.py 실행 → macOS 메뉴바에 상태 LED 노출
#
# 터미널 로그 창이 뜨지만, 트레이 앱 자체는 별도 메뉴바 아이콘으로 동작.
# 디버깅용으로 터미널은 그대로 열어두고, 실제 조작은 메뉴바에서 하면 됨.

cd "$(dirname "$0")"

echo "════════════════════════════════════════════════════════════════"
echo " SmartFactory OPC UA Bridge — GUI Launcher (macOS)"
echo " $(pwd)"
echo "════════════════════════════════════════════════════════════════"

# ── venv 준비 ──────────────────────────────────────────────────────
if [ ! -d venv ]; then
    echo "[SETUP] venv 생성 + 의존성 설치 중... (1회만 실행됨)"
    python3 -m venv venv || { echo "[에러] python3 로 venv 생성 실패"; exit 1; }
    source venv/bin/activate
    python -m pip install --upgrade pip --quiet
    pip install -r requirements.txt || { echo "[에러] 의존성 설치 실패"; exit 1; }
    echo "[SETUP] 완료"
    echo
else
    source venv/bin/activate
    # PySide6 유무만 가볍게 확인
    python -c "import PySide6" 2>/dev/null || {
        echo "[SETUP] PySide6 설치 중..."
        pip install 'PySide6>=6.5.0' --quiet || { echo "[에러] PySide6 설치 실패"; exit 1; }
    }
fi

# ── 실행 ──────────────────────────────────────────────────────────
echo "[RUN] tray_app.py 실행 — 메뉴바 아이콘으로 제어하세요"
echo "────────────────────────────────────────────────────────────────"
exec python -u tray_app.py

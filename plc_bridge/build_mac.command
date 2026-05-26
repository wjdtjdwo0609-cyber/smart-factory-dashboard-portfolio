#!/bin/bash
# macOS 전용 빌드 스크립트.
# 더블클릭으로 실행하면:
#   1) venv 준비 + 의존성 설치 + PyInstaller 설치
#   2) tray_app.spec 으로 빌드 → dist/정공MES브릿지.app
#   3) Applications 폴더로 옮길지 질문
set -e

cd "$(dirname "$0")"

echo "════════════════════════════════════════════════════════════════"
echo " 정공 MES 브릿지 — macOS 빌드"
echo " $(pwd)"
echo "════════════════════════════════════════════════════════════════"

# ── venv + 의존성 ──
if [ ! -d venv ]; then
    echo "[SETUP] venv 생성…"
    python3 -m venv venv
fi
source venv/bin/activate
python -m pip install --upgrade pip --quiet
pip install -r requirements.txt --quiet
pip install pyinstaller --quiet

# ── 이전 빌드 결과물 정리 ──
rm -rf build dist

# ── 빌드 ──
echo "[BUILD] PyInstaller 실행 (수 분 소요)…"
pyinstaller tray_app.spec --noconfirm --clean

APP="dist/정공MES브릿지.app"
if [ ! -d "$APP" ]; then
    echo "[에러] 빌드 실패: $APP 이 생성되지 않았습니다."
    exit 1
fi

echo
echo "════════════════════════════════════════════════════════════════"
echo "[완료] $APP"
echo "  최초 실행 시 macOS 보안 경고가 뜨면 Finder 에서 우클릭 → 열기."
echo "  .env 파일은 .app 바로 옆 (같은 dist/ 폴더)에 두면 앱이 읽어갑니다."
echo "════════════════════════════════════════════════════════════════"

# ── Applications 폴더로 설치 제안 ──
read -p "Applications 폴더에 설치할까요? [y/N] " yn
if [[ "$yn" =~ ^[Yy]$ ]]; then
    rm -rf "/Applications/정공MES브릿지.app"
    cp -R "$APP" /Applications/
    echo "→ /Applications/정공MES브릿지.app 설치 완료"
fi

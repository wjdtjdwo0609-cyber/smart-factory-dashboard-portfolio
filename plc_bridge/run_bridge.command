#!/bin/bash
# macOS 더블클릭 실행기.
# plc_bridge/ 폴더 안에 두고 Finder 에서 더블클릭 → Terminal 에서 자동 실행.
#
# - venv 없으면 자동 생성 + requirements 설치 (최초 1회)
# - .env 없거나 서비스 키가 placeholder 면 안내 후 종료
# - 그 외에는 opcua_bridge.py 실행

cd "$(dirname "$0")"

echo "════════════════════════════════════════════════════════════════"
echo " SmartFactory OPC UA Bridge — macOS Launcher"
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
fi

# ── .env 검증 ─────────────────────────────────────────────────────
if [ ! -f .env ]; then
    echo "[에러] .env 파일이 없습니다."
    echo "       .env.example 을 복사해서 .env 를 만들고 값 채운 뒤 다시 실행."
    exit 1
fi

if grep -q "PUT_YOUR_SERVICE_ROLE_KEY_HERE" .env; then
    echo "[에러] .env 의 SUPABASE_SERVICE_KEY 가 아직 placeholder 입니다."
    echo "       Lovable Cloud → Settings → API 의 service_role key 를"
    echo "       복사해서 .env 파일의 해당 값을 교체하세요."
    exit 1
fi

# ── 실행 ──────────────────────────────────────────────────────────
echo "[RUN] opcua_bridge.py 실행 (Ctrl+C 로 종료)"
echo "────────────────────────────────────────────────────────────────"
exec python -u opcua_bridge.py

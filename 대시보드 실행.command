#!/usr/bin/env bash
# Smart Factory Dashboard (Vite dev server) 실행 런처
# 더블클릭하면:
#   1) 이 폴더로 이동
#   2) vite dev 서버 시작 (http://localhost:8080)
#   3) 2초 후 기본 브라우저로 자동 오픈
#   Ctrl+C 로 종료
set -e
cd "$(dirname "$0")"

# Homebrew Node가 PATH에 있어야 npm 사용 가능
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# node_modules 없으면 설치
if [ ! -d node_modules ]; then
  echo "[setup] node_modules 없음 → npm install 실행 중..."
  npm install
fi

(sleep 2 && open "http://localhost:8080/") &

echo "[run] vite dev 시작. 종료는 Ctrl+C"
npm run dev

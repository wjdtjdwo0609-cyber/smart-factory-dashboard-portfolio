@echo off
REM ==================================================================
REM  SmartFactory OPC UA Bridge - Windows Launcher
REM  plc_bridge\ 폴더 안에 두고 더블클릭하면 실행됩니다.
REM  - venv 없으면 자동 생성 + requirements 설치
REM  - .env 검증 후 opcua_bridge.py 실행
REM ==================================================================

cd /d "%~dp0"

echo ================================================================
echo  SmartFactory OPC UA Bridge - Windows Launcher
echo  %CD%
echo ================================================================

REM -- venv 준비 --
if not exist venv (
    echo [SETUP] venv 생성 + 의존성 설치 중... (1회만 실행됨)
    python -m venv venv
    if errorlevel 1 (
        echo [에러] python 으로 venv 생성 실패. Python 설치 여부 확인 필요.
        pause
        exit /b 1
    )
    call venv\Scripts\activate.bat
    python -m pip install --upgrade pip --quiet
    pip install -r requirements.txt
    if errorlevel 1 (
        echo [에러] 의존성 설치 실패.
        pause
        exit /b 1
    )
    echo [SETUP] 완료
    echo.
) else (
    call venv\Scripts\activate.bat
)

REM -- .env 검증 --
if not exist .env (
    echo [에러] .env 파일이 없습니다.
    echo        .env.example 을 복사해서 .env 를 만들고 값 채운 뒤 다시 실행.
    pause
    exit /b 1
)

findstr /C:"PUT_YOUR_SERVICE_ROLE_KEY_HERE" .env >nul
if not errorlevel 1 (
    echo [에러] .env 의 SUPABASE_SERVICE_KEY 가 아직 placeholder 입니다.
    echo        Lovable Cloud 의 service_role key 를 복사해서 .env 를 교체하세요.
    pause
    exit /b 1
)

REM -- 실행 --
echo [RUN] opcua_bridge.py 실행 (Ctrl+C 로 종료)
echo ----------------------------------------------------------------
python -u opcua_bridge.py
pause

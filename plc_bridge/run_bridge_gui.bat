@echo off
REM ==================================================================
REM  SmartFactory OPC UA Bridge - GUI Launcher (Windows)
REM  plc_bridge\ 안에 두고 더블클릭 → 시스템 트레이 아이콘 노출.
REM  - venv 없으면 자동 생성 + requirements 설치
REM  - 이미 있으면 PySide6 설치 여부만 확인
REM  - tray_app.py 실행
REM ==================================================================

cd /d "%~dp0"

echo ================================================================
echo  SmartFactory OPC UA Bridge - GUI Launcher (Windows)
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
    python -c "import PySide6" 2>nul
    if errorlevel 1 (
        echo [SETUP] PySide6 설치 중...
        pip install "PySide6>=6.5.0" --quiet
        if errorlevel 1 (
            echo [에러] PySide6 설치 실패.
            pause
            exit /b 1
        )
    )
)

REM -- 실행 --
echo [RUN] tray_app.py 실행 - 시스템 트레이 아이콘으로 제어하세요
echo ----------------------------------------------------------------
python -u tray_app.py

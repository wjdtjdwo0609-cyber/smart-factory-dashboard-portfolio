@echo off
REM ==================================================================
REM  정공 MES 브릿지 — Windows 빌드 스크립트
REM  더블클릭으로 실행하면:
REM   1) venv 준비 + 의존성 설치 + PyInstaller 설치
REM   2) tray_app.spec 으로 빌드 → dist\정공MES브릿지\정공MES브릿지.exe
REM ==================================================================

cd /d "%~dp0"

echo ================================================================
echo  정공 MES 브릿지 - Windows 빌드
echo  %CD%
echo ================================================================

REM -- venv + 의존성 --
if not exist venv (
    echo [SETUP] venv 생성...
    python -m venv venv
    if errorlevel 1 (
        echo [에러] python 으로 venv 생성 실패. Python 3.10+ 필요.
        pause
        exit /b 1
    )
)
call venv\Scripts\activate.bat
python -m pip install --upgrade pip --quiet
pip install -r requirements.txt --quiet
if errorlevel 1 (
    echo [에러] 의존성 설치 실패.
    pause
    exit /b 1
)
pip install pyinstaller --quiet

REM -- 이전 빌드 결과물 정리 --
if exist build rmdir /s /q build
if exist dist rmdir /s /q dist

REM -- 빌드 --
echo [BUILD] PyInstaller 실행 (수 분 소요)...
pyinstaller tray_app.spec --noconfirm --clean
if errorlevel 1 (
    echo [에러] 빌드 실패.
    pause
    exit /b 1
)

if not exist "dist\정공MES브릿지\정공MES브릿지.exe" (
    echo [에러] 빌드 산출물을 찾지 못했습니다.
    pause
    exit /b 1
)

echo.
echo ================================================================
echo [완료] dist\정공MES브릿지\정공MES브릿지.exe
echo   최초 실행 시 Windows Defender SmartScreen 경고가 뜨면
echo   "추가 정보" - "실행" 으로 진행하세요.
echo   .env 파일은 exe 와 같은 폴더에 두면 앱이 읽어갑니다.
echo ================================================================
pause

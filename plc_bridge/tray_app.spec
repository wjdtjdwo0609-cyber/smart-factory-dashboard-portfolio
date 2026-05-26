# -*- mode: python ; coding: utf-8 -*-
"""
PyInstaller spec — 정공 MES 브릿지 GUI.

하나의 엔트리(tray_app.py) 가 두 역할을 겸함:
  - 기본 실행: 트레이/메뉴바 GUI
  - env _SMARTFACTORY_BRIDGE_CHILD=1 로 재실행 시: 브릿지 본체(opcua_bridge.main)

macOS/Windows 에서 각각 빌드:
  - macOS:  pyinstaller tray_app.spec   → dist/정공MES브릿지.app
  - Windows: pyinstaller tray_app.spec  → dist/정공MES브릿지/정공MES브릿지.exe
"""

import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules, collect_data_files

block_cipher = None
here = Path(SPECPATH)  # noqa: F821 (PyInstaller 가 주입)

# 런타임에 숨어있는 imports 를 전부 수집
hidden = (
    collect_submodules("asyncua")
    + collect_submodules("pymcprotocol")
    + collect_submodules("supabase")
    + collect_submodules("postgrest")
    + collect_submodules("gotrue")
    + collect_submodules("realtime")
    + collect_submodules("storage3")
    + [
        "dotenv",
        "PySide6.QtCore",
        "PySide6.QtGui",
        "PySide6.QtWidgets",
    ]
)

datas = [
    (str(here / "tray_icons"), "tray_icons"),
    (str(here / ".env.example"), "."),
]

# asyncua 는 XML 스키마·인증서 등을 패키지 내부 data 로 동봉하므로 반드시 수집
datas += collect_data_files("asyncua")
# supabase-py 쪽도 (gotrue/postgrest 버전문자열 파일 등)
datas += collect_data_files("supabase")
datas += collect_data_files("postgrest")
datas += collect_data_files("gotrue")
datas += collect_data_files("realtime")
datas += collect_data_files("storage3")

a = Analysis(
    [str(here / "tray_app.py")],
    pathex=[str(here)],
    binaries=[],
    datas=datas,
    hiddenimports=hidden,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter"],  # 사용 안 함, 크기 줄이기
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

APP_NAME = "정공MES브릿지"

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name=APP_NAME,
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,   # GUI 앱 — 윈도우에서 콘솔 창 안 뜨도록
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name=APP_NAME,
)

# macOS 전용: .app 번들 생성
if sys.platform == "darwin":
    app = BUNDLE(
        coll,
        name=f"{APP_NAME}.app",
        icon=None,
        bundle_identifier="com.smartfactory.mes.bridge",
        info_plist={
            "CFBundleName": APP_NAME,
            "CFBundleDisplayName": "정공 MES 브릿지",
            "CFBundleShortVersionString": "1.0.0",
            "CFBundleVersion": "1.0.0",
            # Info.plist 의 LSUIElement=1 → Dock 아이콘 숨기고 메뉴바 앱처럼 동작
            "LSUIElement": True,
            "NSHighResolutionCapable": True,
        },
    )

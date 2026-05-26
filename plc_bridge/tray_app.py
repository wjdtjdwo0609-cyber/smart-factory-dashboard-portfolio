"""
정공 MES — 브릿지 트레이/메뉴바 앱.

더블클릭으로 실행하면 상단 메뉴바(macOS) 또는 시스템 트레이(Windows)에
상태 LED 아이콘이 뜨고, 클릭으로 시작/중지/로그 열기/설정/대시보드 열기/종료를
모두 수행할 수 있다.

개발 모드(소스에서 실행): 자식 프로세스로 `python -u opcua_bridge.py` 를 스폰.
번들 모드(PyInstaller frozen): 환경변수 `_SMARTFACTORY_BRIDGE_CHILD=1` 을 붙여
자기 자신(sys.executable) 을 재실행 → 단일 실행파일로 배포 가능.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# ══════════════════════════════════════════════════════════════════════
#  자식 모드 진입: frozen 번들에서 __main__ 은 tray GUI 로 시작하지만,
#  자기 자신을 재실행할 때는 이 env 플래그로 브릿지 모드로 전환됨.
# ══════════════════════════════════════════════════════════════════════
if os.environ.get("_SMARTFACTORY_BRIDGE_CHILD") == "1":
    from opcua_bridge import main as _bridge_main
    _bridge_main()
    sys.exit(0)

from PySide6.QtCore import QProcess, QProcessEnvironment, QUrl, QTimer
from PySide6.QtGui import QAction, QIcon, QDesktopServices
from PySide6.QtWidgets import QApplication, QMenu, QMessageBox, QSystemTrayIcon

from config_dialog import ConfigDialog, ENV_PATH, _read_env
from log_window import LogWindow

IS_FROZEN = getattr(sys, "frozen", False)

# 번들 모드: 리소스(tray_icons, .env 등) 는 sys._MEIPASS (onefile) 또는 실행파일 폴더에 있음
if IS_FROZEN:
    BRIDGE_DIR = Path(sys._MEIPASS) if hasattr(sys, "_MEIPASS") else Path(sys.executable).parent
    BRIDGE_ENTRY = None  # 번들에선 opcua_bridge.py 파일이 없음. 자기-스폰 사용.
else:
    BRIDGE_DIR = Path(__file__).resolve().parent
    BRIDGE_ENTRY = BRIDGE_DIR / "opcua_bridge.py"

ICON_DIR = BRIDGE_DIR / "tray_icons"
DEFAULT_DASHBOARD_URL = "http://localhost:8080"

STATE_OFF = "gray"       # 브릿지가 안 도는 상태
STATE_STARTING = "yellow"  # 시작 중, 아직 OPC UA / Supabase 준비 안 됨
STATE_RUNNING = "green"  # 정상 동작 중
STATE_ERROR = "red"      # 연결 실패/예외

STATE_LABEL = {
    STATE_OFF:      "중지됨",
    STATE_STARTING: "시작 중…",
    STATE_RUNNING:  "정상 동작 중",
    STATE_ERROR:    "오류 발생",
}


def _icon(name: str) -> QIcon:
    # 64px 를 기본으로, 32px 도 추가 → Qt 가 DPR 에 맞춰 선택
    icon = QIcon(str(ICON_DIR / f"{name}_64.png"))
    icon.addFile(str(ICON_DIR / f"{name}_32.png"))
    return icon


class TrayApp:
    def __init__(self, app: QApplication) -> None:
        self.app = app
        self.state = STATE_OFF
        self.opc_ua_ready = False
        self.sb_ready = False
        self.last_error_line: str | None = None

        self.process: QProcess | None = None

        # ── 로그 창 (숨김 상태로 시작) ──
        self.log_win = LogWindow()

        # ── 트레이 아이콘 + 메뉴 ──
        self.tray = QSystemTrayIcon()
        self.tray.setIcon(_icon(STATE_OFF))
        self.tray.setToolTip("정공 MES 브릿지 — 중지됨")

        menu = QMenu()

        self.action_status = QAction("상태: 중지됨")
        self.action_status.setEnabled(False)
        menu.addAction(self.action_status)
        menu.addSeparator()

        self.action_start = QAction("▶  시작")
        self.action_start.triggered.connect(self.start_bridge)
        menu.addAction(self.action_start)

        self.action_stop = QAction("⏹  중지")
        self.action_stop.triggered.connect(self.stop_bridge)
        self.action_stop.setEnabled(False)
        menu.addAction(self.action_stop)

        self.action_restart = QAction("🔄  재시작")
        self.action_restart.triggered.connect(self.restart_bridge)
        self.action_restart.setEnabled(False)
        menu.addAction(self.action_restart)

        menu.addSeparator()

        action_dashboard = QAction("📊  대시보드 열기")
        action_dashboard.triggered.connect(self.open_dashboard)
        menu.addAction(action_dashboard)

        action_logs = QAction("📜  로그 창 열기")
        action_logs.triggered.connect(self.toggle_logs)
        menu.addAction(action_logs)

        action_config = QAction("⚙️  설정 편집…")
        action_config.triggered.connect(self.open_config)
        menu.addAction(action_config)

        menu.addSeparator()

        action_quit = QAction("❌  종료")
        action_quit.triggered.connect(self.quit)
        menu.addAction(action_quit)

        self.tray.setContextMenu(menu)
        self.tray.activated.connect(self._on_tray_activated)
        self.tray.show()

        # macOS: 마지막 창 닫아도 앱 유지
        self.app.setQuitOnLastWindowClosed(False)

    # ──────────────────────────────────────────
    #  브릿지 프로세스 제어
    # ──────────────────────────────────────────
    def start_bridge(self) -> None:
        if self.process is not None and self.process.state() != QProcess.NotRunning:
            return
        if not ENV_PATH.exists():
            QMessageBox.warning(
                None, "설정 필요",
                f".env 파일이 없습니다. 설정을 편집해 주세요.\n{ENV_PATH}",
            )
            self.open_config()
            return

        self.opc_ua_ready = False
        self.sb_ready = False
        self._set_state(STATE_STARTING)
        self.log_win.append(f"[TRAY] 브릿지 시작: {BRIDGE_ENTRY}")

        self.process = QProcess()
        self.process.setProcessChannelMode(QProcess.MergedChannels)
        # 번들 모드에선 .env 가 실행파일 옆에 있을 수 있으므로 cwd 를 그 쪽으로
        work_dir = str(ENV_PATH.parent if IS_FROZEN else BRIDGE_DIR)
        self.process.setWorkingDirectory(work_dir)

        env = QProcessEnvironment.systemEnvironment()
        env.insert("PYTHONUNBUFFERED", "1")
        if IS_FROZEN:
            env.insert("_SMARTFACTORY_BRIDGE_CHILD", "1")
        self.process.setProcessEnvironment(env)
        self.process.readyReadStandardOutput.connect(self._on_stdout)
        self.process.finished.connect(self._on_finished)
        self.process.errorOccurred.connect(self._on_error)

        if IS_FROZEN:
            # 자기 자신(번들 실행파일)을 브릿지 모드로 재실행
            self.process.start(sys.executable, [])
        else:
            self.process.start(sys.executable, ["-u", str(BRIDGE_ENTRY)])

        self.action_start.setEnabled(False)
        self.action_stop.setEnabled(True)
        self.action_restart.setEnabled(True)

    def stop_bridge(self) -> None:
        if self.process is None or self.process.state() == QProcess.NotRunning:
            self._set_state(STATE_OFF)
            return
        self.log_win.append("[TRAY] 중지 요청 → SIGTERM")
        self.process.terminate()
        if not self.process.waitForFinished(3000):
            self.log_win.append("[TRAY] 3초 내 종료 안 됨 → SIGKILL")
            self.process.kill()
            self.process.waitForFinished(2000)

    def restart_bridge(self) -> None:
        self.log_win.append("[TRAY] 재시작 요청")
        self.stop_bridge()
        QTimer.singleShot(500, self.start_bridge)

    # ──────────────────────────────────────────
    #  QProcess 시그널 핸들러
    # ──────────────────────────────────────────
    def _on_stdout(self) -> None:
        assert self.process is not None
        data = bytes(self.process.readAllStandardOutput()).decode("utf-8", errors="replace")
        for line in data.splitlines():
            self.log_win.append(line)
            self._apply_line_to_state(line)

    def _on_finished(self, exit_code: int, exit_status: QProcess.ExitStatus) -> None:
        self.log_win.append(f"[TRAY] 브릿지 종료 (exit={exit_code})")
        was_running = self.state in (STATE_RUNNING, STATE_STARTING)
        self.process = None
        self.action_start.setEnabled(True)
        self.action_stop.setEnabled(False)
        self.action_restart.setEnabled(False)

        if exit_code != 0 and was_running:
            self._set_state(STATE_ERROR)
            self._notify("브릿지가 비정상 종료됐습니다.",
                         self.last_error_line or f"exit code {exit_code}", critical=True)
        else:
            self._set_state(STATE_OFF)

    def _on_error(self, err: QProcess.ProcessError) -> None:
        msg = f"프로세스 오류: {err}"
        self.log_win.append(f"[TRAY] {msg}")
        self._notify("브릿지 실행 오류", msg, critical=True)
        self._set_state(STATE_ERROR)

    # ──────────────────────────────────────────
    #  로그 라인 → 상태 전이 규칙
    # ──────────────────────────────────────────
    def _apply_line_to_state(self, line: str) -> None:
        # READY 마커 — STARTING 단계에서만 그린으로 자동 승격 (ERROR 에선 유지)
        if line.startswith("[OPC UA]") and "서버 시작" in line:
            self.opc_ua_ready = True
        if line.startswith("[SB]") and "동기화 시작" in line:
            self.sb_ready = True
        if (
            self.opc_ua_ready
            and self.sb_ready
            and self.state == STATE_STARTING
        ):
            self._set_state(STATE_RUNNING)
            self._notify("브릿지 정상 동작 중", "OPC UA + Supabase 동기화 준비 완료")

        # 오류 키워드 — RED 전이 (한 번 RED 면 사용자 재시작 전까지 유지)
        if any(k in line for k in ("[에러]", "실패", "오류", "Traceback")):
            self.last_error_line = line
            if self.state != STATE_ERROR:
                self._set_state(STATE_ERROR)
                self._notify("브릿지 오류", line[:180], critical=True)
            return

        # 연결 끊김 → 재시도 중 (yellow). RUNNING 에서만 강등.
        if ("연결 끊김" in line or "재연결" in line) and self.state == STATE_RUNNING:
            self._set_state(STATE_STARTING)

    # ──────────────────────────────────────────
    #  메뉴 액션
    # ──────────────────────────────────────────
    def open_dashboard(self) -> None:
        env = _read_env()
        url = env.get("DASHBOARD_URL", DEFAULT_DASHBOARD_URL) or DEFAULT_DASHBOARD_URL
        QDesktopServices.openUrl(QUrl(url))

    def toggle_logs(self) -> None:
        if self.log_win.isVisible():
            self.log_win.hide()
        else:
            self.log_win.show()
            self.log_win.raise_()
            self.log_win.activateWindow()

    def open_config(self) -> None:
        dlg = ConfigDialog()
        if dlg.exec() == ConfigDialog.Accepted and self.process is not None:
            answer = QMessageBox.question(
                None, "재시작 필요",
                ".env 를 저장했습니다. 지금 브릿지를 재시작할까요?",
            )
            if answer == QMessageBox.Yes:
                self.restart_bridge()

    def quit(self) -> None:
        if self.process is not None and self.process.state() != QProcess.NotRunning:
            self.stop_bridge()
        self.tray.hide()
        self.app.quit()

    def _on_tray_activated(self, reason: QSystemTrayIcon.ActivationReason) -> None:
        # Windows: 좌클릭으로 로그 창 토글. macOS 는 메뉴바라 해당 안 됨.
        if reason == QSystemTrayIcon.Trigger:
            self.toggle_logs()

    # ──────────────────────────────────────────
    #  상태 반영
    # ──────────────────────────────────────────
    def _set_state(self, state: str) -> None:
        self.state = state
        label = STATE_LABEL[state]
        self.tray.setIcon(_icon(state))
        self.tray.setToolTip(f"정공 MES 브릿지 — {label}")
        self.action_status.setText(f"상태: {label}")

    def _notify(self, title: str, message: str, critical: bool = False) -> None:
        icon = QSystemTrayIcon.Critical if critical else QSystemTrayIcon.Information
        self.tray.showMessage(title, message, icon, 4000)


def main() -> int:
    os.environ.setdefault("QT_MAC_WANTS_LAYER", "1")
    app = QApplication(sys.argv)

    if not QSystemTrayIcon.isSystemTrayAvailable():
        QMessageBox.critical(
            None, "트레이 사용 불가",
            "이 OS 에서 시스템 트레이/메뉴바 아이콘을 사용할 수 없습니다.",
        )
        return 1

    tray = TrayApp(app)

    # 자동 시작 (첫 실행 시 번거로움 줄이기)
    if ENV_PATH.exists():
        QTimer.singleShot(200, tray.start_bridge)
    else:
        QTimer.singleShot(200, tray.open_config)

    return app.exec()


if __name__ == "__main__":
    sys.exit(main())

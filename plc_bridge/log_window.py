"""
브릿지 로그 창: 자식 프로세스(opcua_bridge.py) stdout 을 색상 입혀 스트리밍.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QTextCharFormat, QTextCursor
from PySide6.QtWidgets import (
    QCheckBox,
    QFileDialog,
    QHBoxLayout,
    QMainWindow,
    QPlainTextEdit,
    QPushButton,
    QWidget,
    QVBoxLayout,
)

MAX_BLOCKS = 500


def _classify(line: str) -> str:
    """로그 한 줄을 레벨로 분류."""
    lower = line.lower()
    if "[에러]" in line or "에러:" in line or "실패" in line or "오류" in line:
        return "error"
    if "[종료]" in line or "경고" in line or "재연결" in line or "재시도" in line:
        return "warn"
    if line.startswith("[OPC UA]") or line.startswith("[IO]") or line.startswith("[SB]") or line.startswith("[PLC]"):
        return "info"
    return "plain"


_COLORS = {
    "error": QColor(239, 68, 68),
    "warn":  QColor(234, 179, 8),
    "info":  QColor(34, 197, 94),
    "plain": QColor(203, 213, 225),
}


class LogWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.setWindowTitle("정공 MES — 브릿지 로그")
        self.resize(780, 460)

        central = QWidget()
        self.setCentralWidget(central)
        layout = QVBoxLayout(central)
        layout.setContentsMargins(8, 8, 8, 8)

        self.view = QPlainTextEdit()
        self.view.setReadOnly(True)
        self.view.setMaximumBlockCount(MAX_BLOCKS)
        self.view.setStyleSheet(
            "QPlainTextEdit { background-color: #0f172a; color: #cbd5e1;"
            " font-family: 'JetBrains Mono', 'Menlo', monospace; font-size: 12px; }"
        )
        layout.addWidget(self.view)

        controls = QHBoxLayout()
        self.autoscroll = QCheckBox("자동 스크롤")
        self.autoscroll.setChecked(True)
        controls.addWidget(self.autoscroll)
        controls.addStretch()

        clear_btn = QPushButton("지우기")
        clear_btn.clicked.connect(self.view.clear)
        controls.addWidget(clear_btn)

        save_btn = QPushButton("파일로 저장")
        save_btn.clicked.connect(self._save)
        controls.addWidget(save_btn)

        layout.addLayout(controls)

    def append(self, line: str) -> None:
        level = _classify(line)
        fmt = QTextCharFormat()
        fmt.setForeground(_COLORS[level])

        cursor = self.view.textCursor()
        cursor.movePosition(QTextCursor.End)
        cursor.insertText(line.rstrip() + "\n", fmt)

        if self.autoscroll.isChecked():
            self.view.moveCursor(QTextCursor.End)

    def _save(self) -> None:
        default = f"bridge-log-{datetime.now():%Y%m%d-%H%M%S}.txt"
        path, _ = QFileDialog.getSaveFileName(self, "로그 저장", default, "Text (*.txt)")
        if not path:
            return
        Path(path).write_text(self.view.toPlainText(), encoding="utf-8")

    def closeEvent(self, event) -> None:  # noqa: N802 (Qt override)
        # Close button → just hide so tray app keeps collecting lines
        event.ignore()
        self.hide()

"""
.env 파일을 폼으로 편집하는 다이얼로그. 주석·빈 줄·다른 키는 보존.

2개 탭으로 구성:
  [PLC 연결] - PLC IP/Port/타입/프레임/통신옵션 + 연결 테스트 버튼 (GX Works2 호환)
  [고급]     - Supabase URL/Key + 대시보드 URL + Supabase 연결 테스트
"""

from __future__ import annotations

import sys
from pathlib import Path

from PySide6.QtCore import QObject, QRunnable, Qt, QThreadPool, Signal, Slot
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDialog,
    QDialogButtonBox,
    QFormLayout,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QSpinBox,
    QTabWidget,
    QVBoxLayout,
    QWidget,
)


def _env_dir() -> Path:
    """.env 파일이 위치할 디렉토리.

    - 개발 모드: 이 소스 파일 옆
    - 번들 모드(PyInstaller): 실행 바이너리 옆 (macOS .app 번들은 .app 의 부모)
      → 사용자가 Finder/탐색기에서 직접 편집할 수 있는 위치
    """
    if getattr(sys, "frozen", False):
        exe = Path(sys.executable).resolve()
        # macOS .app/Contents/MacOS/exe → .app 을 담고 있는 상위 폴더로 올라감
        for parent in exe.parents:
            if parent.suffix == ".app":
                return parent.parent
        return exe.parent
    return Path(__file__).resolve().parent


ENV_PATH = _env_dir() / ".env"
ENV_EXAMPLE_PATH = _env_dir() / ".env.example"
# 번들된 경우 소스에 포함된 .env.example 을 폴백으로 사용
_BUNDLED_EXAMPLE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent)) / ".env.example"

# UI 레이블 → pymcprotocol plctype 값
PLC_TYPE_OPTIONS = [
    ("Q 시리즈 (Type3E)",       "Q",    "3E"),
    ("L 시리즈 (Type3E)",       "L",    "3E"),
    ("QnA 시리즈 (Type3E)",     "QnA",  "3E"),
    ("iQ-L 시리즈 (Type3E)",    "iQ-L", "3E"),
    ("iQ-R 시리즈 (Type4E)",    "iQ-R", "4E"),
]


def _read_env() -> dict[str, str]:
    """`.env` 를 key→value 딕셔너리로 읽음. 파일 없으면 폴백 순으로 참고."""
    for src in (ENV_PATH, ENV_EXAMPLE_PATH, _BUNDLED_EXAMPLE):
        if src.exists():
            break
    else:
        return {}
    values: dict[str, str] = {}
    for line in src.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def _write_env_preserving(updates: dict[str, str]) -> None:
    """.env 를 읽어 지정된 키만 치환하고 나머지(주석 포함)는 보존하며 저장.
    .env 가 없으면 번들된 .env.example 의 템플릿을 시드로 사용."""
    if ENV_PATH.exists():
        existing = ENV_PATH.read_text(encoding="utf-8").splitlines()
    elif _BUNDLED_EXAMPLE.exists():
        existing = _BUNDLED_EXAMPLE.read_text(encoding="utf-8").splitlines()
    else:
        existing = []

    # .env 의 부모 디렉토리가 없으면 만들어준다 (번들 실행 시 가끔 필요)
    ENV_PATH.parent.mkdir(parents=True, exist_ok=True)

    seen: set[str] = set()
    new_lines: list[str] = []

    for raw in existing:
        stripped = raw.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            new_lines.append(raw)
            continue
        key = stripped.split("=", 1)[0].strip()
        if key in updates:
            new_lines.append(f"{key}={updates[key]}")
            seen.add(key)
        else:
            new_lines.append(raw)

    missing = [k for k in updates if k not in seen]
    if missing:
        if new_lines and new_lines[-1].strip() != "":
            new_lines.append("")
        new_lines.append("# 트레이 앱 설정 창에서 추가된 항목")
        for k in missing:
            new_lines.append(f"{k}={updates[k]}")

    ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


# ═══════════════════════════════════════════════════════════
#  연결 테스트 워커 (UI 멈추지 않게 백그라운드 스레드에서 실행)
# ═══════════════════════════════════════════════════════════
class _TestSignals(QObject):
    done = Signal(bool, str)  # (성공, 메시지)


class _PlcTestWorker(QRunnable):
    def __init__(self, plctype: str, frame: str, ip: str, port: int,
                 commtype: str, network: int, pc: int) -> None:
        super().__init__()
        self.signals = _TestSignals()
        self.plctype = plctype
        self.frame = frame
        self.ip = ip
        self.port = port
        self.commtype = commtype
        self.network = network
        self.pc = pc

    @Slot()
    def run(self) -> None:
        try:
            import pymcprotocol
            cls = pymcprotocol.Type4E if self.frame == "4E" else pymcprotocol.Type3E
            plc = cls(self.plctype)
            plc.setaccessopt(commtype=self.commtype, network=self.network, pc=self.pc)
            plc.connect(self.ip, self.port)
            try:
                vals = plc.batchread_wordunits("D0", 1)
                msg = f"연결 성공. D0 = {vals[0]}"
            finally:
                plc.close()
            self.signals.done.emit(True, msg)
        except Exception as e:
            self.signals.done.emit(False, f"{type(e).__name__}: {e}")


class _SbTestWorker(QRunnable):
    def __init__(self, url: str, key: str) -> None:
        super().__init__()
        self.signals = _TestSignals()
        self.url = url
        self.key = key

    @Slot()
    def run(self) -> None:
        try:
            from supabase import create_client
            sb = create_client(self.url, self.key)
            r = sb.table("factory_status").select("id,updated_at").eq("id", 1).execute()
            if r.data:
                self.signals.done.emit(True, f"연결 성공. factory_status id=1 확인됨.")
            else:
                self.signals.done.emit(False, "응답은 왔으나 factory_status 행이 비어있음")
        except Exception as e:
            self.signals.done.emit(False, f"{type(e).__name__}: {e}")


# ═══════════════════════════════════════════════════════════
#  다이얼로그
# ═══════════════════════════════════════════════════════════
class ConfigDialog(QDialog):
    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.setWindowTitle("브릿지 설정")
        self.setMinimumWidth(560)
        self.setMinimumHeight(460)

        self._pool = QThreadPool.globalInstance()
        current = _read_env()

        tabs = QTabWidget()
        tabs.addTab(self._build_plc_tab(current), "PLC 연결")
        tabs.addTab(self._build_advanced_tab(current), "고급 / Supabase")

        buttons = QDialogButtonBox(QDialogButtonBox.Save | QDialogButtonBox.Cancel)
        buttons.accepted.connect(self._save_and_close)
        buttons.rejected.connect(self.reject)

        layout = QVBoxLayout(self)
        layout.addWidget(tabs)
        layout.addWidget(buttons)

    # ── PLC 연결 탭 ─────────────────────────────────────
    def _build_plc_tab(self, current: dict[str, str]) -> QWidget:
        w = QWidget()
        form = QFormLayout()

        self.mock = QCheckBox("MOCK 모드 (PLC 없이 가짜 값 사용 — macOS 개발/테스트용)")
        self.mock.setChecked(current.get("MOCK_PLC", "0") == "1")
        form.addRow("", self.mock)

        # PLC 시리즈 선택
        self.plc_series = QComboBox()
        for label, _, _ in PLC_TYPE_OPTIONS:
            self.plc_series.addItem(label)
        # 현재 저장값 매칭
        cur_type = current.get("PLC_TYPE", "Q")
        cur_frame = current.get("PLC_FRAME", "3E")
        for i, (_, pt, fr) in enumerate(PLC_TYPE_OPTIONS):
            if pt == cur_type and fr == cur_frame:
                self.plc_series.setCurrentIndex(i)
                break
        form.addRow("PLC 시리즈", self.plc_series)

        self.plc_ip = QLineEdit(current.get("PLC_IP", "192.168.1.10"))
        self.plc_ip.setPlaceholderText("실 PLC IP 또는 GX Works2 시뮬레이터 호스트")
        form.addRow("PLC IP", self.plc_ip)

        self.plc_port = QSpinBox()
        self.plc_port.setRange(1, 65535)
        self.plc_port.setValue(int(current.get("PLC_PORT", "5000") or 5000))
        form.addRow("PLC Port", self.plc_port)

        # 통신 타입
        self.comm_type = QComboBox()
        self.comm_type.addItems(["Binary (기본)", "ASCII"])
        if current.get("PLC_COMM_TYPE", "binary").lower() == "ascii":
            self.comm_type.setCurrentIndex(1)
        form.addRow("통신 방식", self.comm_type)

        # 네트워크 번호
        self.network_no = QSpinBox()
        self.network_no.setRange(0, 240)
        self.network_no.setValue(int(current.get("PLC_NETWORK", "0") or 0))
        form.addRow("네트워크 번호", self.network_no)

        # PLC 번호 (보통 0xFF = 자기자신)
        self.pc_no = QSpinBox()
        self.pc_no.setRange(0, 255)
        self.pc_no.setValue(int(current.get("PLC_PC_NO", "255") or 255))
        self.pc_no.setToolTip("자기 자신이면 255 (0xFF). 타 CPU 접속 시만 변경.")
        form.addRow("PLC 번호", self.pc_no)

        # 연결 테스트 버튼 + 결과
        test_row = QHBoxLayout()
        self.plc_test_btn = QPushButton("🔌 PLC 연결 테스트")
        self.plc_test_btn.clicked.connect(self._test_plc)
        test_row.addWidget(self.plc_test_btn)
        self.plc_test_label = QLabel("")
        self.plc_test_label.setWordWrap(True)
        test_row.addWidget(self.plc_test_label, stretch=1)

        # 도움말
        hint = QLabel(
            "<b>GX Works2 + Q/L 시리즈</b>: '3E' 계열 선택, PLC 이더넷 모듈의 "
            "파라미터 설정에서 지정한 IP/포트 입력.<br>"
            "<b>GX Simulator 2</b>: MELSOFT 전용 통신이라 외부 MC Protocol 접속은 제한적 "
            "— 실 PLC 또는 GX Simulator 3 사용을 권장.<br>"
            "<b>GX Simulator 3 (GX Works3)</b>: 127.0.0.1 + 시뮬레이터 설정 포트."
        )
        hint.setWordWrap(True)
        hint.setTextFormat(Qt.RichText)
        hint.setStyleSheet("color: #94a3b8; font-size: 11px;")

        layout = QVBoxLayout(w)
        layout.addLayout(form)
        layout.addLayout(test_row)
        layout.addSpacing(4)
        layout.addWidget(hint)
        layout.addStretch()
        return w

    # ── 고급 / Supabase 탭 ───────────────────────────────
    def _build_advanced_tab(self, current: dict[str, str]) -> QWidget:
        w = QWidget()
        form = QFormLayout()

        self.url = QLineEdit(current.get("SUPABASE_URL", ""))
        self.url.setPlaceholderText("https://xxxx.supabase.co")
        form.addRow("Supabase URL", self.url)

        key_row = QHBoxLayout()
        self.key = QLineEdit(current.get("SUPABASE_SERVICE_KEY", ""))
        self.key.setEchoMode(QLineEdit.Password)
        self.key.setPlaceholderText("eyJhbGci... (anon 또는 service_role)")
        key_row.addWidget(self.key)
        show_btn = QPushButton("👁")
        show_btn.setCheckable(True)
        show_btn.setFixedWidth(36)
        show_btn.toggled.connect(
            lambda on: self.key.setEchoMode(QLineEdit.Normal if on else QLineEdit.Password)
        )
        key_row.addWidget(show_btn)
        form.addRow("Supabase Key", key_row)

        self.dashboard_url = QLineEdit(current.get("DASHBOARD_URL", "http://localhost:8080"))
        self.dashboard_url.setPlaceholderText("트레이 메뉴 '대시보드 열기' 가 사용할 URL")
        form.addRow("대시보드 URL", self.dashboard_url)

        # Supabase 연결 테스트
        test_row = QHBoxLayout()
        self.sb_test_btn = QPushButton("☁️  Supabase 연결 테스트")
        self.sb_test_btn.clicked.connect(self._test_sb)
        test_row.addWidget(self.sb_test_btn)
        self.sb_test_label = QLabel("")
        self.sb_test_label.setWordWrap(True)
        test_row.addWidget(self.sb_test_label, stretch=1)

        hint = QLabel(
            "대부분의 환경에서 Supabase 연결은 <b>anon 키만으로 자동 동작</b>합니다 "
            "(RLS 정책이 public INSERT/UPDATE 를 허용 중). 이 값은 한 번 넣은 뒤 건드릴 일이 거의 없습니다."
        )
        hint.setWordWrap(True)
        hint.setTextFormat(Qt.RichText)
        hint.setStyleSheet("color: #94a3b8; font-size: 11px;")

        layout = QVBoxLayout(w)
        layout.addLayout(form)
        layout.addLayout(test_row)
        layout.addSpacing(4)
        layout.addWidget(hint)
        layout.addStretch()
        return w

    # ── 테스트 트리거 ─────────────────────────────────────
    def _set_testing(self, btn: QPushButton, label: QLabel) -> None:
        btn.setEnabled(False)
        label.setText("테스트 중…")
        label.setStyleSheet("color: #94a3b8;")

    def _test_plc(self) -> None:
        if self.mock.isChecked():
            self.plc_test_label.setText("MOCK 모드에선 실제 연결이 없습니다.")
            self.plc_test_label.setStyleSheet("color: #94a3b8;")
            return

        idx = self.plc_series.currentIndex()
        _, plctype, frame = PLC_TYPE_OPTIONS[idx]
        commtype = "ascii" if self.comm_type.currentIndex() == 1 else "binary"

        self._set_testing(self.plc_test_btn, self.plc_test_label)
        worker = _PlcTestWorker(
            plctype=plctype,
            frame=frame,
            ip=self.plc_ip.text().strip(),
            port=self.plc_port.value(),
            commtype=commtype,
            network=self.network_no.value(),
            pc=self.pc_no.value(),
        )
        worker.signals.done.connect(self._on_plc_test_done)
        self._pool.start(worker)

    def _on_plc_test_done(self, ok: bool, msg: str) -> None:
        self.plc_test_btn.setEnabled(True)
        self.plc_test_label.setText(msg)
        self.plc_test_label.setStyleSheet(
            "color: #22c55e;" if ok else "color: #ef4444;"
        )

    def _test_sb(self) -> None:
        if not self.url.text().strip() or not self.key.text().strip():
            self.sb_test_label.setText("URL 과 Key 를 모두 입력하세요.")
            self.sb_test_label.setStyleSheet("color: #f59e0b;")
            return
        self._set_testing(self.sb_test_btn, self.sb_test_label)
        worker = _SbTestWorker(self.url.text().strip(), self.key.text().strip())
        worker.signals.done.connect(self._on_sb_test_done)
        self._pool.start(worker)

    def _on_sb_test_done(self, ok: bool, msg: str) -> None:
        self.sb_test_btn.setEnabled(True)
        self.sb_test_label.setText(msg)
        self.sb_test_label.setStyleSheet(
            "color: #22c55e;" if ok else "color: #ef4444;"
        )

    # ── 저장 ────────────────────────────────────────────
    def _save_and_close(self) -> None:
        idx = self.plc_series.currentIndex()
        _, plctype, frame = PLC_TYPE_OPTIONS[idx]
        commtype = "ascii" if self.comm_type.currentIndex() == 1 else "binary"

        updates = {
            "SUPABASE_URL": self.url.text().strip(),
            "SUPABASE_SERVICE_KEY": self.key.text().strip(),
            "MOCK_PLC": "1" if self.mock.isChecked() else "0",
            "PLC_IP": self.plc_ip.text().strip(),
            "PLC_PORT": str(self.plc_port.value()),
            "PLC_TYPE": plctype,
            "PLC_FRAME": frame,
            "PLC_COMM_TYPE": commtype,
            "PLC_NETWORK": str(self.network_no.value()),
            "PLC_PC_NO": str(self.pc_no.value()),
            "DASHBOARD_URL": self.dashboard_url.text().strip(),
        }
        try:
            _write_env_preserving(updates)
        except Exception as e:
            QMessageBox.critical(self, ".env 저장 실패", f"{type(e).__name__}: {e}")
            return
        self.accept()

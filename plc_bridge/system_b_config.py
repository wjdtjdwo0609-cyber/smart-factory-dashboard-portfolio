"""
시스템 B (Blue + Green 동시 생산 라인) PLC I/O 설정

사용자 제공 I/O 표 그대로 매핑.
raw_io JSONB 컬럼에 키=PLC주소, 값=비트(bool)/워드(int)로 그대로 저장됩니다.

UI(SystemBPage)는 이 키를 그대로 읽어서 표시하므로, 여기서 정의가 일치해야 합니다.
"""

# ──────────────────────────────────────────────
#  X 입력 (센서/스위치)
#   주소는 PLC 표기 그대로 (8/16진 혼용 가능: X3A, X4C 등)
# ──────────────────────────────────────────────
X_BITS_B = [
    "X0",   # Start Button
    "X1",   # Stop Button
    "X2",   # Selector State 0 (자동)
    "X3",   # Selector State 1 (수동)
    "X4",   # Reset Button
    # Vision
    "X30", "X31", "X32", "X33",
    # Pusher Front/Back Limits (BB/BL/GB/GL)
    "X34", "X35", "X36", "X37", "X38", "X39", "X3A", "X3B",
    # Part sensors
    "X3C", "X3D", "X3E", "X3F",
    # Positioner Clamp/Limit (R1~R4 / L5~L6)
    "X40", "X41", "X42", "X43", "X44", "X45",
    "X46", "X47", "X48", "X49", "X4A", "X4B",
    # Pick & Place
    "X4C", "X4D", "X4E", "X4F", "X50", "X51",
    # Diffuse + Box
    "X53", "X54", "X56", "X59",
    # 추가 입력 (PLC에 등록되어 있으나 UI 표시는 보류 — raw_io에는 저장됨)
    "X60", "X61", "X62", "X63", "X64", "X65", "X66", "X67", "X68",
    "X70", "X71", "X72", "X73", "X74", "X75",
]

# ──────────────────────────────────────────────
#  Y 출력 (액추에이터)
# ──────────────────────────────────────────────
Y_BITS_B = [
    # Lamps
    "Y0", "Y1",
    # MC
    "Y3", "Y6", "Y9", "Y0C",
    # Robot direction (Blue/Green)
    "Y10", "Y11", "Y12", "Y13",
    # Robot Entry/Exit Conv
    "Y14", "Y15", "Y16", "Y17", "Y18", "Y19", "Y1A", "Y1B",
    # Main Conv
    "Y20", "Y21", "Y22",
    # FactoryIO control
    "Y23", "Y24",
    # Pushers
    "Y30", "Y31", "Y32", "Y33",
    # Assem Conv (Blue/Green Base/Lid)
    "Y34", "Y35", "Y36", "Y37",
    # Positioner Clamp/Raise
    "Y38", "Y39", "Y3A", "Y3B", "Y3C", "Y3D",
    "Y3E", "Y3F", "Y40", "Y41", "Y42", "Y43",
    # P&P 1/2
    "Y44", "Y45", "Y48", "Y49", "Y4A", "Y4D",
    # BigP
    "Y50", "Y53",
    # Emitter
    "Y54", "Y55",
    # Belt / Roller
    "Y57", "Y58", "Y59", "Y5A", "Y5B", "Y5C", "Y5D", "Y5E",
    # Chain Transfer
    "Y5F", "Y60", "Y61", "Y70", "Y71",
    # Roller Stop / Curve
    "Y62", "Y63", "Y64", "Y72", "Y73",
    # Forks / Lift / Conv (Entry/Load/Unload/Exit)
    "Y65", "Y66", "Y67", "Y68", "Y69", "Y6A", "Y6B",
    # Remover
    "Y6C",
    # 추가 출력 (PLC에 등록되어 있으나 UI 표시는 보류)
    "Y74", "Y75", "Y76",
]

# ──────────────────────────────────────────────
#  D 레지스터 (워드)
# ──────────────────────────────────────────────
D_WORDS_B = {
    "D0":  "Main4 Conv",
    "D2":  "Main5 Conv",
    # Part counters
    "D10": "Blue Base",
    "D11": "Blue Lid",
    "D12": "Green Base",
    "D13": "Green Lid",
    # Product counters
    "D20": "Blue 완제품",
    "D21": "Green 완제품",
    "D22": "불량 (Metal)",
    # BigP setpoints (FLOAT — 32bit, 두 워드 사용)
    "D40": "BigP1 X SP",
    "D42": "BigP1 Y SP",
    "D44": "BigP1 Z SP",
    "D46": "BigP2 X SP",
    "D48": "BigP2 Y SP",
    "D50": "BigP2 Z SP",
    # Slot
    "D60": "Target Pos",
    "D70": "Slot Counter",
    # Cumulative
    "D80": "Blue 누적",
    "D81": "Green 누적",
}

# Web UI에서 누른 START/STOP/RESET 버튼은 raw_io에 이 키들로 ON 펄스되어 옴.
# 브릿지가 이를 감지해서 PLC X0/X1/X4로 펄스를 보냅니다.
WEB_PULSE_BITS = ["X0", "X1", "X4"]

# 폴링/펄스
POLL_INTERVAL_B = 0.5     # 0.5초 — 시스템 B는 카운터 변화가 느려도 됨
WEB_CHECK_INTERVAL = 0.2  # 0.2초 — 웹 버튼 펄스 체크 (반응성 중요)
PULSE_DURATION = 0.3      # 0.3초 — PLC X 비트 ON 유지 시간

SUPABASE_TABLE_B = "io_status_b"
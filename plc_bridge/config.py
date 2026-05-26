"""
PLC ↔ Supabase 브릿지 설정
D 레지스터 맵, I/O 주소, 에러코드, 공정 단계 정의

⚠️ 런타임 값 vs 정적 매핑
   ─────────────────────────────────────────────
   아래 값들 중 [폴백 기본값] 으로 표시된 항목은 실제 동작 시
   Supabase 의 bridge_settings 테이블 (id=1) 이 우선이고,
   여기 값은 "DB 로드 실패 / 첫 실행" 시에만 사용됩니다.
   웹 대시보드의 "브릿지 설정" 탭에서 값을 수정하세요.

   X/Y/M/D 주소 매핑 (X_BITS, Y_BITS, M_BITS, FI_TO_PLC, PLC_TO_FI 등)
   과 에러/공정 단계 정의는 여전히 이 파일이 단일 진실원본입니다.
"""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv


def _env_path() -> Path:
    """번들(.app/.exe) 실행 시 .env 는 실행파일 옆(.app 의 경우 .app 과 같은 폴더)에.
    개발 모드에선 이 파일(plc_bridge/) 옆 .env 를 사용."""
    if getattr(sys, "frozen", False):
        exe = Path(sys.executable).resolve()
        for parent in exe.parents:
            if parent.suffix == ".app":
                return parent.parent / ".env"
        return exe.parent / ".env"
    return Path(__file__).resolve().parent / ".env"


# dotenv 는 존재하지 않는 경로면 조용히 무시하므로 항상 호출해도 안전.
load_dotenv(dotenv_path=_env_path())

# ──────────────────────────────────────────────
#  PLC 접속 정보 (MC Protocol)  [폴백 기본값 — DB: bridge_settings]
# ──────────────────────────────────────────────
# 실PLC: 해당 PLC Ethernet 모듈 IP
# GX Simulator3 (가상 이더넷 포트): 127.0.0.1 + Sim3 설정 포트
# .env 의 PLC_IP / PLC_PORT 로 오버라이드 가능 (트레이 앱 설정 창에서 편집).
PLC_IP = os.getenv("PLC_IP", "192.168.1.10")
PLC_PORT = int(os.getenv("PLC_PORT", "1025"))

# ──────────────────────────────────────────────
#  동작 모드
# ──────────────────────────────────────────────
# V2_MODE=1 (기본): 웹이 전면 교체된 v2.0 시나리오 전용. 단일 PLC 에서
#   V2_INPUTS/OUTPUTS/DREGS 주소만 읽고, 생산량/무게/공정을 v2 D 레지스터에서
#   파생함 (레거시 D20~22/D50/D100/X010·Y020·M10 읽기 건너뜀).
#   실 PLC 가 v2 시나리오 래더면 이 모드여야 정상 동작.
# V2_MODE=0: 구버전 단독 래더(레거시 주소)용 호환 경로.
V2_ONLY = os.getenv("V2_MODE", "1") == "1"

# v2.0 시나리오 명령 레지스터 (PLC1, Cnt_Target — V2_PLC1_DREGS 와 일치)
D_TARGET_QTY_V2 = "D100"   # 목표 수량
D_CURRENT_QTY_V2 = "D101"  # 현재 진행 수량 (PLC 관리, 신규 주문 시 0 리셋)

# ──────────────────────────────────────────────
#  PLC 시리즈 / 프레임 / 통신 옵션
# ──────────────────────────────────────────────
# PLC_TYPE    : pymcprotocol 의 plctype 문자열. "Q" / "L" / "QnA" / "iQ-L" / "iQ-R"
# PLC_FRAME   : "3E" (Q/L/iQ-L) 또는 "4E" (iQ-R)
# PLC_COMM_TYPE: "binary" (기본) 또는 "ascii" — PLC 이더넷 모듈 설정과 맞춰야 함
# PLC_NETWORK  : 네트워크 번호 (단일 네트워크면 0)
# PLC_PC_NO    : PLC 번호 — 자기 자신이면 255 (0xFF)
PLC_TYPE = os.getenv("PLC_TYPE", "Q")
PLC_FRAME = os.getenv("PLC_FRAME", "3E")
PLC_COMM_TYPE = os.getenv("PLC_COMM_TYPE", "binary")
PLC_NETWORK = int(os.getenv("PLC_NETWORK", "0"))
PLC_PC_NO = int(os.getenv("PLC_PC_NO", "255"))


def make_plc():
    """현재 설정에 맞는 pymcprotocol 인스턴스를 생성 + setaccessopt 적용."""
    import pymcprotocol
    cls = pymcprotocol.Type4E if PLC_FRAME == "4E" else pymcprotocol.Type3E
    plc = cls(PLC_TYPE)
    try:
        plc.setaccessopt(
            commtype=PLC_COMM_TYPE,
            network=PLC_NETWORK,
            pc=PLC_PC_NO,
        )
    except Exception as e:  # setaccessopt 실패는 치명적이지 않음
        print(f"[PLC] setaccessopt 경고: {e}")
    return plc

# ──────────────────────────────────────────────
#  OPC UA 서버 (Factory I/O ↔ 브릿지)  [폴백 기본값 — DB: bridge_settings]
# ──────────────────────────────────────────────
# Factory I/O Ultimate > Driver: OPC UA Client 로 이 엔드포인트에 접속
OPCUA_ENDPOINT   = "opc.tcp://0.0.0.0:4840/smartfactory/server/"
OPCUA_NAMESPACE  = "http://smartfactory.local/plc"
OPCUA_SERVER_NAME = "SmartFactory OPC UA Server"

# Factory I/O ↔ PLC 동기 주기 (초)  [폴백 기본값]
# Factory I/O 반응성을 위해 빠르게 돌림 (PLC 스캔주기와 비슷하게 20~50ms)
IO_SYNC_INTERVAL = 0.02      # 20ms — Factory I/O ↔ PLC X/Y 비트 동기화

# ──────────────────────────────────────────────
#  Supabase (환경변수에서 읽음 → .env)
# ──────────────────────────────────────────────
# SUPABASE_URL, SUPABASE_SERVICE_KEY → .env 파일 참조

# ──────────────────────────────────────────────
#  폴링 주기 (초)  [폴백 기본값 — DB: bridge_settings]
# ──────────────────────────────────────────────
POLL_INTERVAL = 1.0          # 메인 루프 (Supabase 쓰기 — 너무 빠르면 DB 부하↑)
ORDER_SYNC_INTERVAL = 5.0    # 주문 상태 동기화

# 재연결
RECONNECT_MAX_RETRIES = 10
RECONNECT_BASE_DELAY = 2.0   # 초 (지수 백오프: 2, 4, 8, ... 최대 60초)

# ──────────────────────────────────────────────
#  D 레지스터 할당
# ──────────────────────────────────────────────
# Python → PLC (명령)
D_TARGET_QTY    = "D0"     # 목표 수량 (0 = 무한 생산)
D_RECIPE        = "D1"     # 레시피 번호 (1=8P소켓, 2=12P소켓)
D_MODE          = "D2"     # 운전모드 (0=자동, 1=수동)

# PLC → Python (생산 현황)
D_CURRENT_QTY   = "D20"    # 현재 양품 수량
D_DEFECT_QTY    = "D21"    # 현재 불량 수량
D_TOTAL_ACCUM   = "D22"    # 누적 생산

# PLC → Python (센서)
D_WEIGHT        = "D50"    # 로드셀 측정값 (raw 정수, 단위: g)
WEIGHT_SCALE    = 1        # 무게 스케일 (1=g 그대로, 10=0.1g단위→g변환)

# PLC → Python (상태)
D_ERROR_CODE    = "D100"   # 에러코드

# ※ D110: 공정 단계 레지스터
#   PLC 프로그램에 D110 할당이 없으면 USE_D110_PROCESS = False 로 설정
#   → 에러코드 기반으로 공정 단계를 추정합니다
D_PROCESS_STEP  = "D110"
USE_D110_PROCESS = False    # [폴백 기본값] 실제 사용 값은 bridge_settings.use_d110_process

# ──────────────────────────────────────────────
#  X 입력 (센서/스위치)
# ──────────────────────────────────────────────
X_BITS = {
    "X010": "x010_emergency",       # 비상정지 (NC)
    "X020": "x020_supply_sensor",   # 공급 센서
    "X021": "x021_vision_sensor",   # 비전 센서
}

# ──────────────────────────────────────────────
#  Y 출력 (액추에이터)
# ──────────────────────────────────────────────
Y_BITS = {
    "Y020": "y020_supply_cylinder",
    "Y025": "y025_buzzer",
    "Y030": "y030_conv1",
    "Y031": "y031_conv2",
    "Y032": "y032_conv3",
    "Y033": "y033_conv4",
    "Y034": "y034_conv5",
    "Y035": "y035_conv6",
    "Y040": "y040_robot1",
    "Y041": "y041_robot2",
    "Y042": "y042_robot3",
    "Y050": "y050_elevator",
}

# ──────────────────────────────────────────────
#  M 릴레이 (내부 플래그)
# ──────────────────────────────────────────────
M_BITS = {
    "M10":  "m10_system_start",
    "M101": "m101_good",           # 양품 신호 (펄스)
    "M102": "m102_defect",         # 불량 신호 (펄스)
    "M500": "m500_hmi_alarm",
}

# ──────────────────────────────────────────────
#  에러코드 정의
# ──────────────────────────────────────────────
ERROR_CODES = {
    0:  "정상",
    1:  "공급실린더 전진 타임아웃",
    2:  "공급실린더 후진 타임아웃",
    3:  "로봇1 타임아웃",
    4:  "로봇2 타임아웃",
    5:  "스토퍼 상승 타임아웃",
    6:  "로봇3 타임아웃",
    10: "비전검사 결과 미수신",
}

# ──────────────────────────────────────────────
#  공정 단계 (D110 값 → 공정명)
# ──────────────────────────────────────────────
PROCESS_STEPS = {
    0: "대기",
    1: "소켓 공급 (실린더)",
    2: "비전 검사 + Robot1 배치",
    3: "컨베이어 이송",
    4: "Robot2 불량 제거",
    5: "Robot3 적재 + 무게 검사",
    6: "출하 완료",
}

# ──────────────────────────────────────────────
#  레시피 → 제품 타입 매핑
# ──────────────────────────────────────────────
RECIPE_MAP = {
    1: "8P 소켓",
    2: "12P 소켓",
}

# ══════════════════════════════════════════════════════════════════
#  v2.0 시나리오 — PLC1~6 분산 라인 (IO_LIST_v2 기반)
# ══════════════════════════════════════════════════════════════════
# 6대 PLC (192.168.3.11~16) 의 핵심 X/Y/M/D 주소를 io_status 컬럼에 매핑.
# 브릿지는 각 PLC 별로 connect 하여 아래 주소들을 폴링하고,
# 단일 io_status (id=1) 행에 모두 합쳐서 씁니다 (단일 라인 모델).
#
# 주의: per-PLC 어드레스(예: X213) 를 사용합니다.
#       시나리오 문서의 X016/X017 같은 "논리 이름"이 아니라 실제 PLC 주소.
#
# 사용 예 (bridge.py):
#   for plc_id, plc in plcs.items():
#       for addr, col in V2_INPUTS[plc_id].items():
#           bits[col] = plc.batchread_bitunits(addr, 1)[0]

# PLC1: 자재 공급 (192.168.3.11, CONV1)
V2_PLC1_INPUTS = {
    "X0":   "x0_start_button",        # 시작 PB
    "X1":   "x1_stop_button",         # 정지 PB
    "X2":   "x010_emergency",         # 비상정지 (시나리오 X2)
    "X110": "x007_cyl_fwd_done",      # 공급실린더 전진완료
    "X111": "x008_cyl_rev_done",      # 공급실린더 후진완료
    "M0":   "m0_system_run",          # 시스템 가동 마스터
}
V2_PLC1_OUTPUTS = {
    "Y150": "y020_supply_cylinder",   # 실린더 전진
    "Y151": "y_cyl_rev",              # 실린더 후진
    "Y120": "y030_conv1",             # CONV1
    "Y20":  "y035_conv6",             # 공급 컨베이어 (Conv6)
    "Y15":  "y_master_conv_fwd",      # 컨베이어 정회전 마스터
}
V2_PLC1_DREGS = {
    "D100": "d100_target_qty",        # Cnt_Target
    "D101": "d101_current_qty",       # Cnt_Current
    "D116": "d116_unit_price",        # Unit_Price
}

# PLC2: Robot1 + Vision1 (192.168.3.12, CONV2)
V2_PLC2_INPUTS = {
    "X210": "x013_robot1_done",       # R1 완료 (M10)
    "X213": "m20_v1_ok",              # V1 정상 (M20)
    "X214": "m21_v1_ng",              # V1 불량 (M21)
}
V2_PLC2_OUTPUTS = {
    "Y220": "y031_conv2",             # CONV2
    "Y250": "y040_robot1",            # R1 기동
}
V2_PLC2_DREGS = {
    "D110": "d110_product_id",
    "D112": "d112_product_type",
    "D114": "d114_socket_count",
}

# PLC3: Vision2 정밀검사 (192.168.3.13, CONV3)
V2_PLC3_INPUTS = {
    "X311": "x016_v2_ok",             # V2 정상
    "X312": "x017_v2_ng",             # V2 불량
    "X313": "x012_process_entry",     # 공정 진입 감지
    "M100": "m100_route_ok",          # 정상 루트 플래그
    "M200": "m200_route_ng",          # 불량 루트 플래그
}
V2_PLC3_OUTPUTS = {
    "Y320": "y032_conv3",             # CONV3
}
V2_PLC3_DREGS = {
    "D300": "d300_defect_type",       # V2 불량 유형 (1~3)
    "D400": "d400_bad_idx",           # 불량 좌표
}

# PLC4: Robot2 불량제거 / 보충 (192.168.3.14, CONV4)
V2_PLC4_INPUTS = {
    "X404": "x006_conv4_arrival",     # CONV4 도착
    "X410": "x014_robot2_done",       # R2 완료 (M11)
    "M300": "m300_scada_ok",
    "M301": "m301_scada_ng",
    "M444": "m410_supplement",        # Flag_Supplement
}
V2_PLC4_OUTPUTS = {
    "Y420": "y033_conv4",             # CONV4
    "Y450": "y041_robot2",            # R2 기동 (Mode 0/1 통합 표시)
}
V2_PLC4_DREGS = {
    "M400": "m400_step_ng",           # Step_NG (0/1/2)
    "D103": "d103_ng_total",
}

# PLC5: Robot3 + 로드셀 (192.168.3.15, CONV5)
V2_PLC5_INPUTS = {
    "X503": "x004_conv1_arrival",     # 시나리오 입력 6 (정상경로 도착)
    "X506": "x010_stopper_up_done",   # 스토퍼 상승완료
    "X507": "x011_stopper_down_done", # 스토퍼 하강완료
    "X510": "x015_robot3_done",       # R3 완료 (M12)
    "X520": "x018_loadcell_done",     # 로드셀 측정완료
}
V2_PLC5_OUTPUTS = {
    "Y520": "y034_conv5",
    "Y530": "y_stopper_up",
    "Y531": "y_stopper_down",
    "Y550": "y042_robot3",
}
V2_PLC5_DREGS = {
    "D502": "d502_weight_g",
    "D504": "d504_weight_expected",
    "D506": "d506_weight_tolerance",
}

# PLC6: 엘리베이터 + 사이클 종료 (192.168.3.16, CONV6)
V2_PLC6_INPUTS = {
    "X621": "x009_submotor_pos",      # 서브모터 위치
}
V2_PLC6_OUTPUTS = {
    "Y650": "y_submotor",             # 서브모터 구동
}
V2_PLC6_DREGS = {
    "D102": "d102_ok_total",          # Cnt_OK
    "D104": "d104_cycle_ms",
    "D118": "d118_total_price",       # 누적 매출
    "D610": "d610_elev_pos",
}

# v2.0 PLC IP 매핑
V2_PLC_IPS = {
    1: "192.168.3.11",
    2: "192.168.3.12",
    3: "192.168.3.13",
    4: "192.168.3.14",
    5: "192.168.3.15",
    6: "192.168.3.16",
}

# 통합 매핑 — bridge.py 가 한 번에 순회할 수 있도록
V2_INPUTS = {
    1: V2_PLC1_INPUTS, 2: V2_PLC2_INPUTS, 3: V2_PLC3_INPUTS,
    4: V2_PLC4_INPUTS, 5: V2_PLC5_INPUTS, 6: V2_PLC6_INPUTS,
}
V2_OUTPUTS = {
    1: V2_PLC1_OUTPUTS, 2: V2_PLC2_OUTPUTS, 3: V2_PLC3_OUTPUTS,
    4: V2_PLC4_OUTPUTS, 5: V2_PLC5_OUTPUTS, 6: V2_PLC6_OUTPUTS,
}
V2_DREGS = {
    1: V2_PLC1_DREGS, 2: V2_PLC2_DREGS, 3: V2_PLC3_DREGS,
    4: V2_PLC4_DREGS, 5: V2_PLC5_DREGS, 6: V2_PLC6_DREGS,
}

# Vision2 불량 유형 코드 (D300) → defect_analytics 컬럼 매핑
V2_DEFECT_TYPE_MAP = {
    1: "defect_pin_bend",
    2: "defect_crack",
    3: "defect_foreign",
    4: "defect_dim",
}

# ──────────────────────────────────────────────
#  Factory I/O ↔ PLC 태그 매핑
# ──────────────────────────────────────────────
# Factory I/O 씬의 센서/액추에이터 이름과 PLC 메모리를 1:1 매핑.
#
# 방향:
#   FI_TO_PLC  : Factory I/O 센서 → (OPC UA 쓰기 from FI) → PLC X 비트
#   PLC_TO_FI  : PLC Y 비트 → (OPC UA 읽기 by FI) → Factory I/O 액추에이터
#
# Factory I/O 씬에서 노드 이름은 씬 구성에 따라 다름. 여기 키는 "노출 이름"이고,
# 실제 씬에서는 Driver Configuration 창에서 이 OPC UA 태그와 바인딩해야 함.

# Factory I/O → PLC (센서 → X 입력)
FI_TO_PLC = {
    "Sensor/EmergencyStop":    "X010",   # 비상정지 버튼
    "Sensor/SupplyDetect":     "X020",   # 소켓 공급 감지
    "Sensor/VisionDetect":     "X021",   # 비전 검사 결과 (양품이면 ON)
    # TODO: 씬 설계 확정 후 필요한 센서 추가
    # "Sensor/ConvEnd":        "X022",   # 컨베이어 끝단 감지
    # "Sensor/Robot2Pick":     "X023",   # Robot2 픽업 완료
    # "Sensor/Robot3Pallet":   "X024",   # Robot3 적재 완료
    # "Sensor/LoadCell":       "D50",    # 무게 측정값 (D 레지스터 직접)
}

# PLC → Factory I/O (Y 출력 → 액추에이터)
PLC_TO_FI = {
    "Y020": "Actuator/SupplyCylinder",
    "Y025": "Actuator/Buzzer",
    "Y030": "Actuator/Conv1",
    "Y031": "Actuator/Conv2",
    "Y032": "Actuator/Conv3",
    "Y033": "Actuator/Conv4",
    "Y034": "Actuator/Conv5",
    "Y035": "Actuator/Conv6",
    "Y040": "Actuator/Robot1",
    "Y041": "Actuator/Robot2",
    "Y042": "Actuator/Robot3",
    "Y050": "Actuator/Elevator",
}

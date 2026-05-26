# Smart Factory Dashboard + Digital Twin Robot Simulator

React, Supabase, PLC/OPC UA bridge, load-cell bridge, and a DockerRos 3D robot simulator integration for a smart-factory digital twin demo.

이 저장소는 `smart-factory-dashboard` 웹 대시보드를 중심으로, DockerRos 웹 로봇 시뮬레이터를 `/twin` 화면에 결합한 스마트팩토리 디지털 트윈 프로젝트입니다.

## 핵심 요약

- `React + Vite + TypeScript` 대시보드
- Supabase 기반 주문, 공정 상태, PLC I/O, 생산 로그, 품질 분석
- `@react-three/fiber`, `three`, `urdf-loader` 기반 Indy7 3D 로봇 카드
- DockerRos 웹 시뮬레이터 iframe 통합: `http://localhost:8090/?embed=1`
- Python PLC bridge: Mitsubishi/GX Simulator MC Protocol -> Supabase
- Python OPC UA bridge: PLC <-> OPC UA <-> DockerRos WebSocket adapter
- Python load-cell bridge: Intel5 IPC JSON -> Supabase `loadcell_*`
- `/twin` 풀스크린 디지털 트윈 화면: 3D 시뮬레이터 + 로드셀 판정 + 알람 + 품질 지표

## 문서

- [구현 정리](docs/디지털트윈_로봇시뮬레이터_구현정리.md)
- [실행 컴퓨터 스펙](스펙.md)
- [로드셀 브릿지](plc_bridge/LOADCELL.md)
- [DDD 모듈 아키텍처](ARCHITECTURE.md)

## 전체 구조

```mermaid
flowchart LR
  User["사용자 / 주문"] --> Web["React Dashboard<br/>localhost:8080"]
  Web --> SB["Supabase<br/>orders / factory_status / io_status / logs / loadcell_*"]
  SB --> Web

  Web --> Twin["/twin"]
  Twin --> IFrame["DockerRos iframe<br/>localhost:8090/?embed=1"]

  PLC["PLC / GX Simulator"] <-->|MC Protocol| Bridge["plc_bridge/opcua_bridge.py"]
  Bridge --> SB
  Bridge <-->|OPC UA 4840| Adapter["DockerRos opcua_ws_adapter.py"]
  Adapter <-->|WebSocket 9091| IFrame

  LoadCell["Arduino + HX711 + Intel5 GUI"] --> IPC["IPC JSON"]
  IPC --> LCBridge["plc_bridge/loadcell_bridge.py"]
  LCBridge --> SB
```

## 저장소 구성

```text
src/
  contexts/                    # DDD bounded contexts
    production-order/           # 주문 / 자동 시작·완료
    factory-operations/         # io_status / 대시보드 / 디지털 트윈
    loadcell-quality/           # 로드셀 라이브·이력·health
    quality-analytics/          # 불량률 / SPC / 파레토
    production-report/          # 기간 리포트 / CSV
    plc-control/                # PLC 버튼 / X 입력 / 주소록
    bridge-configuration/       # 브릿지 설정 / 제품 라벨
    notification-delivery/      # Web Push
    factory-test-lab/           # 테스트 시뮬레이션 명령
  pages/
    Index.tsx                  # 일반 MES 탭 화면
    TwinPresentation.tsx        # DockerRos iframe + 로드셀 디지털 트윈
    FactoryLayoutPage.tsx       # PLC I/O + Indy7 3D 로봇 카드
  components/factory-3d/
    Indy7Viewer.tsx             # URDF 기반 Indy7 React 3D viewer
  hooks/
    use-loadcell.ts             # loadcell_* Supabase hook

public/robots/indy7/
  indy7.urdf
  meshes/                       # Indy7 STL visual/collision assets

simulator/
  factory_sim.py                # Supabase만으로 대시보드를 움직이는 가짜 공장 루프
  factory_api.py                # Python 시나리오 DSL
  scenarios/my_scenario.py      # 예제 시나리오

plc_bridge/
  bridge.py                     # PLC -> Supabase 단독 브릿지
  opcua_bridge.py               # PLC + OPC UA + Supabase 통합 브릿지
  loadcell_bridge.py            # Intel5 load-cell IPC -> Supabase
  config.py                     # PLC 주소 / OPC UA 태그 매핑 기준

supabase/migrations/
  ...                           # orders, factory_status, io_status, loadcell_* 등
```

## 빠른 실행

### 1. 대시보드

```bash
npm install
npm run dev
```

기본 주소:

```text
http://localhost:8080
```

필요한 프론트 환경변수:

```text
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
VITE_SUPABASE_PROJECT_ID=...
```

### 2. Supabase / Python bridge 환경

`plc_bridge/.env.example`를 복사해서 `plc_bridge/.env`를 만듭니다.

```bash
cd plc_bridge
cp .env.example .env
pip install -r requirements.txt
```

필수 값:

```text
SUPABASE_URL=...
SUPABASE_SERVICE_KEY=...
MOCK_PLC=1              # 실제 PLC 없이 테스트할 때
```

### 3. 대시보드용 가짜 공장 시나리오

PLC 없이 대시보드와 3D 로봇 카드를 먼저 확인할 때 사용합니다.

```bash
python simulator/scenarios/my_scenario.py
```

macOS에서는 다음 실행 파일을 사용할 수 있습니다.

```text
시나리오 실행.command
테스트 올인원.command
```

### 4. DockerRos 웹 시뮬레이터

DockerRos는 이 저장소에 통째로 vendoring하지 않고, 별도 로컬 프로젝트로 실행합니다.

```bash
cd /Users/tjdwo0609/Documents/DockerRos
python3 web/serve.py
```

일반 화면:

```text
http://localhost:8090
```

디지털 트윈 iframe 화면:

```text
http://localhost:8090/?embed=1
```

대시보드의 `/twin` 화면은 기본적으로 이 URL을 iframe으로 엽니다.

```text
http://localhost:8080/twin
```

### 5. PLC / OPC UA 통합

PLC 상태를 Supabase와 DockerRos 양쪽으로 전달할 때 사용합니다.

```bash
cd plc_bridge
python opcua_bridge.py
```

DockerRos 쪽 WebSocket adapter:

```bash
cd /Users/tjdwo0609/Documents/DockerRos
python3 web/opcua_ws_adapter.py
```

흐름:

```text
PLC/GX Simulator
  <-> plc_bridge/opcua_bridge.py
  <-> OPC UA 4840
  <-> DockerRos/web/opcua_ws_adapter.py
  <-> WebSocket 9091
  <-> DockerRos browser simulator
```

### 6. 로드셀 디지털 트윈

```bash
cd plc_bridge
python loadcell_bridge.py
```

또는 macOS:

```text
plc_bridge/run_loadcell_bridge.command
```

데이터 흐름:

```text
Arduino + HX711
  -> Intel5 GUI
  -> ipc/loadcell_sample.json / status / quality
  -> loadcell_bridge.py
  -> Supabase loadcell_* tables
  -> /twin
```

## 주요 포트

| 주소 | 역할 |
|---|---|
| `http://localhost:8080` | Vite 대시보드 |
| `http://localhost:8080/twin` | 풀스크린 디지털 트윈 |
| `http://localhost:8090` | DockerRos 웹 시뮬레이터 |
| `http://localhost:8090/?embed=1` | DockerRos iframe 전용 모드 |
| `opc.tcp://127.0.0.1:4840/smartfactory/server/` | OPC UA 서버 |
| `ws://127.0.0.1:9091` | DockerRos OPC UA WebSocket adapter |
| `ws://localhost:9090` | ROS2 rosbridge, 선택 |
| `http://127.0.0.1:8765/api/snapshot` | Intel5 load-cell range 조회 |

## 성능 주의

3D 로봇은 URDF/STL mesh와 WebGL을 사용합니다. 사양이 낮거나 브라우저가 소프트웨어 렌더링으로 떨어지면 로봇 관절 보간이 밀리면서 팔이 길게 늘어진 것처럼 보일 수 있습니다. 실행 전 [스펙.md](스펙.md)를 확인하세요.

## Git에 포함하지 않는 것

- `.env`, `plc_bridge/.env`: 비밀키 포함
- `node_modules`, `dist`, `__pycache__`, `*.pyc`
- `*.app`: macOS 앱 번들 산출물
- DockerRos 전체 소스: 별도 로컬 런타임으로 실행

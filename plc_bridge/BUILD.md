# 정공 MES 브릿지 — 실행파일 빌드 가이드

트레이/메뉴바 GUI 와 브릿지 엔진을 **단일 실행파일** 로 번들. 사용자는 Python 을
직접 설치하지 않아도 됨.

- macOS: `정공MES브릿지.app`
- Windows: `정공MES브릿지\정공MES브릿지.exe`

## 요구사항

- **Python 3.10 이상** (3.14 에서 테스트됨)
- 인터넷 연결 (최초 빌드 시 의존성 다운로드)

## 빌드 방법

### macOS

```bash
cd plc_bridge
./build_mac.command
```

또는 Finder 에서 `plc_bridge/build_mac.command` 를 더블클릭.

결과: `plc_bridge/dist/정공MES브릿지.app`

스크립트가 자동으로:
1. `venv/` 가 없으면 생성 + `requirements.txt` 설치
2. PyInstaller 로 `.app` 번들 생성
3. Applications 폴더로 설치할지 질문

### Windows

```cmd
cd plc_bridge
build_windows.bat
```

또는 탐색기에서 `build_windows.bat` 더블클릭.

결과: `plc_bridge\dist\정공MES브릿지\정공MES브릿지.exe`

## 배포 (실행파일만 사용자에게 전달)

1. `.app` (macOS) 또는 `정공MES브릿지\` 폴더 전체 (Windows) 를 복사
2. **`.env` 파일을 실행파일 옆에 배치** — 설정 정보가 담김
   - macOS: `.app` 와 같은 폴더 (보통 `Applications/`)
   - Windows: `정공MES브릿지.exe` 와 같은 폴더
3. 더블클릭 실행 → 메뉴바(macOS) / 시스템 트레이(Windows) 에 아이콘 노출

`.env` 가 없으면 앱이 기동 시 설정 다이얼로그를 자동으로 띄움.

## 최초 실행 시 OS 보안 경고

**macOS**: 배포된 `.app` 을 처음 실행할 때 "확인되지 않은 개발자" 경고가 뜰 수 있음
→ Finder 에서 **우클릭 → 열기** → "열기" 확인. 한 번만 하면 이후 자유롭게 실행.

**Windows**: Defender SmartScreen 의 "PC 보호" 경고 →
**추가 정보 → 실행** 으로 통과.

정식 배포가 필요하면 Apple Developer ID / Windows 코드 서명 인증서로 서명 필요.

## GX Works2 / Mitsubishi PLC 연결 설정

트레이 메뉴 → **설정 편집** → **PLC 연결** 탭:

| 시리즈 | PLC_TYPE | PLC_FRAME | 비고 |
|---|---|---|---|
| Q, L, QnA, iQ-L (GX Works2 주요 타겟) | `Q` / `L` / `QnA` / `iQ-L` | `3E` | 일반 |
| iQ-R (GX Works3) | `iQ-R` | `4E` | 확장 프레임 |

- **실 PLC**: 이더넷 모듈의 파라미터 설정에서 지정한 IP / 포트 입력. **Binary** 통신이 기본.
- **GX Simulator 2** (GX Works2 에 포함된 시뮬레이터): MELSOFT 전용 통신이라 외부 MC Protocol 접속이 제한적. 가능하면 **실 PLC** 또는 **GX Simulator 3** 사용 권장.
- **GX Simulator 3** (GX Works3): `127.0.0.1` + 시뮬레이터 설정 포트.

설정 화면의 **🔌 PLC 연결 테스트** 버튼으로 실제 접속 확인 가능 (D0 1워드 읽기).

## 브릿지가 읽는 PLC 주소 맵

`config.py` 의 상단부에 D 레지스터/X/Y/M 주소 정의. 래더 프로그램에서 동일 주소를 쓰도록 맞추세요.

| 영역 | 주소 | 용도 |
|---|---|---|
| D0~D2 | 주문 정보 (웹 → PLC) | target_qty / recipe / mode |
| D20~D22 | 생산 카운터 | good / defect / total |
| D50 | 로드셀 무게 | raw int (g 단위) |
| D100 | 에러코드 | 0=정상, 1~10 정의됨 |
| X010/X020/X021 | 입력 센서 | 비상정지, 공급, 비전 |
| Y020~Y050 | 출력 | 실린더/컨베이어/로봇/엘리베이터 |
| M10/M101/M102/M500 | 내부 플래그 | 시스템 시작/양품/불량/알람 |

## 트러블슈팅

**빌드 중 `codesign command failed` 경고 (macOS)**: ad-hoc 서명 실패 경고. 무시해도 앱 실행 가능. 정식 배포 시만 문제.

**앱 기동 시 `NoModuleFoundError`**: PyInstaller 가 일부 런타임 의존성을 놓친 경우.
`tray_app.spec` 의 `hidden` 리스트에 누락된 모듈을 추가 후 재빌드.

**OPC UA 포트 4840 이미 사용 중**: 이전 실행 잔존 프로세스.
`lsof -i :4840` (macOS) 또는 `netstat -ano | findstr :4840` (Windows) 로 확인 후 종료.

**PLC 연결 실패 `Connection refused`**:
- PLC 이더넷 모듈의 IP/포트 확인 (GX Works2 의 PLC 파라미터 → 이더넷 포트 설정)
- 방화벽에서 해당 포트 허용
- **Binary / ASCII 일치** — PLC 측 MC 프로토콜 설정과 앱의 "통신 방식" 값이 맞아야 함

## 개발 모드 (빌드 없이 실행)

```bash
cd plc_bridge
./venv/bin/python tray_app.py     # macOS/Linux
venv\Scripts\python tray_app.py   # Windows
```

또는 기존 터미널 런처:
- macOS: `./run_bridge.command`
- Windows: `run_bridge.bat`

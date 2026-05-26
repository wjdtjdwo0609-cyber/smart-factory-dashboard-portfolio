# MX OPC ↔ Smart Factory Dashboard 트러블슈팅 기록

작성일: 2026-04-29
환경: GX Works2 + GX Simulator2 + MX OPC Server 6.10 + Python (venv) + Supabase + Lovable 대시보드

---

## 환경 구성

```
GX Works2 래더
   ↓ (시뮬레이션 시작)
GX Simulator2 (Sim2 슬롯 A)
   ↓ (MX Component 통신)
MX OPC Server 6.10  ─┬─ MXOPC and MXOPC (Windows 서비스)
                      └─ MXChange
   ↓ (OPC DA Classic, ProgID: Mitsubishi.MXOPC.6)
Python venv: E:\OPC UA\smart-factory-dashboard\plc_bridge\venv
   - win32com.client.Dispatch("OPC.SiemensDAAuto")  ← Siemens DA Wrapper 우회
   - supabase-py
   ↓
Supabase (factory_status, io_status 테이블)
   ↓
build-my-factory.lovable.app
```

**태그 매핑** (MX Configurator 의 Dev01):

| OPC ItemID | I/O Address | Data Type | Supabase 컬럼 |
|---|---|---|---|
| `Dev01.OPC_D20` | D20 | WORD | `factory_status.good_qty`, `io_status.c1_good_count` |
| `Dev01.OPC_D21` | D21 | WORD | `factory_status.defect_qty`, `io_status.c2_defect_count` |
| `Dev01.OPC_D22` | D22 | WORD | (대시보드 표시용 라벨) |

PLC 래더에서 D21 = D20 × 2, D22 = D20 × 3 으로 곱셈 복사 (의도된 동작).

---

## 문제 #1: 모든 D 워드 태그가 같은 값으로 도배됨

### 증상

- Python 브릿지에서 `Dev01.OPC_D20`, `Dev01.OPC_D21`, `Dev01.OPC_D22` 가 항상 같은 값
- 그 값은 시간 따라 단조 증가하는 카운터 (예: 75 → 76 → 77 → ...)
- MX OPC 의 자체 진단 도구 (OPCQuickClient) 에서 확인하니 **D0, D1, D2, D3-D22 까지 모든 D 워드 태그가 같은 값**으로 도배됨
- GX Works2 의 디바이스 메모리 모니터에서는 D20=360, D21=720, D22=1080 등 정상값으로 갱신 중

### 헛다리 짚었던 가설들

| 가설 | 검증 방법 | 결과 |
|---|---|---|
| PLC 의 I/O Address 매핑이 잘못 박혔다 | Configurator 에서 OPC_D21, OPC_D22 속성 확인 | Address 정확히 D21/D22, 매핑 OK |
| OPC batch read 버그 (한 그룹에 여러 태그 묶으면 같은 값) | `mxopc_groupsplit.py` 로 태그마다 별도 그룹 생성 후 읽기 | 그룹 분리해도 셋 다 같은 값 → 배치 버그 아님 |
| MX OPC 서비스의 폴링 캐시 손상 | `Restart-Service "MXOPC and MXOPC" -Force` | 재시작 후에도 여전히 같은 값, 카운터만 0부터 재시작 |
| Configurator 의 태그 정의가 깨졌거나 이름 캐시 문제 | 태그 삭제 후 새 이름으로 재생성 검토 | 보류 — 다음 단서 등장 |
| ItemID 직접 디바이스 어드레싱 (`Dev01.D21`) 으로 우회 | `mxopc_directaddr.py` 로 시도 | MX OPC 가 raw 디바이스 어드레싱 미지원, AddItem FAIL (HRESULT -2147352567). 반드시 Configurator 태그 경유해야 함 |

### 결정적 단서

**OPCQuickClient 에서도 모든 D 워드가 동일 값** → Python/COM 클라이언트 레이어 문제가 아님. MX OPC 서버 ↔ PLC 통신 레벨에서 이미 잘못된 값 반환.

### 진짜 원인

**MX Configurator → Dev01 → Communication Setup → "Simulator" 옵션이 켜져 있었음.**

이 옵션이 켜지면 실제 PLC (또는 GX Sim2) 가 아니라 **MX OPC 내장 더미 시뮬레이터**에서 값을 가져옴. 더미 시뮬레이터는 단일 카운터를 모든 D 어드레스에 똑같이 반환하는 구조라서:
- 모든 D 워드가 같은 값
- 시간 따라 1씩 증가 (= 더미 카운터의 동작)
- 서비스 재시작 시 카운터 0부터 재시작
- GX Works2 메모리 모니터에는 영향 없음 (실제 PLC 는 정상)

### 해결

MX Configurator → Dev01 통신 설정에서 **Simulator 옵션 OFF** → 즉시 정상 동작.

### 주의: 이름 헷갈리는 두 "Simulator"

- **GX Simulator2 (GX Sim2)** — 별도 프로그램, PLC 시뮬레이터. **정상 사용**, 켜져 있어야 함.
- **MX OPC 의 Simulator 옵션** — Dev01 통신설정 안의 토글, MX OPC 내장 더미. **켜면 안 됨**.

---

## 문제 #2: Supabase 값이 떴다가 None 됐다가 깜빡임

### 증상

브릿지가 정상 동작하는 듯하지만 대시보드에서 D20/D21/D22 값이 떴다 사라졌다 반복.

### 원인

**`mxopc_bridge.py` 가 동시에 2개 실행 중**:
- PID 11324: 시스템 Python 3.12 32bit (`python -u mxopc_bridge.py`)
- PID 22016: venv Python (`venv\Scripts\python.exe -u mxopc_bridge.py`)

두 클라이언트가 같은 OPC ItemID 를 1초 간격으로 동시에 sync DEVICE 모드 (`Read(1)`) 로 폴링 → MX OPC 가 일부 요청을 timeout → quality != 192 (Bad) 반환 → 브릿지 코드가 None 처리 → Supabase 에 결측치 푸시 → 대시보드 깜빡임.

### 해결

중복 프로세스 정리, venv 인스턴스 하나만 유지:

```powershell
# 현재 돌고 있는 mxopc_bridge.py 인스턴스 확인
Get-Process python | ForEach-Object {
    $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    if ($cmd -match 'mxopc_bridge') { "PID $($_.Id) — $cmd" }
}

# 시스템 Python 인스턴스 종료 (PID 는 위 결과 따라)
Stop-Process -Id <PID> -Force
```

---

## 진단 도구 (이번 세션에서 작성된 스크립트)

전부 `E:\OPC UA\smart-factory-dashboard\plc_bridge\` 안.

| 파일 | 용도 |
|---|---|
| `mxopc_bridge.py` | **메인 브릿지** — D20/D21/D22 → Supabase 1초 주기 푸시 |
| `mxopc_probe.py` | OPC 서버 연결/태그 존재 여부 기본 점검 |
| `mxopc_diag.py` | OPC 서버 + 그룹 + 태그 진단 |
| `mxopc_writetest.py` | OPC 쓰기 테스트 |
| `mxopc_groupsplit.py` | **batch read 버그 의심 시** — 태그를 같은 그룹/별도 그룹/시간차 read 세 가지로 비교 |
| `mxopc_directaddr.py` | **태그 매핑 의심 시** — 디바이스 직접 어드레싱 vs 태그 경유 비교 (MX OPC 6.10 은 직접 어드레싱 미지원 확인용) |

### 실행 (venv python 직접 호출):

```powershell
cd "E:\OPC UA\smart-factory-dashboard\plc_bridge"
.\venv\Scripts\python.exe mxopc_bridge.py
# 또는
.\venv\Scripts\python.exe mxopc_groupsplit.py
```

---

## 다음에 같은 증상 만나면 — 빠른 진단 체크리스트

### 증상 A: 여러 D 워드 태그가 모두 같은 값

1. **MX Configurator → Dev01 통신설정 → Simulator 옵션 OFF 인지 먼저 확인** ← 1순위
2. OPCQuickClient (Configurator 내장) 에서 D0~D22 까지 다양한 태그 동시 모니터
   - 모두 같은 값 → 디바이스/통신 레벨 문제 (Simulator 옵션, MX Transfer Setup CPU 모델 미스매치, GX Sim2 미실행)
   - 일부만 같은 값 → PLC 래더가 D20→D21/D22 복사 (`MOV` 명령) 가능성. GX Works2 메인프로그램 검사
3. 진단용 정적 래더로 검증:
   ```
   SM400 ─┬─ [MOV K100 D20]
          ├─ [MOV K200 D21]
          └─ [MOV K300 D22]
   ```
   → OPC 가 100/200/300 다르게 읽으면 OPC 정상

### 증상 B: 값 깜빡임 (떴다 None 됐다 반복)

1. `Get-Process python` 으로 중복 인스턴스 확인
2. 같은 ItemID 를 다른 OPC 클라이언트가 동시에 폴링 중인지 확인 (`mxopc_bridge.py` + 다른 진단 스크립트 동시 실행 등)
3. 정리 후 단일 인스턴스로 재시작
4. 그래도 깜빡이면 `mxopc_bridge.py` 의 `Read(1)` (sync DEVICE) → `Read(2)` (sync CACHE) 로 바꿔서 부하 감소 시도

### 증상 C: AddItem 은 되는데 Read 가 quality=Bad (q=28 등)

1. **CPU 모델 미스매치** — MX Configurator → MX Transfer Setup Wizard 다시 끝까지 진행. "Connected to PLC. Type of connected CPU is 'XXXU'" 메시지의 CPU 모델이 GX Works2 프로젝트와 정확히 일치해야 함
2. GX Sim2 가 RUN 모드인지 확인
3. DEMO 모드 2시간 만료 가능성 — 서비스 재시작

---

## 검증된 명령 모음

### 브릿지 단일 실행 + 백그라운드 + 출력 확인

```powershell
cd "E:\OPC UA\smart-factory-dashboard\plc_bridge"
.\venv\Scripts\python.exe -u mxopc_bridge.py
```

### MX OPC 서비스 재시작 (관리자 PowerShell)

```powershell
Restart-Service "MXOPC and MXOPC" -Force
Get-Service "MXOPC and MXOPC"
```

### 환경 변수 (한글 출력 깨짐 방지)

```powershell
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"
```

---

## 정상 동작 시 출력 예시

```
[bridge] OPC connect → Mitsubishi.MXOPC.6@localhost
  ServerState=1
  AddItem OK: Dev01.OPC_D20
  AddItem OK: Dev01.OPC_D21
  AddItem OK: Dev01.OPC_D22
[bridge] supabase target → https://...supabase.co
[bridge] 1.0s 주기로 D20/D21/D22 읽어서 push 시작
[tick    1]  D20=83  D21=166  D22=249  →  Supabase OK
[tick    2]  D20=84  D21=168  D22=252  →  Supabase OK
[tick    3]  D20=86  D21=172  D22=258  →  Supabase OK
```

D20:D21:D22 가 1:2:3 비율이면 PLC 래더의 곱셈 복사가 정상 동작 중인 것.

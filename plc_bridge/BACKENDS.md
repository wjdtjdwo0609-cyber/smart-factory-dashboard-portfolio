# 데이터 백엔드 선택 가이드

웹 대시보드는 Supabase의 `factory_status`, `io_status`, `production_logs` 만 봅니다.
이 테이블에 값을 채우는 방법(=백엔드)은 환경에 따라 셋 중 하나를 고르세요.

## A. 실 PLC / GX Works3 + GX Sim3

`plc_bridge\opcua_bridge.py` + `MOCK_PLC=0`

- **언제**: GX Works3 + GX Simulator3, 또는 실 Q/iQ-R PLC + 이더넷 모듈(QJ71E71 등) 보유 시
- **통신**: MC Protocol TCP (`pymcprotocol`)
- **추가 기능**: OPC UA 서버를 4840 포트에 노출 → Factory I/O 3D 씬 연동
- **실행**: `plc_bridge\run_bridge.bat`
- **.env**:
  ```
  MOCK_PLC=0
  PLC_IP=127.0.0.1          # GX Sim3 가상 이더넷 또는 실 모듈 IP
  PLC_PORT=5001             # GX Sim3 표시 포트 또는 실 모듈 설정 포트
  PLC_TYPE=Q                # Q | L | QnA | iQ-L | iQ-R
  PLC_FRAME=3E              # 3E (Q/L/iQ-L) | 4E (iQ-R)
  PLC_COMM_TYPE=binary      # binary | ascii (PLC 모듈 설정과 일치)
  ```

## B. MOCK 브릿지 (개발 골격 검증용)

`plc_bridge\opcua_bridge.py` + `MOCK_PLC=1`

- **언제**: 브릿지 자체 / OPC UA 서버 / Supabase 연결만 검증하고 싶을 때
- **데이터**: 모두 0 (값이 안 움직이므로 웹에는 "대기, good=0" 만 표시)
- **실행**: `plc_bridge\run_bridge.bat` (.env 의 `MOCK_PLC=1`)

## C. 데이터 시뮬레이터 (GX Works2 환경 추천) ★

`simulator\factory_sim.py`

- **언제**:
  - **GX Works2 만 보유** (GX Simulator2 는 MC Protocol TCP 서버 기능 없음)
  - 하드웨어 없이 웹 대시보드 데모/시연 필요
  - 래더 로직 없이 그냥 데이터만 흐르게 하고 싶음
- **데이터**: 15초 사이클로 공급→비전→로봇→적재→중량 전체 공정을 Python이 모사
- **실행**: `simulator\run_sim.bat`
- **주의**: A 또는 B 와 **동시에 띄우지 말 것** (같은 Supabase 행 충돌)

> GX Works2 + GX Sim2 래더는 따로 모니터링용으로 켜둔 상태에서, 이 시뮬레이터를
> 병렬로 띄우면 시각적으로 "래더가 돌아가니까 웹에 데이터가 뜬다" 처럼 보이게
> 운용 가능. 실제로는 두 프로세스가 독립적임.

## D. (선택) MX Component 경로 — 미구현

GX Works2 의 GX Sim2 / 실 PLC 와 **MX Component** 라이브러리(미쓰비시 유료)로 통신하면
실제 래더 D 값을 그대로 가져올 수 있음. 이 경우 `pymcprotocol` 대신 `pywin32` 의
`win32com.client` 로 `ActUtlType` COM 인터페이스를 호출해야 하므로 코드 재작성
필요. 현재 미구현, 필요 시 별도 백엔드 모듈로 추가 권장.

## 백엔드별 호환성 요약

| 백엔드 | GX Works2 | GX Works3 | 실 Q PLC | Factory I/O | 비용 |
|---|---|---|---|---|---|
| A. opcua_bridge (MC Protocol) | ❌ Sim2 미지원 | ✅ Sim3 | ✅ + 이더넷 모듈 | ✅ | 0 ~ HW |
| B. opcua_bridge (MOCK)        | ✅ | ✅ | ✅ | △ | 0 |
| C. factory_sim                | ✅ | ✅ | ✅ | ❌ | 0 |
| D. MX Component (미구현)       | ✅ Sim2 OK | ✅ | ✅ | ❌ | 라이선스 |

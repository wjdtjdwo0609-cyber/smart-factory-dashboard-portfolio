# LoadCell → Supabase Bridge

부엌저울 셀 → HX711 → Arduino UNO Q → USB → Intel5 `loadcell` GUI → IPC JSON 파일 →
**이 브리지** → Supabase → 대시보드(디지털 트윈 + 품질 분석 탭).

## 설치

```bash
cd plc_bridge
pip install -r requirements.txt        # supabase, python-dotenv 가 들어있음
cp .env.example .env                    # SUPABASE_URL, SUPABASE_SERVICE_KEY 채움
```

`.env` 에 한 줄 더 (선택):
```
LOADCELL_IPC_DIR=/Users/<you>/Documents/Intel Project Tool/Intel5/ipc
```
기본값은 위 경로. 다르면 너의 Intel5 프로젝트 IPC 폴더를 지정.

## 실행

```bash
./run_loadcell_bridge.command   # macOS
# 또는
python loadcell_bridge.py
```

콘솔에 다음과 같이 출력되면 정상:
```
[loadcell-bridge] watching /Users/.../Intel5/ipc
[loadcell-bridge] supabase https://xxxx.supabase.co
[loadcell-bridge] verdict PASS      weight=49.10g class=8pin
[loadcell-bridge] verdict NG        weight=88.50g class=None
```

## Supabase 측 준비

`supabase/migrations/20260516000000_loadcell_digital_twin.sql` 적용 후:

- `loadcell_live`, `loadcell_samples`, `loadcell_verdicts`, `loadcell_health` 테이블 생성
- 새 verdict 입력 시 `defect_analytics.ng_loadcell_count` + `production_logs` 가 자동 갱신
  → `production_logs`에는 `event_type='loadcell_verdict'`로 들어간다. 품질 분석 화면에서 일반 불량률에 포함할지는 `use-data-quality.ts`의 집계 조건을 확인한다.

## 데이터 흐름 한눈에

```
ipc/loadcell_sample.json   →  loadcell_samples (시계열)
                              loadcell_live.weight_g + verdict
ipc/loadcell_status.json   →  loadcell_live (connection / health / uptime / ...)
ipc/loadcell_quality.json  →  loadcell_verdicts (1행)
                              (트리거)→ loadcell_health 갱신
                              (트리거)→ defect_analytics.ng_loadcell_count
                              (트리거)→ production_logs (event_type='loadcell_verdict')
```

## 트러블슈팅

- "samples insert failed" : RLS 가 INSERT 를 막은 경우. 마이그레이션 다시 적용.
- 데이터 0 만 보임 : Intel5 의 `./run_loadcell_twin.command` 가 시리얼 어댑터로 떠 있는지 확인.
- 화면이 안 움직임 : Supabase 대시보드 → Database → Replication 에서 `loadcell_live` 가 `supabase_realtime` 에 포함됐는지 확인.

# Smart Factory Dashboard DDD Moduleization

이 앱은 PLC/OPC-UA 브릿지와 Supabase realtime 데이터를 이용해 스마트팩토리 생산, 품질, 주문, 알림을 보여주는 React/Vite 대시보드다. DDD 기준은 `pages/components/hooks` 같은 기술 폴더가 아니라 현장 업무 능력이다.

## Bounded Contexts

### production-order

고객 주문과 생산 카운터 기반 상태 전이를 소유한다.

- `domain/order.ts`: 주문 수량, 삭제 가능 여부, 주문 요약
- `domain/productionCounter.ts`: baseline 이후 생산량 계산
- `application/reconcileProductionOrders.ts`: PLC 생산 수량과 주문 상태 동기화
- `infrastructure/supabaseProductionOrderRepository.ts`: Supabase orders/factory_status adapter
- `presentation/*`: 주문 화면 hook

### factory-operations

실시간 공장 상태, IO, 디지털 트윈 상태를 소유한다.

- `domain/factoryStatus.ts`: 생산 totals, 불량률, active order progress, robot pose 검증
- `infrastructure/supabaseFactoryStatusRepository.ts`: realtime channel adapter
- `presentation/useFactoryDashboard.ts`, `useIoStatus.ts`

### loadcell-quality

로드셀 값, 판정 이력, 추세, health 표시를 소유한다.

### quality-analytics

생산 로그 기반 품질 분석을 소유한다.

- `application/qualityAnalytics.ts`: 불량률, heatmap, SPC, pareto, KPI 집계
- `domain/productionLog.ts`: 생산 로그, 날짜 범위, 이벤트 분류

### production-report

기간별 생산 리포트와 CSV 산출을 소유한다.

- `domain/report.ts`
- `application/productionReport.ts`
- `infrastructure/supabaseProductionReportRepository.ts`

### plc-control

PLC momentary command, 입력 LED, PLC address mapping을 소유한다.

### bridge-configuration

브릿지 접속 설정, 제품 라벨, bridge heartbeat를 소유한다.

### notification-delivery

Web Push 구독, Edge Function 호출, 생산 이벤트 알림 트리거를 소유한다.

### factory-test-lab

테스트 화면에서 사용하는 DB 시뮬레이션 명령과 테스트 snapshot을 소유한다.

## Adapter Boundary

- `src/pages/*`: 화면 composition
- `src/components/*`: 재사용 UI
- `src/hooks/*`: legacy compatibility re-export
- `src/contexts/*/domain`: 타입과 순수 정책
- `src/contexts/*/application`: 유스케이스와 집계
- `src/contexts/*/infrastructure`: Supabase, realtime channel, Edge Function
- `src/contexts/*/presentation`: React hook adapter

## Dependency Rule

Domain은 React/Supabase/presentation에 의존하지 않는다. Application은 infrastructure와 presentation에 의존하지 않는다. Supabase client import는 context infrastructure 안으로 제한한다.

## Verification

- `npm test`
- `npm run build`
- `npm run lint`

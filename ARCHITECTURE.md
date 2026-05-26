# Smart Factory Dashboard Architecture

이 앱은 기술 폴더(`pages`, `components`, `hooks`)에 있던 업무 규칙과 Supabase 접근을 `src/contexts/*`의 bounded context로 모았다.

## Bounded Contexts

| Context | Business responsibility |
| --- | --- |
| `production-order` | 고객 주문, 주문 상태 전이, 생산 카운터 기반 자동 시작/완료, 진행 중 주문 배너 |
| `factory-operations` | 실시간 `io_status`, 공장 KPI, 대시보드/디지털 트윈 상태, 로봇 pose broadcast |
| `loadcell-quality` | 로드셀 라이브 값, 판정 이력, 샘플 트렌드, 예지보전용 health |
| `quality-analytics` | 생산 로그 기반 불량률, SPC, 파레토, 공정별 불량 집계 |
| `production-report` | 기간별 생산 리포트, 주문/제품 믹스, CSV export |
| `plc-control` | PLC momentary command, 실제 X 입력 LED, PLC 주소록 |
| `bridge-configuration` | 브릿지 접속 설정, 제품 라벨, 브릿지 heartbeat |
| `notification-delivery` | Web Push 구독, Edge Function 호출, 생산 이벤트 알림 트리거 |
| `factory-test-lab` | 테스트 화면에서 사용하는 DB 시뮬레이션 명령 |

## Layer Rule

각 context는 아래 방향으로만 의존한다.

```text
presentation  ->  application  ->  domain
presentation  ->  infrastructure
infrastructure -> domain
```

- `domain`: 타입, 정책, 순수 계산. React와 Supabase를 import하지 않는다.
- `application`: 유스케이스와 집계 공식. 인프라와 UI를 모른다.
- `infrastructure`: Supabase 테이블, realtime channel, Edge Function 등 외부 기술 어댑터.
- `presentation`: React hook과 화면 전용 상태 조합.

`src/pages`, `src/components`, `src/hooks`는 직접 Supabase client를 import하지 않고 context API만 사용한다. 이 경계는 `src/test/ddd-architecture.test.ts`에서 검증한다.

## Compatibility

기존 import를 깨지 않기 위해 아래 legacy hooks는 context hook을 re-export한다.

- `src/hooks/use-loadcell.ts`
- `src/hooks/use-data-quality.ts`
- `src/hooks/use-plc-buttons.ts`
- `src/hooks/use-order-auto-link.ts`
- `src/hooks/use-push-notifications.ts`
- `src/hooks/use-push-triggers.ts`

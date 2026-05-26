import { describe, expect, it } from 'vitest';
import {
  calculateOrderProgress,
  getOrderDeleteBlockReason,
  parseOrderQuantity,
  summarizeOrders,
} from '@/contexts/production-order/domain/order';
import { producedSinceBaseline } from '@/contexts/production-order/domain/productionCounter';
import { buildProductionReportCsv, buildProductionSeries } from '@/contexts/production-report/application/productionReport';

describe('production order domain', () => {
  it('validates quantities and protects non-deletable orders', () => {
    expect(parseOrderQuantity('12')).toBe(12);
    expect(parseOrderQuantity('0')).toBeNull();
    expect(getOrderDeleteBlockReason({ id: '1', product_type: '8핀 소켓', target_qty: 10, status: '생산중', system: 'A', created_at: '' }))
      .toBe('생산 중인 주문은 삭제할 수 없습니다. PLC가 작동 중입니다.');
  });

  it('computes progress, counters, and summaries', () => {
    expect(producedSinceBaseline(15, 10)).toBe(5);
    expect(calculateOrderProgress({ id: '1', product_type: '8핀 소켓', target_qty: 4, produced_qty: 2, status: '대기', system: 'A', created_at: '' }))
      .toBe(50);
    expect(summarizeOrders([
      { id: '1', product_type: '8핀 소켓', target_qty: 4, status: '대기', system: 'A', created_at: '' },
      { id: '2', product_type: '12핀 소켓', target_qty: 6, status: '완료', system: 'A', created_at: '' },
    ])).toMatchObject({ total: 2, qty: 10, wait: 1, done: 1 });
  });
});

describe('production report application service', () => {
  it('builds bucketed series and csv without UI dependencies', () => {
    const series = buildProductionSeries([
      { id: '1', order_id: null, event_type: 'good', defect_type: null, weight: 49, created_at: '2026-05-01T01:00:00Z' },
      { id: '2', order_id: null, event_type: 'defect_screw', defect_type: 'screw', weight: null, created_at: '2026-05-01T02:00:00Z' },
    ], 'day');

    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ good: 1, defect: 1, total: 2, rate: 50 });
    expect(buildProductionReportCsv(series)).toContain('bucket,good,defect,total,defect_rate(%)');
  });
});

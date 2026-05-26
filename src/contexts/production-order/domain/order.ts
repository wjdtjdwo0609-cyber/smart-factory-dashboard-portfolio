export const PRODUCT_TYPES = ['8핀 소켓', '12핀 소켓'] as const;

export type ProductType = (typeof PRODUCT_TYPES)[number] | string;
export type OrderStatus = '대기' | '생산중' | '완료' | string;
export type ProductionSystem = 'A' | 'B' | string;

export interface ProductionOrder {
  id: string;
  product_type: ProductType;
  target_qty: number;
  status: OrderStatus;
  system: ProductionSystem;
  created_at: string;
  produced_qty?: number;
  baseline_good?: number | null;
  baseline_defect?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface CreateProductionOrderCommand {
  product_type: ProductType;
  target_qty: number;
  system?: ProductionSystem;
}

export interface OrderStats {
  total: number;
  qty: number;
  wait: number;
  running: number;
  done: number;
}

export function parseOrderQuantity(input: string): number | null {
  const quantity = Number.parseInt(input, 10);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}

export function calculateOrderProgress(order: ProductionOrder): number {
  const produced = order.produced_qty ?? 0;
  const target = order.target_qty ?? 0;
  return target > 0 ? Math.min(100, Math.round((produced / target) * 100)) : 0;
}

export function canDeleteOrder(order: ProductionOrder): boolean {
  return order.status === '대기';
}

export function getOrderDeleteBlockReason(order: ProductionOrder): string | null {
  if (order.status === '생산중') return '생산 중인 주문은 삭제할 수 없습니다. PLC가 작동 중입니다.';
  if (order.status === '완료') return '완료된 주문은 삭제할 수 없습니다.';
  return canDeleteOrder(order) ? null : `${order.status} 상태에서는 삭제할 수 없습니다.`;
}

export function summarizeOrders(orders: ProductionOrder[]): OrderStats {
  return orders.reduce<OrderStats>(
    (acc, order) => {
      acc.total += 1;
      acc.qty += order.target_qty || 0;
      if (order.status === '대기') acc.wait += 1;
      else if (order.status === '생산중') acc.running += 1;
      else if (order.status === '완료') acc.done += 1;
      return acc;
    },
    { total: 0, qty: 0, wait: 0, running: 0, done: 0 },
  );
}

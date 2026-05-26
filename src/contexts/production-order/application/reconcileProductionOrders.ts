import { producedSinceBaseline, type ProductionCounterSnapshot } from '../domain/productionCounter';

export interface ActiveProductionOrder {
  id: string;
  target_qty: number;
  produced_qty: number;
  baseline_good: number | null;
  status: string;
}

export interface WaitingProductionOrder {
  id: string;
  target_qty: number;
}

export interface ProductionOrderAutoLinkPort {
  findActiveOrder(): Promise<ActiveProductionOrder | null>;
  completeOrder(orderId: string, producedQty: number, completedAt: string): Promise<void>;
  updateProducedQuantity(orderId: string, producedQty: number): Promise<void>;
  clearActiveOrder(): Promise<void>;
  findNextWaitingOrder(): Promise<WaitingProductionOrder | null>;
  startOrder(orderId: string, baseline: ProductionCounterSnapshot, startedAt: string): Promise<boolean>;
  setActiveOrder(orderId: string): Promise<void>;
  recordOrderEvent(orderId: string, eventType: 'order_completed' | 'order_started', description: string): Promise<void>;
}

export async function reconcileProductionOrders(
  snapshot: ProductionCounterSnapshot,
  port: ProductionOrderAutoLinkPort,
  now: () => Date = () => new Date(),
) {
  const active = await port.findActiveOrder();

  if (active && active.baseline_good != null) {
    const produced = producedSinceBaseline(snapshot.good, active.baseline_good);
    const reachedTarget = produced >= active.target_qty;

    if (reachedTarget) {
      await port.completeOrder(active.id, active.target_qty, now().toISOString());
      await port.clearActiveOrder();
      await port.recordOrderEvent(active.id, 'order_completed', `주문 자동 완료 (${active.target_qty}개)`);
    } else if (produced !== active.produced_qty) {
      await port.updateProducedQuantity(active.id, produced);
    }
  }

  if (!active) {
    const next = await port.findNextWaitingOrder();
    if (!next) return;

    const started = await port.startOrder(next.id, snapshot, now().toISOString());
    if (!started) return;

    await port.setActiveOrder(next.id);
    await port.recordOrderEvent(next.id, 'order_started', `주문 자동 시작 (목표 ${next.target_qty}개)`);
  }
}

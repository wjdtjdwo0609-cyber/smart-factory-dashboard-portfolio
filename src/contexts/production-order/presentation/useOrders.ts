import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getOrderDeleteBlockReason,
  parseOrderQuantity,
  summarizeOrders,
  type ProductType,
  type ProductionOrder,
} from '../domain/order';
import {
  supabaseProductionOrderRepository,
  type ProductionOrderRepository,
} from '../infrastructure/supabaseProductionOrderRepository';

export function useOrders(repository: ProductionOrderRepository = supabaseProductionOrderRepository) {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setOrders(await repository.list());
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    refresh();
    return repository.subscribe(refresh);
  }, [refresh, repository]);

  const createOrder = useCallback(
    async (productType: ProductType, quantityInput: string) => {
      const quantity = parseOrderQuantity(quantityInput);
      if (!quantity) throw new Error('수량을 올바르게 입력해주세요.');

      setSaving(true);
      try {
        await repository.create({
          product_type: productType,
          target_qty: quantity,
          system: 'A',
        });
      } finally {
        setSaving(false);
      }
    },
    [repository],
  );

  const deleteOrder = useCallback(
    async (order: ProductionOrder) => {
      const reason = getOrderDeleteBlockReason(order);
      if (reason) throw new Error(reason);
      await repository.delete(order.id);
    },
    [repository],
  );

  const stats = useMemo(() => summarizeOrders(orders), [orders]);

  return {
    orders,
    loading,
    saving,
    stats,
    refresh,
    createOrder,
    deleteOrder,
  };
}

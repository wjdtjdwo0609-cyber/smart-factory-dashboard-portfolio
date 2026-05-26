import { useEffect, useRef } from 'react';
import { reconcileProductionOrders } from '../application/reconcileProductionOrders';
import {
  subscribeFactoryStatusForOrderAutoLink,
  supabaseOrderAutoLinkPort,
} from '../infrastructure/supabaseProductionOrderRepository';

/**
 * 주문-생산 자동 연동 훅 (단일 라인 v2.0)
 *
 * factory_status 변화가 들어오면 애플리케이션 서비스가
 * 현재 생산 수량과 주문 상태 전이를 조정한다.
 */
export function useOrderAutoLink() {
  const busy = useRef(false);

  useEffect(() => {
    const handle = async (good: number, defect: number) => {
      if (busy.current) return;
      busy.current = true;
      try {
        await reconcileProductionOrders(
          { good, defect },
          supabaseOrderAutoLinkPort,
        );
      } finally {
        busy.current = false;
      }
    };

    return subscribeFactoryStatusForOrderAutoLink(handle);
  }, []);
}

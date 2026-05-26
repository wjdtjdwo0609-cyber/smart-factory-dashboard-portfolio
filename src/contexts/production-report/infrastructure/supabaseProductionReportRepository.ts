import { supabase } from '@/integrations/supabase/client';
import type { ReportLogRow, ReportOrderRow } from '../domain/report';

export interface ProductionReportRows {
  logs: ReportLogRow[];
  orders: ReportOrderRow[];
}

export async function fetchProductionReportRows(sinceIso: string): Promise<ProductionReportRows> {
  const [logRes, orderRes] = await Promise.all([
    supabase
      .from('production_logs')
      .select('id, order_id, event_type, defect_type, weight, created_at')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: true })
      .limit(5000),
    supabase
      .from('orders')
      .select('id, product_type, target_qty, status, system, created_at')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(1000),
  ]);

  if (logRes.error) throw logRes.error;
  if (orderRes.error) throw orderRes.error;

  return {
    logs: ((logRes.data || []) as unknown) as ReportLogRow[],
    orders: ((orderRes.data || []) as unknown) as ReportOrderRow[],
  };
}

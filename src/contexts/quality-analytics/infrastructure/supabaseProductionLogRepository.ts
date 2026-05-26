import { supabase } from '@/integrations/supabase/client';
import type { ProductionEventFilter, ProductionLog } from '../domain/productionLog';

export interface ProductionLogQuery {
  dateFrom: string;
  filter?: ProductionEventFilter;
  ascending?: boolean;
  limit?: number;
}

export async function fetchProductionLogs(query: ProductionLogQuery): Promise<ProductionLog[]> {
  let request = supabase
    .from('production_logs')
    .select('*')
    .gte('created_at', query.dateFrom)
    .order('created_at', { ascending: query.ascending ?? true })
    .limit(query.limit ?? 10000);

  if (query.filter && query.filter !== 'all') {
    request = request.eq('event_type', query.filter);
  }

  const { data, error } = await request;
  if (error) throw error;
  return ((data || []) as unknown) as ProductionLog[];
}

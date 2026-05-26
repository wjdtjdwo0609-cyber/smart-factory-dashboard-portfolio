import { supabase } from '@/integrations/supabase/client';
import type {
  LoadCellHealth,
  LoadCellLive,
  LoadCellSample,
  LoadCellVerdict,
} from '../domain/loadcell';

interface SupabaseErrorLike {
  message: string;
}

interface QueryResult<T> {
  data: T | null;
  error: SupabaseErrorLike | null;
}

interface TableQuery<T> {
  select: (columns: string) => TableQuery<T>;
  eq: (column: string, value: unknown) => TableQuery<T>;
  gte: (column: string, value: unknown) => TableQuery<T>;
  order: (column: string, options?: { ascending?: boolean }) => TableQuery<T>;
  limit: (count: number) => Promise<QueryResult<T[]>>;
  maybeSingle: () => Promise<QueryResult<T>>;
}

type UntypedSupabase = typeof supabase & {
  from: <T>(table: string) => TableQuery<T>;
};

type RealtimePayload<T> = {
  new: T;
};

const db = supabase as unknown as UntypedSupabase;

export const supabaseLoadCellRepository = {
  async fetchLive() {
    return db
      .from<LoadCellLive>('loadcell_live')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
  },

  async fetchHealth() {
    return db
      .from<LoadCellHealth>('loadcell_health')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
  },

  async fetchVerdicts(limit: number) {
    return db
      .from<LoadCellVerdict>('loadcell_verdicts')
      .select('*')
      .order('ts', { ascending: false })
      .limit(limit);
  },

  async fetchSamples(fromTs: string) {
    return db
      .from<LoadCellSample>('loadcell_samples')
      .select('id, ts, weight_g')
      .gte('ts', fromTs)
      .order('ts', { ascending: true })
      .limit(2000);
  },

  subscribeLive(onChange: (data: LoadCellLive) => void) {
    const channel = supabase
      .channel('loadcell_live_singleton')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'loadcell_live', filter: 'id=eq.1' },
        (payload: RealtimePayload<LoadCellLive>) => onChange(payload.new),
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  },

  subscribeHealth(onChange: (data: LoadCellHealth) => void) {
    const channel = supabase
      .channel('loadcell_health_singleton')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'loadcell_health', filter: 'id=eq.1' },
        (payload: RealtimePayload<LoadCellHealth>) => onChange(payload.new),
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  },

  subscribeVerdicts(onInsert: (data: LoadCellVerdict) => void) {
    const channel = supabase
      .channel('loadcell_verdicts_stream')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'loadcell_verdicts' },
        (payload: RealtimePayload<LoadCellVerdict>) => onInsert(payload.new),
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  },
};

import { useEffect, useState } from 'react';
import { supabaseLoadCellRepository } from '../infrastructure/supabaseLoadCellRepository';
import type {
  LoadCellHealth,
  LoadCellLive,
  LoadCellSample,
  LoadCellVerdict,
} from '../domain/loadcell';

export type {
  ConnectionState,
  HealthState,
  LoadCellHealth,
  LoadCellLive,
  LoadCellSample,
  LoadCellVerdict,
  Verdict,
} from '../domain/loadcell';

/** Singleton row, kept in sync via Postgres realtime + a short fallback poll. */
export function useLoadCellLive() {
  const [data, setData] = useState<LoadCellLive | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    const fetchOnce = async () => {
      const { data, error } = await supabaseLoadCellRepository.fetchLive();
      if (!alive) return;
      if (error) setError(error.message);
      else setData(data as LoadCellLive);
    };

    fetchOnce();
    const unsubscribe = supabaseLoadCellRepository.subscribeLive(setData);
    const interval = setInterval(fetchOnce, 2000);

    return () => {
      alive = false;
      clearInterval(interval);
      unsubscribe();
    };
  }, []);

  return { data, error };
}

export function useLoadCellHealth() {
  const [data, setData] = useState<LoadCellHealth | null>(null);

  useEffect(() => {
    let alive = true;

    const fetchOnce = async () => {
      const { data } = await supabaseLoadCellRepository.fetchHealth();
      if (alive) setData(data as LoadCellHealth);
    };

    fetchOnce();
    const unsubscribe = supabaseLoadCellRepository.subscribeHealth(setData);
    const interval = setInterval(fetchOnce, 5000);

    return () => {
      alive = false;
      clearInterval(interval);
      unsubscribe();
    };
  }, []);

  return data;
}

export function useLoadCellVerdicts(limit = 200) {
  const [rows, setRows] = useState<LoadCellVerdict[]>([]);

  useEffect(() => {
    let alive = true;

    const fetchAll = async () => {
      const { data } = await supabaseLoadCellRepository.fetchVerdicts(limit);
      if (alive) setRows((data || []) as LoadCellVerdict[]);
    };

    fetchAll();
    const unsubscribe = supabaseLoadCellRepository.subscribeVerdicts(row => {
      setRows(prev => [row, ...prev].slice(0, limit));
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [limit]);

  return rows;
}

export function useLoadCellSamples(seconds = 60, intervalMs = 1500) {
  const [rows, setRows] = useState<LoadCellSample[]>([]);

  useEffect(() => {
    let alive = true;

    const fetchAll = async () => {
      const fromTs = new Date(Date.now() - seconds * 1000).toISOString();
      const { data } = await supabaseLoadCellRepository.fetchSamples(fromTs);
      if (alive) setRows((data || []) as LoadCellSample[]);
    };

    fetchAll();
    const interval = setInterval(fetchAll, intervalMs);

    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [seconds, intervalMs]);

  return rows;
}

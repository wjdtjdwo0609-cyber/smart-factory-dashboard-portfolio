import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeProductLabels, type ProductLabels } from '../domain/bridgeSettings';
import {
  fetchProductLabels,
  saveProductLabels,
} from '../infrastructure/supabaseBridgeSettingsRepository';

const DEFAULT_LABELS: ProductLabels = { blueLabel: 'Blue', greenLabel: 'Green' };

export function useProductLabels() {
  const [labels, setLabels] = useState<ProductLabels>(DEFAULT_LABELS);
  const [savedLabels, setSavedLabels] = useState<ProductLabels>(DEFAULT_LABELS);
  const [saving, setSaving] = useState(false);

  const loadLabels = useCallback(async () => {
    const loaded = await fetchProductLabels();
    setLabels(loaded);
    setSavedLabels(loaded);
  }, []);

  useEffect(() => {
    loadLabels();
  }, [loadLabels]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await saveProductLabels(labels);
      setLabels(saved);
      setSavedLabels(saved);
      return saved;
    } finally {
      setSaving(false);
    }
  }, [labels]);

  const isDirty = useMemo(() => {
    const normalized = normalizeProductLabels(labels);
    const normalizedSaved = normalizeProductLabels(savedLabels);
    return (
      normalized.blueLabel !== normalizedSaved.blueLabel ||
      normalized.greenLabel !== normalizedSaved.greenLabel
    );
  }, [labels, savedLabels]);

  return {
    labels,
    setLabels,
    saving,
    isDirty,
    save,
  };
}

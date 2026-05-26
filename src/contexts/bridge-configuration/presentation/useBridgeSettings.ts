import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FACTORY_DEFAULTS,
  isBridgeSettingsDirty,
  toBridgeSettingsForm,
  validateBridgeSettings,
  type BridgeSettings,
  type BridgeSettingsForm,
} from '../domain/bridgeSettings';
import {
  fetchBridgeSettings,
  saveBridgeSettings,
  subscribeBridgeSettings,
} from '../infrastructure/supabaseBridgeSettingsRepository';

export function useBridgeSettings() {
  const [savedSettings, setSavedSettings] = useState<BridgeSettings | null>(null);
  const [form, setForm] = useState<BridgeSettingsForm>(FACTORY_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const settings = await fetchBridgeSettings();
      setSavedSettings(settings);
      if (settings) setForm(toBridgeSettingsForm(settings));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    return subscribeBridgeSettings(loadSettings);
  }, [loadSettings]);

  const save = useCallback(async () => {
    const validation = validateBridgeSettings(form);
    if (validation) throw new Error(validation);

    setSaving(true);
    try {
      await saveBridgeSettings(form);
      await loadSettings();
    } finally {
      setSaving(false);
    }
  }, [form, loadSettings]);

  const restoreDefaults = useCallback(() => {
    setForm(FACTORY_DEFAULTS);
  }, []);

  const isDirty = useMemo(() => isBridgeSettingsDirty(form, savedSettings), [form, savedSettings]);

  return {
    savedSettings,
    form,
    setForm,
    loading,
    saving,
    isDirty,
    save,
    restoreDefaults,
  };
}

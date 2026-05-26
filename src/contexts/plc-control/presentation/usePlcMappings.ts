import { useCallback, useEffect, useState } from 'react';
import {
  validatePlcMappingForm,
  type PlcMapping,
  type PlcMappingForm,
} from '../domain/plcMapping';
import {
  supabasePlcMappingRepository,
  type PlcMappingRepository,
} from '../infrastructure/supabasePlcMappingRepository';

export function usePlcMappings(
  system = 'A',
  repository: PlcMappingRepository = supabasePlcMappingRepository,
) {
  const [mappings, setMappings] = useState<PlcMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setMappings(await repository.list(system));
    } finally {
      setLoading(false);
    }
  }, [repository, system]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addMapping = useCallback(
    async (form: PlcMappingForm) => {
      const validation = validatePlcMappingForm(form);
      if (validation) throw new Error(validation);

      setSaving(true);
      try {
        await repository.add(form, system);
        await refresh();
      } finally {
        setSaving(false);
      }
    },
    [refresh, repository, system],
  );

  const updateMapping = useCallback(
    async (id: string, form: PlcMappingForm) => {
      const validation = validatePlcMappingForm(form);
      if (validation) throw new Error(validation);

      setSaving(true);
      try {
        await repository.update(id, form);
        await refresh();
      } finally {
        setSaving(false);
      }
    },
    [refresh, repository],
  );

  const deleteMapping = useCallback(
    async (id: string) => {
      await repository.remove(id);
      await refresh();
    },
    [refresh, repository],
  );

  return {
    mappings,
    loading,
    saving,
    refresh,
    addMapping,
    updateMapping,
    deleteMapping,
  };
}

import { supabase } from '@/integrations/supabase/client';
import {
  normalizePlcMappingForm,
  type PlcMapping,
  type PlcMappingForm,
} from '../domain/plcMapping';

export interface PlcMappingRepository {
  list(system: string): Promise<PlcMapping[]>;
  add(form: PlcMappingForm, system: string): Promise<void>;
  update(id: string, form: PlcMappingForm): Promise<void>;
  remove(id: string): Promise<void>;
}

export const supabasePlcMappingRepository: PlcMappingRepository = {
  async list(system) {
    const { data, error } = await supabase
      .from('plc_mapping')
      .select('*')
      .eq('system', system)
      .order('tag_name', { ascending: true });

    if (error) throw error;
    return ((data || []) as unknown) as PlcMapping[];
  },

  async add(form, system) {
    const normalized = normalizePlcMappingForm(form);
    const { error } = await supabase.from('plc_mapping').insert({
      ...normalized,
      system,
    });

    if (error) throw error;
  },

  async update(id, form) {
    const normalized = normalizePlcMappingForm(form);
    const { error } = await supabase
      .from('plc_mapping')
      .update(normalized)
      .eq('id', id);

    if (error) throw error;
  },

  async remove(id) {
    const { error } = await supabase.from('plc_mapping').delete().eq('id', id);
    if (error) throw error;
  },
};

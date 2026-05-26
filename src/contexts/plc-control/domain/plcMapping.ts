export interface PlcMapping {
  id: string;
  tag_name: string;
  address: string;
  description: string;
  system: string;
  updated_at: string;
}

export interface PlcMappingForm {
  tag_name: string;
  address: string;
  description: string;
}

export function normalizePlcMappingForm(form: PlcMappingForm): PlcMappingForm {
  return {
    tag_name: form.tag_name.trim(),
    address: form.address.trim(),
    description: form.description.trim(),
  };
}

export function validatePlcMappingForm(form: PlcMappingForm): string | null {
  const normalized = normalizePlcMappingForm(form);
  if (!normalized.tag_name || !normalized.address) return '태그명과 주소는 필수입니다.';
  return null;
}

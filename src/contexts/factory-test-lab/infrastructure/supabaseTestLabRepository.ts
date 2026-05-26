import { supabase } from '@/integrations/supabase/client';
import { X_BITS, Y_BITS, type TestLabSnapshot } from '../domain/testLab';

export async function fetchTestLabSnapshot(): Promise<TestLabSnapshot> {
  const [{ data: factory }, { data: ioStatus }, { data: config }] = await Promise.all([
    supabase.from('factory_status').select('*').eq('id', 1).single(),
    supabase.from('io_status').select('*').eq('id', 1).single(),
    supabase.from('app_config').select('blue_label, green_label').eq('id', 1).single(),
  ]);

  const io: Record<string, boolean> = {};
  [...X_BITS, ...Y_BITS].forEach(bit => {
    io[bit.key] = ((ioStatus as any)?.[bit.key] ?? false) as boolean;
  });

  return {
    factory: {
      blueQty: (factory as any)?.blue_qty ?? 0,
      greenQty: (factory as any)?.green_qty ?? 0,
      defectQty: (factory as any)?.defect_qty ?? 0,
      weight: Number((factory as any)?.current_weight ?? 0),
      process: (factory as any)?.current_process ?? '대기',
    },
    io,
    labels: {
      blue: (config as any)?.blue_label ?? 'Blue',
      green: (config as any)?.green_label ?? 'Green',
    },
  };
}

export async function updateFactoryStatusForTest(input: {
  blueQty: number;
  greenQty: number;
  defectQty: number;
  weight: number;
  process: string;
}) {
  const { error } = await supabase
    .from('factory_status')
    .update({
      blue_qty: input.blueQty,
      green_qty: input.greenQty,
      good_qty: input.blueQty + input.greenQty,
      defect_qty: input.defectQty,
      current_weight: input.weight,
      current_process: input.process,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  if (error) throw error;
}

export async function toggleTestIoBit(key: string, value: boolean) {
  const { error } = await supabase
    .from('io_status')
    .update({ [key]: value, updated_at: new Date().toISOString() })
    .eq('id', 1);

  if (error) throw error;
}

export async function getTestIoCount(column: string): Promise<number> {
  const { data } = await supabase.from('io_status').select(column).eq('id', 1).single();
  return ((data as any)?.[column] ?? 0) as number;
}

export async function pulseGoodForTest(useBlue: boolean, weight: number) {
  const { data: current } = await supabase
    .from('factory_status')
    .select('blue_qty, green_qty')
    .eq('id', 1)
    .single();

  const newBlue = ((current as any)?.blue_qty ?? 0) + (useBlue ? 1 : 0);
  const newGreen = ((current as any)?.green_qty ?? 0) + (useBlue ? 0 : 1);

  await supabase
    .from('factory_status')
    .update({
      blue_qty: newBlue,
      green_qty: newGreen,
      good_qty: newBlue + newGreen,
      current_weight: weight,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  await supabase
    .from('io_status')
    .update({
      m101_good: true,
      c1_good_count: (await getTestIoCount('c1_good_count')) + 1,
      d200_weight: weight,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  await supabase.from('production_logs').insert({
    event_type: 'good',
    weight,
    process_step: 5,
  });

  setTimeout(() => supabase.from('io_status').update({ m101_good: false }).eq('id', 1), 300);
}

export async function pulseDefectForTest(defectType: string) {
  const column = defectType === '나사풀림' ? 'defect_screw_count' : 'defect_scratch_count';
  const current = await getTestIoCount(column);

  await supabase
    .from('io_status')
    .update({
      m102_defect: true,
      c2_defect_count: (await getTestIoCount('c2_defect_count')) + 1,
      [column]: current + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  const { data: factory } = await supabase
    .from('factory_status')
    .select('defect_qty')
    .eq('id', 1)
    .single();

  await supabase
    .from('factory_status')
    .update({
      defect_qty: ((factory as any)?.defect_qty ?? 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  await supabase.from('production_logs').insert({
    event_type: 'defect',
    defect_type: defectType,
    process_step: 4,
  });

  setTimeout(() => supabase.from('io_status').update({ m102_defect: false }).eq('id', 1), 300);
}

export async function resetTestLabData() {
  await supabase.from('production_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase
    .from('factory_status')
    .update({
      good_qty: 0,
      defect_qty: 0,
      blue_qty: 0,
      green_qty: 0,
      current_weight: 0,
      current_process: '대기',
    })
    .eq('id', 1);
  await supabase
    .from('io_status')
    .update({
      c1_good_count: 0,
      c2_defect_count: 0,
      defect_screw_count: 0,
      defect_scratch_count: 0,
      d200_weight: 0,
      x0_start_button: false,
      x1_stop_button: false,
      x010_emergency: false,
      x020_supply_sensor: false,
      x021_vision_sensor: false,
      y020_supply_cylinder: false,
      y025_buzzer: false,
      y030_conv1: false,
      y031_conv2: false,
      y032_conv3: false,
      y033_conv4: false,
      y034_conv5: false,
      y035_conv6: false,
      y040_robot1: false,
      y041_robot2: false,
      y042_robot3: false,
      y050_elevator: false,
      m10_system_start: false,
      m101_good: false,
      m102_defect: false,
      m500_hmi_alarm: false,
    })
    .eq('id', 1);
}

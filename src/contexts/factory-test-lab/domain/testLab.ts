export const PROCESS_STEPS = [
  '대기',
  '소켓 공급 (실린더)',
  '비전 검사 + Robot1 배치',
  '컨베이어 이송',
  'Robot2 불량 제거',
  'Robot3 적재 + 무게 검사',
  '출하 완료',
] as const;

export const Y_BITS: { key: string; label: string }[] = [
  { key: 'y020_supply_cylinder', label: 'Y020 공급실린더' },
  { key: 'y025_buzzer', label: 'Y025 부저' },
  { key: 'y030_conv1', label: 'Y030 컨베이어1' },
  { key: 'y031_conv2', label: 'Y031 컨베이어2' },
  { key: 'y032_conv3', label: 'Y032 컨베이어3' },
  { key: 'y033_conv4', label: 'Y033 컨베이어4' },
  { key: 'y034_conv5', label: 'Y034 컨베이어5' },
  { key: 'y035_conv6', label: 'Y035 컨베이어6' },
  { key: 'y040_robot1', label: 'Y040 로봇1' },
  { key: 'y041_robot2', label: 'Y041 로봇2' },
  { key: 'y042_robot3', label: 'Y042 로봇3' },
  { key: 'y050_elevator', label: 'Y050 엘리베이터' },
];

export const X_BITS: { key: string; label: string }[] = [
  { key: 'x0_start_button', label: 'X0 시작 버튼' },
  { key: 'x1_stop_button', label: 'X1 정지 버튼' },
  { key: 'x010_emergency', label: 'X010 비상정지' },
  { key: 'x020_supply_sensor', label: 'X020 공급센서' },
  { key: 'x021_vision_sensor', label: 'X021 비전센서' },
];

export interface TestLabSnapshot {
  factory: {
    blueQty: number;
    greenQty: number;
    defectQty: number;
    weight: number;
    process: string;
  };
  io: Record<string, boolean>;
  labels: { blue: string; green: string };
}

-- plc_mapping 시드를 plc_bridge/config.py 와 일치시킴
--
-- 기존 시드는 bridge.py가 실제로 읽는 주소와 달랐음 (D200/D202/D210/D220 등).
-- bridge.py는 config.py 의 주소(D0~D2, D20~D22, D50, D100, D110, X/Y/M 비트)를 사용하므로
-- plc_mapping 도 같은 기준으로 통일함.
--
-- 규칙:
--   CMD_* : Python → PLC (명령 레지스터)
--   STS_* : PLC → Python (상태 레지스터)
--   IN_*  : X 입력 비트 (센서/스위치)
--   OUT_* : Y 출력 비트 (액추에이터)
--   FLG_* : M 내부 릴레이
--
-- 추후 공정 재설계 시 주소가 바뀌면 이 마이그레이션만 수정하면 됨.

-- 1) bridge.py 가 참조하지 않는 구 시드 삭제
DELETE FROM public.plc_mapping
WHERE tag_name IN ('CMD_START', 'CMD_STOP');

-- 2) config.py 와 일치하는 canonical 시드 업서트
INSERT INTO public.plc_mapping (tag_name, address, description) VALUES
  -- 명령 (Python → PLC)
  ('CMD_TARGET_QTY',    'D0',   '목표 수량 (0 = 무한 생산)'),
  ('CMD_RECIPE',        'D1',   '레시피 번호 (1=8P소켓, 2=12P소켓)'),
  ('CMD_MODE',          'D2',   '운전 모드 (0=자동, 1=수동)'),

  -- 생산 현황 (PLC → Python)
  ('STS_GOOD_QTY',      'D20',  '정상품 수량'),
  ('STS_DEFECT_QTY',    'D21',  '불량품 수량'),
  ('STS_TOTAL_QTY',     'D22',  '누적 생산 수량'),

  -- 센서/상태
  ('STS_WEIGHT',        'D50',  '로드셀 측정값 (g)'),
  ('STS_ERROR_CODE',    'D100', '에러 코드 (0=정상)'),
  ('STS_PROCESS_STEP',  'D110', '현재 공정 단계 (0~6)'),

  -- 입력 (X)
  ('IN_EMERGENCY',      'X010', '비상정지 버튼 (NC)'),
  ('IN_SUPPLY_SENSOR',  'X020', '소켓 공급 센서'),
  ('IN_VISION_SENSOR',  'X021', '비전 검사 센서'),

  -- 출력 (Y)
  ('OUT_SUPPLY_CYL',    'Y020', '공급 실린더'),
  ('OUT_BUZZER',        'Y025', '경고 부저'),
  ('OUT_CONV1',         'Y030', '컨베이어 1'),
  ('OUT_CONV2',         'Y031', '컨베이어 2'),
  ('OUT_CONV3',         'Y032', '컨베이어 3'),
  ('OUT_CONV4',         'Y033', '컨베이어 4'),
  ('OUT_CONV5',         'Y034', '컨베이어 5'),
  ('OUT_CONV6',         'Y035', '컨베이어 6'),
  ('OUT_ROBOT1',        'Y040', 'Robot1 (비전 배치)'),
  ('OUT_ROBOT2',        'Y041', 'Robot2 (불량 제거)'),
  ('OUT_ROBOT3',        'Y042', 'Robot3 (적재)'),
  ('OUT_ELEVATOR',      'Y050', '엘리베이터'),

  -- 내부 플래그 (M)
  ('FLG_SYSTEM_START',  'M10',  '시스템 시작 플래그'),
  ('FLG_GOOD_PULSE',    'M101', '양품 신호 (펄스)'),
  ('FLG_DEFECT_PULSE',  'M102', '불량 신호 (펄스)'),
  ('FLG_HMI_ALARM',     'M500', 'HMI 알람')
ON CONFLICT (tag_name) DO UPDATE SET
  address     = EXCLUDED.address,
  description = EXCLUDED.description;

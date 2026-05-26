"""
여기가 "바이브 코딩"용 시나리오 파일.
이 파일을 편집 + 저장 → `시나리오 실행.command` 더블클릭하면 바로 웹 3D에서 움직임.

API cheatsheet
  f.process("이름")                      # 현재 공정 라벨 변경
  f.wait(2.5)                           # 초 단위 대기

  f.supply.on() / .off() / .pulse(0.3)  # 공급 실린더 (Y020)
  f.sensor_supply(True/False)           # 공급 센서 (X020)
  f.vision(detected=True, duration=0.4) # 비전 센서 (X021)
  f.conveyor(1..6).on() / .off()        # 컨베이어 1~6 (Y030~Y035)
  f.robot(1..3).on() / .off()           # 로봇 ON/OFF (Y040/Y041/Y042)
  f.robot(1..3).pose([j0..j5])          # 6축 관절각 즉시 전송
  f.robot(1..3).move_to([j0..j5], duration=1.5)  # pose + wait
  f.elevator.on() / .off()              # 서보 엘리베이터 (Y050)
  f.buzzer.pulse(0.5)                   # 부저 비프

  f.weight(101.2)                       # 로드셀 값 (D200, 단위 g)
  f.good(weight=101.0)                  # 양품 카운트 +1 + 로그
  f.defect(type="screw")                # 불량 카운트 +1 ("screw" | "scratch")
  f.reset()                             # 전체 초기화
"""
from factory_api import f

# ── 공장 관절 프리셋 (radian) ───────────────────────────────
HOME      = [0,    0,    0,    0,   0,   0  ]
APPROACH  = [0.3, -0.5,  0.9,  0,   0.6, 0  ]
GRASP     = [0.3, -0.65, 1.15, 0,   0.7, 0  ]
PLACE_A   = [-0.4, -0.4, 0.85, 0,   0.5, 0  ]
PLACE_B   = [-0.4, -0.2, 0.55, 0,   0.3, 0  ]

cycle = 0
while True:
    cycle += 1
    print(f"\n=== cycle #{cycle} ===")

    # 1) 공급
    f.process("공급")
    f.supply.on(); f.wait(0.8)
    f.sensor_supply(True); f.wait(0.4)
    f.supply.off(); f.sensor_supply(False)

    # 2) 이송 + 비전
    f.process("이송 + 비전 검사")
    f.conveyor(1).on(); f.conveyor(2).on(); f.conveyor(3).on()
    f.wait(1.2)
    f.vision(detected=True, duration=0.5)

    # 3) Robot 1 — pick
    f.process("Robot 1 pick")
    f.robot(1).on()
    f.robot(1).move_to(APPROACH, duration=0.9)
    f.robot(1).move_to(GRASP,    duration=0.6)
    f.robot(1).move_to(APPROACH, duration=0.6)
    f.robot(1).move_to(HOME,     duration=0.7)
    f.robot(1).off()

    f.conveyor(1).off(); f.conveyor(2).off(); f.conveyor(3).off()

    # 4) 분기 — 이번 cycle은 짝수면 양품 Robot 3, 홀수면 불량 Robot 2
    if cycle % 2 == 0:
        f.process("Robot 3 적재")
        f.robot(3).on()
        f.robot(3).move_to(PLACE_A, duration=0.9)
        f.robot(3).move_to(PLACE_B, duration=0.8)
        f.robot(3).move_to(HOME,    duration=0.8)
        f.robot(3).off()

        f.elevator.on(); f.wait(0.6); f.elevator.off()
        f.weight(100.0 + (cycle % 5) * 0.4)
        f.good()
    else:
        f.process("Robot 2 불량 제거")
        f.robot(2).on()
        f.robot(2).move_to([0.6, -0.3, 0.8, 0, 0.5, 0], duration=0.8)
        f.robot(2).move_to([0.9, -0.2, 0.6, 0, 0.3, 0], duration=0.8)
        f.robot(2).move_to(HOME,                          duration=0.7)
        f.robot(2).off()

        f.buzzer.pulse(0.4)
        f.defect(type="screw" if cycle % 3 else "scratch")

    f.wait(0.6)

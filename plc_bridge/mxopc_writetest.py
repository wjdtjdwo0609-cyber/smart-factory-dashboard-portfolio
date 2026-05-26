"""D20/D21/D22 가 진짜 다른 메모리인지 — 래더 무관하게 직접 쓰고 읽어 검증.

주의: 사용자가 GX Sim2 슬롯 A 를 STOP 으로 두고 실행해야 의미가 있음.
RUN 상태면 래더가 매 스캔마다 덮어써서 결과 의미 없음.
"""
from __future__ import annotations
import sys, time
import pythoncom
import win32com.client


TAGS = ["Dev01.OPC_D20", "Dev01.OPC_D21", "Dev01.OPC_D22"]
WRITE_VALUES = [100, 200, 300]   # 명백히 다른 세 값


def main() -> int:
    pythoncom.CoInitialize()
    w = win32com.client.Dispatch("OPC.SiemensDAAuto")
    w.Connect("Mitsubishi.MXOPC.6", "localhost")
    print(f"OPC ServerState={w.ServerState}")

    g = w.OPCGroups.Add("wt")
    g.IsActive = True
    g.UpdateRate = 200
    items = g.OPCItems

    objs = {}
    for i, tag in enumerate(TAGS, start=1):
        objs[tag] = items.AddItem(tag, i)
        print(f"  AddItem {tag} (handle={objs[tag].ServerHandle})")

    # 1) 현재 값
    print()
    print("[STEP 1] 현재 값 (Sim2 STOP 이어야 함):")
    for tag in TAGS:
        v = objs[tag].Read(1)
        val = v[0] if isinstance(v, tuple) else v
        print(f"  {tag} = {val}")

    # 2) 명백히 다른 값을 각 태그에 Write
    print()
    print("[STEP 2] 각 태그에 다른 값 Write:")
    for tag, wv in zip(TAGS, WRITE_VALUES):
        try:
            objs[tag].Write(wv)
            print(f"  {tag} ← {wv}  Write OK")
        except Exception as e:
            print(f"  {tag} ← {wv}  Write FAIL: {e}")

    time.sleep(0.5)

    # 3) 다시 읽기
    print()
    print("[STEP 3] Write 직후 읽기:")
    after = []
    for tag in TAGS:
        v = objs[tag].Read(1)
        val = v[0] if isinstance(v, tuple) else v
        after.append(val)
        print(f"  {tag} = {val}")

    # 4) 판정
    print()
    print("="*60)
    if after == [100, 200, 300]:
        print("  ✅ D20/D21/D22 는 별개 메모리. OPC 매핑 정상.")
        print("     → 그동안 같은 값으로 보였던 건 래더 동작 문제.")
    elif len(set(after)) == 1:
        v = after[0]
        if v in WRITE_VALUES:
            last_idx = WRITE_VALUES.index(v) if v in WRITE_VALUES else -1
            print(f"  ❌ 셋 다 {v} → 같은 메모리 (마지막 Write 가 셋 다 덮어씀)")
            print("     → MX OPC 의 OPC_D20/D21/D22 태그 Address 가 모두 같은 곳 가리킴.")
            print("     → MXConfigurator 에서 각 태그 더블클릭하고 Address 확인 필요.")
        else:
            print(f"  ❌ 셋 다 {v} (Write 한 값 아님) → 래더가 RUN 중이거나 Write 거부됨")
            print("     → Sim2 슬롯 A STOP 시키고 다시 시도, 또는 태그 Access 에 Write 추가")
    else:
        print(f"  ⚠ 부분 일치 / 부분 불일치: {after}")
        print("     → 일부 태그는 별개, 일부는 같은 곳 가리킴 (드문 경우)")

    try:
        w.Disconnect()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    finally:
        pythoncom.CoUninitialize()

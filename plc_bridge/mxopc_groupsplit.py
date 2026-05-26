"""각 D 태그를 별도 OPC Group 에 넣어서 batch 읽기 우회 검증."""
from __future__ import annotations
import sys, time
import pythoncom
import win32com.client


TAGS = ["Dev01.OPC_D20", "Dev01.OPC_D21", "Dev01.OPC_D22"]


def main() -> int:
    pythoncom.CoInitialize()
    w = win32com.client.Dispatch("OPC.SiemensDAAuto")
    w.Connect("Mitsubishi.MXOPC.6", "localhost")
    print(f"OPC ServerState={w.ServerState}")

    # ───────────────────────────────────────────────────────────
    #  CASE A: 한 그룹에 셋 다 넣음 (현재 mxopc_bridge.py 와 같은 방식)
    # ───────────────────────────────────────────────────────────
    print()
    print("="*60)
    print("  CASE A — 한 그룹에 3개 모두 (batch 읽기 의심)")
    print("="*60)
    gA = w.OPCGroups.Add("groupA_all")
    gA.IsActive = True
    gA.UpdateRate = 500
    itA = {}
    for i, tag in enumerate(TAGS, start=1):
        itA[tag] = gA.OPCItems.AddItem(tag, 100+i)
    for s in range(5):
        vals = []
        for tag in TAGS:
            v = itA[tag].Read(1)
            val = v[0] if isinstance(v, tuple) else v
            ts  = v[2] if isinstance(v, tuple) and len(v) > 2 else "-"
            vals.append((val, ts))
        line = "  ".join([f"{t.split('.')[-1]}={v[0]} ts={str(v[1])[-12:]}" for t, v in zip(TAGS, vals)])
        print(f"  [s{s}] {line}")
        time.sleep(0.5)

    # ───────────────────────────────────────────────────────────
    #  CASE B: 각 태그를 별도 그룹에 넣음 (batch 우회)
    # ───────────────────────────────────────────────────────────
    print()
    print("="*60)
    print("  CASE B — 태그마다 별도 그룹")
    print("="*60)
    groups = {}
    itB = {}
    for i, tag in enumerate(TAGS, start=1):
        gB = w.OPCGroups.Add(f"groupB_{i}")
        gB.IsActive = True
        gB.UpdateRate = 500
        groups[tag] = gB
        itB[tag] = gB.OPCItems.AddItem(tag, 200+i)
    for s in range(5):
        vals = []
        for tag in TAGS:
            v = itB[tag].Read(1)
            val = v[0] if isinstance(v, tuple) else v
            ts  = v[2] if isinstance(v, tuple) and len(v) > 2 else "-"
            vals.append((val, ts))
        line = "  ".join([f"{t.split('.')[-1]}={v[0]} ts={str(v[1])[-12:]}" for t, v in zip(TAGS, vals)])
        print(f"  [s{s}] {line}")
        time.sleep(0.5)

    # ───────────────────────────────────────────────────────────
    #  CASE C: 한 그룹이지만 Read 사이에 sleep 추가해서 폴링 사이클 별도
    # ───────────────────────────────────────────────────────────
    print()
    print("="*60)
    print("  CASE C — 한 그룹, 태그 간 1.5s 간격으로 Read (폴링 별도화)")
    print("="*60)
    gC = w.OPCGroups.Add("groupC")
    gC.IsActive = True
    gC.UpdateRate = 500
    itC = {}
    for i, tag in enumerate(TAGS, start=1):
        itC[tag] = gC.OPCItems.AddItem(tag, 300+i)
    for s in range(2):
        for tag in TAGS:
            v = itC[tag].Read(1)
            val = v[0] if isinstance(v, tuple) else v
            print(f"  [s{s}] {tag} = {val}")
            time.sleep(1.5)
        print()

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

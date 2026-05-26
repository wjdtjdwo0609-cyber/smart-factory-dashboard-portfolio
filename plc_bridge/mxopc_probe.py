"""MX OPC 6.10 - Dev03 의 D 태그 시도."""
from __future__ import annotations
import sys, time, traceback
import pythoncom
import win32com.client


# 새로 만든 Dev03 (Q02U 매핑) + 기존 Dev01 (참고용) 모두 시도
TAGS = [
    "Dev03.D20", "Dev03.D21", "Dev03.D22", "Dev03.D23",
    "Dev01.OPC_D20", "Dev01.OPC_D21", "Dev01.OPC_D22",
]


def hr(t): print(); print("="*70); print(f"  {t}"); print("="*70)


def main() -> int:
    hr("Connect")
    w = win32com.client.Dispatch("OPC.SiemensDAAuto")
    w.Connect("Mitsubishi.MXOPC.6", "localhost")
    print(f"  ServerState={w.ServerState}")

    hr("AddItem")
    g = w.OPCGroups.Add("d_grp2")
    g.IsActive = True
    g.UpdateRate = 500
    items = g.OPCItems
    ok = []
    for i, tag in enumerate(TAGS, start=1):
        try:
            it = items.AddItem(tag, i)
            ok.append((tag, it))
            print(f"  ADD OK : {tag}")
        except Exception as e:
            print(f"  ADD FAIL: {tag} → {e}")

    if not ok:
        print("\n  ❌ 모든 태그 실패")
        return 1

    hr("Read 5초간")
    for sec in range(5):
        for tag, it in ok:
            try:
                v = it.Read(1)
                if isinstance(v, tuple) and len(v) >= 2:
                    val, q = v[0], v[1]
                    q_label = "GOOD" if q == 192 else f"BAD/OOS(q={q})"
                    print(f"  [{sec}s] {tag:25s} = {val}  [{q_label}]")
                else:
                    print(f"  [{sec}s] {tag:25s} = {v}")
            except Exception as e:
                print(f"  [{sec}s] {tag:25s} ERR: {e}")
        print()
        time.sleep(1)

    try:
        w.Disconnect()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    pythoncom.CoInitialize()
    try:
        sys.exit(main())
    except Exception:
        traceback.print_exc()
        sys.exit(99)
    finally:
        pythoncom.CoUninitialize()

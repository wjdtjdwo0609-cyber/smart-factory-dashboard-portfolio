"""태그 우회: 디바이스 직접 어드레싱으로 D20/D21/D22 읽기 시도.

MX Configurator 의 태그(OPC_D2x)가 내부적으로 D20 을 가리키고 있다는 가설을
검증하기 위해, 다양한 ItemID 형식으로 직접 어드레싱을 시도.
"""
from __future__ import annotations
import sys
import pythoncom
import win32com.client


# 시도할 ItemID 후보들 — MX OPC 가 어떤 형식을 받아주는지 모르니 다 던져봄
CANDIDATES = [
    # (라벨, ItemID)
    ("Tag OPC_D20",        "Dev01.OPC_D20"),
    ("Tag OPC_D21",        "Dev01.OPC_D21"),
    ("Tag OPC_D22",        "Dev01.OPC_D22"),
    ("Direct D20",         "Dev01.D20"),
    ("Direct D21",         "Dev01.D21"),
    ("Direct D22",         "Dev01.D22"),
    ("Direct D0020",       "Dev01.D0020"),
    ("Direct D0021",       "Dev01.D0021"),
    ("Direct D0022",       "Dev01.D0022"),
]


def main() -> int:
    pythoncom.CoInitialize()
    w = win32com.client.Dispatch("OPC.SiemensDAAuto")
    w.Connect("Mitsubishi.MXOPC.6", "localhost")
    print(f"OPC ServerState={w.ServerState}\n")

    g = w.OPCGroups.Add("diag_direct")
    g.IsActive = True
    g.UpdateRate = 500

    print(f"{'Label':<20} {'ItemID':<25} {'AddItem':<10} {'Read':<15}")
    print("-" * 75)
    for label, item_id in CANDIDATES:
        added = "FAIL"
        val_str = "-"
        try:
            it = g.OPCItems.AddItem(item_id, abs(hash(item_id)) % 10000)
            added = "OK"
            try:
                v = it.Read(1)
                val = v[0] if isinstance(v, tuple) else v
                qual = v[1] if isinstance(v, tuple) and len(v) > 1 else "?"
                val_str = f"{val} (q={qual})"
            except Exception as e:
                val_str = f"READ_ERR: {e}"
        except Exception as e:
            val_str = f"ADD_ERR: {str(e)[:40]}"
        print(f"{label:<20} {item_id:<25} {added:<10} {val_str:<15}")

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

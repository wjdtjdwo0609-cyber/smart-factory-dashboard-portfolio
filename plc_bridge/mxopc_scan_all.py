"""
새 mdb (test1.gxw / 디지털 트윈 프로젝트) 에 등록된 모든 D 태그를 한 번에 read 해서
어떤 태그가 변하는지 / 0 인지 확인하는 일회성 진단 도구.

D20/D21/D22 만 0 이고 다른 D 들은 변하면 → OPC 통신 OK, 4a_Bpart 래더가 cyclic 실행
안 되거나 D20/D21/D22 를 안 만지는 것.

전부 0 이면 → GX Sim2 가 STOP 모드거나 모든 래더가 비활성.
일부만 Bad → MX OPC ↔ GX Sim2 통신 일부 끊김.

Ctrl+C 로 종료.
"""
from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import pythoncom
import win32com.client

ROOT = Path(__file__).resolve().parent

OPC_PROGID = "Mitsubishi.MXOPC.6"
OPC_HOST = "localhost"
OPC_WRAPPER = "OPC.SiemensDAAuto"

# 새 mdb 의 OPCQuickClient 화면에서 보이는 태그들
TAGS = [
    "Dev01.D00",
    "Dev01.D02",
    "Dev01.D10",
    "Dev01.D11",
    "Dev01.D12",
    "Dev01.D13",
    "Dev01.D20",
    "Dev01.D21",
    "Dev01.D22",
    "Dev01.D40",
    "Dev01.D42",
    "Dev01.D44",
]


def main() -> int:
    pythoncom.CoInitialize()
    print(f"[scan] connect → {OPC_PROGID}@{OPC_HOST}")
    w = win32com.client.Dispatch(OPC_WRAPPER)
    w.Connect(OPC_PROGID, OPC_HOST)
    print(f"  ServerState={w.ServerState}")

    g = w.OPCGroups.Add("scan_grp")
    g.IsActive = True
    g.UpdateRate = 500
    items = g.OPCItems

    handles = {}
    for i, tag in enumerate(TAGS, start=1):
        try:
            handles[tag] = items.AddItem(tag, i)
            print(f"  AddItem OK: {tag}")
        except Exception as e:
            print(f"  AddItem FAIL: {tag} → {e}")

    print()
    print("[scan] 5번 read (1초 간격) — 값 변화 / quality 확인")
    print()

    for tick in range(1, 6):
        line = [f"[t{tick}]"]
        for tag, item in handles.items():
            try:
                v = item.Read(1)  # 1=DEVICE
                if isinstance(v, tuple):
                    val, quality = v[0], v[1]
                    if quality != 192:
                        line.append(f"{tag.split('.')[-1]}=Bad(q={quality})")
                    else:
                        line.append(f"{tag.split('.')[-1]}={val}")
                else:
                    line.append(f"{tag.split('.')[-1]}={v}")
            except Exception as e:
                line.append(f"{tag.split('.')[-1]}=ERR({type(e).__name__})")
        print("  ".join(line))
        time.sleep(1.0)

    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    finally:
        try:
            pythoncom.CoUninitialize()
        except Exception:
            pass

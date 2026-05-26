"""D20/D21/D22 가 정말 다른 값을 들고 있는지 검증 — 3 가지 방식으로 동시 확인."""
from __future__ import annotations
import sys, time, traceback
import pythoncom
import win32com.client


TAGS = ["Dev01.OPC_D20", "Dev01.OPC_D21", "Dev01.OPC_D22"]


def hr(t): print(); print("="*70); print(f"  {t}"); print("="*70)


def main() -> int:
    pythoncom.CoInitialize()
    w = win32com.client.Dispatch("OPC.SiemensDAAuto")
    w.Connect("Mitsubishi.MXOPC.6", "localhost")
    print(f"OPC ServerState={w.ServerState}")

    g = w.OPCGroups.Add("diag")
    g.IsActive = True
    g.UpdateRate = 200
    items = g.OPCItems

    item_objs = {}
    for i, tag in enumerate(TAGS, start=1):
        it = items.AddItem(tag, i)
        item_objs[tag] = it
        # ServerHandle / ItemID 확인
        try:
            sh = it.ServerHandle
            ch = it.ClientHandle
            iid = it.ItemID
            print(f"  {tag:25s} → ItemID='{iid}' ServerHandle={sh} ClientHandle={ch}")
        except Exception as e:
            print(f"  {tag} 속성 조회 실패: {e}")

    hr("[방식 1] 개별 Read(1)")
    for tag, it in item_objs.items():
        v = it.Read(1)  # 1=DEVICE
        # Read 반환 파싱
        if isinstance(v, tuple):
            val = v[0]
            q = v[1] if len(v) > 1 else None
            ts = v[2] if len(v) > 2 else None
            print(f"  {tag:25s} value={val}  quality={q}  ts={ts}")
        else:
            print(f"  {tag:25s} value={v}  (non-tuple)")

    hr("[방식 2] OPCGroup.SyncRead(DEVICE) 한번에 3개")
    # SyncRead signature: SyncRead(Source, NumItems, ServerHandles, Values, Errors, Qualities, Timestamps)
    # OPC.SiemensDAAuto 에서 지원하는 시그니처가 다를 수 있음.
    try:
        # ServerHandle 배열 만들기 (1-based VARIANT array)
        server_handles = [item_objs[t].ServerHandle for t in TAGS]
        # Siemens wrapper SyncRead 호출 시도
        result = g.SyncRead(1, 3, server_handles)
        print(f"  SyncRead raw return: {result}")
    except Exception as e:
        print(f"  SyncRead 1번째 시그니처 실패: {e}")
        # 다른 시그니처 시도
        try:
            values = win32com.client.VARIANT(pythoncom.VT_VARIANT, [None, None, None])
            errors = win32com.client.VARIANT(pythoncom.VT_VARIANT, [0, 0, 0])
            quals  = win32com.client.VARIANT(pythoncom.VT_VARIANT, [0, 0, 0])
            tss    = win32com.client.VARIANT(pythoncom.VT_VARIANT, [None, None, None])
            g.SyncRead(1, 3, server_handles, values, errors, quals, tss)
            print(f"  SyncRead values: {values.value}")
            print(f"  SyncRead errors: {errors.value}")
            print(f"  SyncRead quals : {quals.value}")
        except Exception as e2:
            print(f"  SyncRead 2번째 시그니처도 실패: {e2}")

    hr("[방식 3] 5초간 100ms 마다 개별 Read 비교")
    print("  D20    D21    D22    same?")
    for s in range(25):
        vals = []
        for tag in TAGS:
            v = item_objs[tag].Read(1)
            val = v[0] if isinstance(v, tuple) else v
            vals.append(val)
        same = "SAME" if vals[0] == vals[1] == vals[2] else "DIFF"
        print(f"  {vals[0]!s:6} {vals[1]!s:6} {vals[2]!s:6} {same}")
        time.sleep(0.2)

    hr("[방식 4] D20 에 999 Write 해서 D21/D22 가 같이 변하는지 (메모리 공유 검증)")
    try:
        before = [item_objs[t].Read(1) for t in TAGS]
        before_vals = [v[0] if isinstance(v, tuple) else v for v in before]
        print(f"  WRITE 전: D20={before_vals[0]} D21={before_vals[1]} D22={before_vals[2]}")
        item_objs["Dev01.OPC_D20"].Write(999)
        time.sleep(0.5)
        after = [item_objs[t].Read(1) for t in TAGS]
        after_vals = [v[0] if isinstance(v, tuple) else v for v in after]
        print(f"  D20 ← 999 쓴 직후: D20={after_vals[0]} D21={after_vals[1]} D22={after_vals[2]}")
        if after_vals[0] == 999 and after_vals[1] != 999 and after_vals[2] != 999:
            print("  ✅ 메모리 별개 — D20만 999, D21/D22 는 자기 카운터 유지")
        elif after_vals[0] == after_vals[1] == after_vals[2] == 999:
            print("  ❌ 모두 999 → D20/D21/D22 가 같은 메모리를 가리킴 (OPC 매핑 버그)")
        else:
            print("  ⚠ 애매한 결과 — 사용자 래더가 매초 덮어쓰는 중일 수 있음")
    except Exception as e:
        print(f"  Write 시도 실패: {e}")

    try:
        w.Disconnect()
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        traceback.print_exc()
    finally:
        pythoncom.CoUninitialize()

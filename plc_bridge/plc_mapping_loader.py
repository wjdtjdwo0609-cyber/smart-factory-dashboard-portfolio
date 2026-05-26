"""
plc_mapping (Supabase) ↔ Python 브릿지 동적 주소 로더

목적
----
PLC 주소가 변경되어도 Python 코드 수정 없이 Supabase의 plc_mapping 테이블만
편집해서 대응할 수 있게 하는 헬퍼.

사용 예
-------
    loader = PlcMappingLoader(sb_client, system='B', refresh_interval=30.0)
    loader.refresh()                       # 최초 로드 (또는 필요 시점에 자동 호출)

    # 1) 태그명 → 주소 (DB 우선, 없으면 fallback)
    addr = loader.addr('BTN_START', 'X0')  # 'X0' (기본값)

    # 2) 주소 리스트 일괄 변환
    polled = loader.resolve_list(['BTN_START', 'BTN_STOP'], default=['X0','X1'])

캐시
----
- refresh_interval 초마다 자동 갱신 (resolve 호출 시 lazy-check)
- DB 통신 실패 시 마지막 캐시를 그대로 사용 (fail-safe)

스키마
------
plc_mapping( tag_name TEXT, address TEXT, system TEXT, description TEXT )
  - UNIQUE(system, tag_name)
"""

from __future__ import annotations

import time
from typing import Iterable


class PlcMappingLoader:
    def __init__(self, sb_client, system: str = 'A', refresh_interval: float = 30.0):
        self.sb = sb_client
        self.system = system
        self.refresh_interval = refresh_interval
        self._tag_to_addr: dict[str, str] = {}
        self._last_refresh: float = 0.0

    # ──────────────────────────────────────────
    #  공개 API
    # ──────────────────────────────────────────

    def refresh(self, force: bool = False) -> bool:
        """Supabase에서 plc_mapping을 다시 읽어 캐시. 성공 시 True."""
        now = time.time()
        if not force and (now - self._last_refresh) < self.refresh_interval and self._tag_to_addr:
            return True
        try:
            res = (
                self.sb.table('plc_mapping')
                .select('tag_name, address')
                .eq('system', self.system)
                .execute()
            )
            rows = res.data or []
            self._tag_to_addr = {
                str(r['tag_name']).strip(): str(r['address']).strip()
                for r in rows
                if r.get('tag_name') and r.get('address')
            }
            self._last_refresh = now
            print(f"[PLC매핑] system={self.system} 로드 완료 — {len(self._tag_to_addr)}개 태그")
            return True
        except Exception as e:
            print(f"[PLC매핑] 로드 실패 (캐시 유지): {e}")
            return False

    def _ensure_fresh(self):
        if (time.time() - self._last_refresh) >= self.refresh_interval:
            self.refresh()

    def addr(self, tag: str, default: str | None = None) -> str | None:
        """태그명을 PLC 주소로 변환. DB에 없으면 default."""
        self._ensure_fresh()
        return self._tag_to_addr.get(tag, default)

    def resolve_list(self, tags: Iterable[str], default: list[str] | None = None) -> list[str]:
        """태그 리스트를 주소 리스트로 변환. DB에 없는 태그는 동일 문자열을 그대로 사용."""
        self._ensure_fresh()
        out: list[str] = []
        defaults = list(default) if default else []
        for i, t in enumerate(tags):
            d = defaults[i] if i < len(defaults) else t
            out.append(self._tag_to_addr.get(t, d))
        return out

    def all_mappings(self) -> dict[str, str]:
        self._ensure_fresh()
        return dict(self._tag_to_addr)

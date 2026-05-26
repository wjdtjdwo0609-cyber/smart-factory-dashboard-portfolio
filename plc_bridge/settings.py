"""
브릿지 런타임 설정 로더

웹 UI(설정 탭) ──→ Supabase.bridge_settings (id=1) ──→ 이 모듈 ──→ bridge.py / opcua_bridge.py

config.py 의 값은 "공장 기본값(fallback)" 으로만 사용되고,
실제 동작 값은 매 폴링마다 이 모듈을 통해 DB 에서 읽어옴.

사용 예 (bridge.py):
    from settings import BridgeSettings

    settings = BridgeSettings.load(self.sb)        # 시작 시 1회
    ...
    while True:
        new = BridgeSettings.load(self.sb)         # 매 루프
        if new.requires_reconnect(settings):
            self._reconnect_plc()
        settings = new
        time.sleep(settings.poll_interval)
"""

from __future__ import annotations

from dataclasses import dataclass, fields
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from supabase import Client

import config as _cfg


@dataclass(frozen=True)
class BridgeSettings:
    plc_ip: str
    plc_port: int
    opcua_endpoint: str
    opcua_namespace: str
    io_sync_interval: float
    poll_interval: float
    order_sync_interval: float
    use_d110_process: bool
    bridge_enabled: bool

    # ─────────────────────────────────────────
    #  팩토리
    # ─────────────────────────────────────────

    @classmethod
    def defaults(cls) -> "BridgeSettings":
        """config.py 값으로 인스턴스 생성 (DB 접근 실패 시 폴백)."""
        return cls(
            plc_ip=_cfg.PLC_IP,
            plc_port=_cfg.PLC_PORT,
            opcua_endpoint=_cfg.OPCUA_ENDPOINT,
            opcua_namespace=_cfg.OPCUA_NAMESPACE,
            io_sync_interval=float(_cfg.IO_SYNC_INTERVAL),
            poll_interval=float(_cfg.POLL_INTERVAL),
            order_sync_interval=float(_cfg.ORDER_SYNC_INTERVAL),
            use_d110_process=bool(_cfg.USE_D110_PROCESS),
            bridge_enabled=True,
        )

    @classmethod
    def load(cls, sb: "Client") -> "BridgeSettings":
        """
        Supabase 의 bridge_settings(id=1) 행을 읽어 인스턴스를 만든다.
        실패 시 defaults() 로 폴백 (브릿지가 죽지 않도록).
        """
        try:
            res = (
                sb.table("bridge_settings")
                .select("*")
                .eq("id", 1)
                .single()
                .execute()
            )
            row = res.data
            if not row:
                return cls.defaults()
            return cls(
                plc_ip=str(row["plc_ip"]),
                plc_port=int(row["plc_port"]),
                opcua_endpoint=str(row["opcua_endpoint"]),
                opcua_namespace=str(row["opcua_namespace"]),
                io_sync_interval=float(row["io_sync_interval"]),
                poll_interval=float(row["poll_interval"]),
                order_sync_interval=float(row["order_sync_interval"]),
                use_d110_process=bool(row["use_d110_process"]),
                bridge_enabled=bool(row["bridge_enabled"]),
            )
        except Exception as e:
            # DB 가 없거나(첫 실행 전) 권한 문제 등 — 조용히 기본값으로
            print(f"[설정] DB 로드 실패 → config.py 기본값 사용: {e}")
            return cls.defaults()

    # ─────────────────────────────────────────
    #  변경 감지 헬퍼
    # ─────────────────────────────────────────

    def requires_plc_reconnect(self, prev: "BridgeSettings") -> bool:
        """PLC IP 또는 포트가 바뀌었는가 → 재연결 필요."""
        return self.plc_ip != prev.plc_ip or self.plc_port != prev.plc_port

    def requires_opcua_restart(self, prev: "BridgeSettings") -> bool:
        """OPC UA 엔드포인트/네임스페이스가 바뀌었는가 → 서버 재시작 필요."""
        return (
            self.opcua_endpoint != prev.opcua_endpoint
            or self.opcua_namespace != prev.opcua_namespace
        )

    def diff(self, prev: "BridgeSettings") -> dict:
        """변경된 필드만 dict 로 반환 (로그용)."""
        out = {}
        for f in fields(self):
            a, b = getattr(prev, f.name), getattr(self, f.name)
            if a != b:
                out[f.name] = (a, b)
        return out

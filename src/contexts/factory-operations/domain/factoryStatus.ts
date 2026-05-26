export type IoRow = Record<string, any>;
export type DefectRow = Record<string, any>;

export interface ActiveOrder {
  id: string;
  product_type: string;
  target_qty: number;
  produced_qty: number;
}

export interface FactoryTotals {
  ok: number;
  ng: number;
  total: number;
  totalProduced: number;
  defectRate: number;
  rate: number;
}

export function computeFactoryTotals(io: IoRow | null): FactoryTotals {
  if (!io) {
    return { ok: 0, ng: 0, total: 0, totalProduced: 0, defectRate: 0, rate: 0 };
  }

  const ok = io.d102_ok_total || io.c1_good_count || 0;
  const ng = io.d103_ng_total || io.c2_defect_count || 0;
  const total = ok + ng;
  const defectRate = total > 0 ? (ng / total) * 100 : 0;

  return {
    ok,
    ng,
    total,
    totalProduced: total,
    defectRate,
    rate: defectRate,
  };
}

export function calculateActiveOrderPercent(order: ActiveOrder | null): number {
  if (!order) return 0;
  return Math.min(100, (order.produced_qty / Math.max(1, order.target_qty)) * 100);
}

export interface RobotPoseBroadcast {
  id?: number;
  joints?: number[];
}

export function isValidRobotPoseFor(robotId: number, payload: RobotPoseBroadcast | undefined): payload is Required<RobotPoseBroadcast> {
  return payload?.id === robotId && Array.isArray(payload.joints) && payload.joints.length === 6;
}

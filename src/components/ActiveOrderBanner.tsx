import { Loader2, Package, Clock } from 'lucide-react';
import { useActiveOrderQueue } from '@/contexts/production-order/presentation/useActiveOrderQueue';

interface Props {
  /** Tailwind 강조 색 (기본: 'border-primary/60') */
  accent?: string;
}

const ActiveOrderBanner = ({ accent = 'border-primary/60' }: Props) => {
  const { active, next, waitCount, progress } = useActiveOrderQueue();

  if (!active && !next) {
    return (
      <div className={`card-industrial border-l-4 ${accent} flex items-center gap-3 py-3`}>
        <Package className="w-4 h-4 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">
          진행 중이거나 대기 중인 주문이 없습니다.
        </span>
      </div>
    );
  }

  const { target, produced, pct, remaining } = progress;

  return (
    <div className={`card-industrial border-l-4 ${accent} space-y-3`}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          {active ? (
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
          ) : (
            <Clock className="w-4 h-4 text-warning" />
          )}
          <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
            {active ? '진행 중 주문' : '대기 주문 (시작 대기)'}
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          대기열 {waitCount}건
        </span>
      </div>

      {active ? (
        <>
          <div className="flex items-center justify-between text-sm">
            <span className="font-mono font-medium text-foreground">{active.product_type}</span>
            <span className="font-mono text-muted-foreground">
              <span className="font-bold text-primary">{produced.toLocaleString()}</span>
              {' / '}
              {target.toLocaleString()}
              <span className="ml-2 text-xs">({pct}%)</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div className="h-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              시작 {active.started_at ? new Date(active.started_at).toLocaleString('ko-KR') : '-'}
            </span>
            <span>잔여 {remaining.toLocaleString()}개</span>
          </div>
        </>
      ) : next ? (
        <div className="flex items-center justify-between text-sm">
          <span className="font-mono text-foreground">{next.product_type}</span>
          <span className="font-mono text-muted-foreground">
            목표 {next.target_qty.toLocaleString()}개
          </span>
        </div>
      ) : null}

      {active && next && (
        <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>다음 대기</span>
          <span className="font-mono">
            {next.product_type} · {next.target_qty.toLocaleString()}개
          </span>
        </div>
      )}
    </div>
  );
};

export default ActiveOrderBanner;

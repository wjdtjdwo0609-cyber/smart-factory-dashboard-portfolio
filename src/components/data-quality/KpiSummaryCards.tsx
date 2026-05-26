import { TrendingUp, TrendingDown, Minus, Package, AlertTriangle, Weight, XCircle } from 'lucide-react';
import type { KpiSummary } from '@/hooks/use-data-quality';

interface Props {
  data: KpiSummary;
}

const KpiSummaryCards = ({ data }: Props) => {
  const trendIcon = (value: number, invertColor = false) => {
    if (Math.abs(value) < 0.1) return <Minus className="w-4 h-4 text-muted-foreground" />;
    const isUp = value > 0;
    const color = invertColor
      ? (isUp ? 'text-destructive' : 'text-primary')
      : (isUp ? 'text-primary' : 'text-destructive');
    return isUp
      ? <TrendingUp className={`w-4 h-4 ${color}`} />
      : <TrendingDown className={`w-4 h-4 ${color}`} />;
  };

  const trendText = (value: number) => {
    if (Math.abs(value) < 0.1) return '변동 없음';
    return `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
  };

  const cards = [
    {
      label: '총 생산',
      value: data.totalProduced.toLocaleString(),
      unit: '개',
      icon: <Package className="w-5 h-5" />,
      trend: data.trendProduction,
      invertColor: false,
      borderClass: 'border-primary/20 bg-primary/5',
      valueClass: 'text-primary',
      iconBg: 'bg-primary/10',
    },
    {
      label: '총 불량',
      value: data.totalDefects.toLocaleString(),
      unit: '개',
      icon: <XCircle className="w-5 h-5" />,
      trend: null,
      invertColor: false,
      borderClass: 'border-destructive/20 bg-destructive/5',
      valueClass: 'text-destructive',
      iconBg: 'bg-destructive/10',
    },
    {
      label: '불량률',
      value: data.defectRate.toFixed(1),
      unit: '%',
      icon: <AlertTriangle className="w-5 h-5" />,
      trend: data.trendDefectRate,
      invertColor: true, // up = bad for defect rate
      borderClass: 'border-border',
      valueClass: data.defectRate > 5 ? 'text-destructive' : data.defectRate > 2 ? 'text-warning' : 'text-primary',
      iconBg: 'bg-warning/10',
    },
    {
      label: '평균 무게',
      value: data.avgWeight > 0 ? data.avgWeight.toFixed(1) : '-',
      unit: 'g',
      icon: <Weight className="w-5 h-5" />,
      trend: null,
      invertColor: false,
      borderClass: 'border-accent/20 bg-accent/5',
      valueClass: 'text-accent',
      iconBg: 'bg-accent/10',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {cards.map(card => (
        <div key={card.label} className={`card-industrial border ${card.borderClass}`}>
          <div className="flex items-center gap-2 mb-3">
            <div className={`p-1.5 rounded-md ${card.iconBg}`}>
              {card.icon}
            </div>
            <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl font-bold font-mono ${card.valueClass}`}>{card.value}</span>
            <span className="text-sm text-muted-foreground">{card.unit}</span>
          </div>
          {card.trend !== null && (
            <div className="flex items-center gap-1.5 mt-2">
              {trendIcon(card.trend, card.invertColor)}
              <span className="text-xs text-muted-foreground font-mono">
                {trendText(card.trend)}{card.unit === '%' ? 'p' : card.unit}
              </span>
              <span className="text-xs text-muted-foreground">vs 이전 기간</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default KpiSummaryCards;

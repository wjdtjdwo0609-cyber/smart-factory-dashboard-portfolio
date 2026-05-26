import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, ReferenceLine } from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import type { ParetoItem } from '@/hooks/use-data-quality';

interface Props {
  data: ParetoItem[];
}

interface TooltipPayload<T> {
  payload: T;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayload<T>[];
}

const CustomTooltip = ({ active, payload }: ChartTooltipProps<ParetoItem>) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as ParetoItem;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium mb-1">{d.cause}</p>
      <p className="text-accent">건수: <span className="font-mono">{d.count}</span></p>
      <p className="text-warning">누적: <span className="font-mono">{d.cumPercent.toFixed(1)}%</span></p>
    </div>
  );
};

const ParetoChart = ({ data }: Props) => {
  if (data.length === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">불량 원인 데이터가 없습니다.</p>;
  }

  return (
    <div className="space-y-2">
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 10, right: 40, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 14% 20%)" vertical={false} />
          <XAxis
            dataKey="cause"
            tick={{ fill: 'hsl(215 14% 55%)', fontSize: 10 }}
            axisLine={{ stroke: 'hsl(215 14% 25%)' }}
            interval={0}
            angle={-20}
            textAnchor="end"
            height={50}
          />
          <YAxis
            yAxisId="left"
            tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(215 14% 25%)' }}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(215 14% 25%)' }}
            unit="%"
            domain={[0, 100]}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine
            yAxisId="right"
            y={80}
            stroke={CHART_COLORS.warning}
            strokeDasharray="6 3"
            label={{ value: '80%', fill: CHART_COLORS.warning, fontSize: 10, position: 'right' }}
          />
          <Bar yAxisId="left" dataKey="count" fill={CHART_COLORS.accent} radius={[4, 4, 0, 0]} maxBarSize={40} fillOpacity={0.8} />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="cumPercent"
            stroke={CHART_COLORS.warning}
            strokeWidth={2}
            dot={{ fill: CHART_COLORS.warning, r: 3 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="text-[10px] text-muted-foreground text-center">
        80% 기준선: 전체 불량의 80%를 차지하는 핵심 원인 식별
      </p>
    </div>
  );
};

export default ParetoChart;

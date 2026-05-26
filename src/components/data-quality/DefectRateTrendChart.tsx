import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip } from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import type { DailyDefectRate } from '@/hooks/use-data-quality';

interface Props {
  data: DailyDefectRate[];
}

interface TooltipPayload<T> {
  payload: T;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayload<T>[];
  label?: string;
}

const CustomTooltip = ({ active, payload, label }: ChartTooltipProps<DailyDefectRate>) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as DailyDefectRate;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium mb-1">{label}</p>
      <p className="text-primary">양품: <span className="font-mono">{d.good}</span></p>
      <p className="text-destructive">불량: <span className="font-mono">{d.defect}</span></p>
      <p className="text-warning">불량률: <span className="font-mono font-bold">{d.rate.toFixed(1)}%</span></p>
    </div>
  );
};

const DefectRateTrendChart = ({ data }: Props) => {
  if (data.length === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">데이터가 없습니다.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 14% 20%)" />
        <XAxis
          dataKey="date"
          tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
          axisLine={{ stroke: 'hsl(215 14% 25%)' }}
          interval={data.length > 30 ? Math.floor(data.length / 15) : 'preserveStartEnd'}
        />
        <YAxis
          tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
          axisLine={{ stroke: 'hsl(215 14% 25%)' }}
          unit="%"
        />
        <Tooltip content={<CustomTooltip />} />
        <ReferenceLine
          y={5}
          stroke={CHART_COLORS.warning}
          strokeDasharray="6 3"
          label={{ value: '경고 5%', fill: CHART_COLORS.warning, fontSize: 10, position: 'insideTopRight' }}
        />
        <ReferenceLine
          y={2}
          stroke={CHART_COLORS.primary}
          strokeDasharray="3 3"
          label={{ value: '목표 2%', fill: CHART_COLORS.primary, fontSize: 10, position: 'insideTopRight' }}
        />
        <Line
          type="monotone"
          dataKey="rate"
          stroke={CHART_COLORS.destructive}
          strokeWidth={2}
          dot={{ fill: CHART_COLORS.destructive, r: 3 }}
          activeDot={{ r: 5, stroke: CHART_COLORS.destructive, strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
};

export default DefectRateTrendChart;

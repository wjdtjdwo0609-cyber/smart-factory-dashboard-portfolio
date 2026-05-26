import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import type { ProcessStepDefect } from '@/hooks/use-data-quality';

interface Props {
  data: ProcessStepDefect[];
}

interface TooltipPayload<T> {
  payload: T;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayload<T>[];
}

const CustomTooltip = ({ active, payload }: ChartTooltipProps<ProcessStepDefect>) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as ProcessStepDefect;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium mb-1">Step {d.step}: {d.stepName}</p>
      <p className="text-destructive font-mono">{d.count}건</p>
    </div>
  );
};

const ProcessStepDefectChart = ({ data }: Props) => {
  const totalDefects = data.reduce((sum, d) => sum + d.count, 0);

  if (totalDefects === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">공정별 불량 데이터가 없습니다.</p>;
  }

  const maxCount = Math.max(...data.map(d => d.count));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 14% 20%)" vertical={false} />
        <XAxis
          dataKey="stepName"
          tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
          axisLine={{ stroke: 'hsl(215 14% 25%)' }}
        />
        <YAxis
          tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
          axisLine={{ stroke: 'hsl(215 14% 25%)' }}
          allowDecimals={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {data.map((entry) => (
            <Cell
              key={entry.step}
              fill={entry.count === maxCount ? CHART_COLORS.destructive : CHART_COLORS.accent}
              fillOpacity={0.8}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
};

export default ProcessStepDefectChart;

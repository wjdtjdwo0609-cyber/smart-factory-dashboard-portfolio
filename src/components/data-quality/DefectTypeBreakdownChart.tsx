import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import type { DefectTypeBreakdown } from '@/hooks/use-data-quality';

interface Props {
  data: DefectTypeBreakdown[];
}

const COLORS = [CHART_COLORS.destructive, CHART_COLORS.warning];

interface TooltipPayload<T> {
  payload: T;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayload<T>[];
}

interface PieLabelProps {
  cx: number;
  cy: number;
  midAngle: number;
  innerRadius: number;
  outerRadius: number;
  percent: number;
}

const CustomTooltip = ({ active, payload }: ChartTooltipProps<DefectTypeBreakdown>) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium">{d.label}</p>
      <p className="font-mono">{d.count}건</p>
    </div>
  );
};

const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: PieLabelProps) => {
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight="bold">
      {(percent * 100).toFixed(0)}%
    </text>
  );
};

const DefectTypeBreakdownChart = ({ data }: Props) => {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  if (total === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">불량 데이터가 없습니다.</p>;
  }

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={100}
            paddingAngle={3}
            dataKey="count"
            nameKey="label"
            labelLine={false}
            label={renderCustomLabel}
          >
            {data.map((_, index) => (
              <Cell key={index} fill={COLORS[index]} stroke="transparent" />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            formatter={(value: string) => <span className="text-xs text-muted-foreground">{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
      {/* Center text */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ marginBottom: 30 }}>
        <div className="text-center">
          <p className="text-2xl font-bold font-mono text-foreground">{total}</p>
          <p className="text-xs text-muted-foreground">총 불량</p>
        </div>
      </div>
    </div>
  );
};

export default DefectTypeBreakdownChart;

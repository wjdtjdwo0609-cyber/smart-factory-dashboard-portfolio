import { ComposedChart, Line, ReferenceLine, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from 'recharts';
import { CHART_COLORS } from '@/lib/constants';
import type { WeightSpcData } from '@/hooks/use-data-quality';

interface Props {
  data: WeightSpcData;
}

type WeightMeasurement = WeightSpcData['measurements'][number];

interface TooltipPayload<T> {
  payload: T;
}

interface ChartTooltipProps<T> {
  active?: boolean;
  payload?: TooltipPayload<T>[];
}

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: WeightMeasurement;
}

const CustomTooltip = ({ active, payload }: ChartTooltipProps<WeightMeasurement>) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium mb-1">{d.timestamp}</p>
      <p className={d.outOfControl ? 'text-destructive' : 'text-accent'}>
        무게: <span className="font-mono font-bold">{d.weight.toFixed(1)}g</span>
      </p>
      {d.outOfControl && <p className="text-destructive font-bold mt-1">⚠ 관리 한계 초과</p>}
    </div>
  );
};

const CustomDot = (props: DotProps) => {
  const { cx, cy, payload } = props;
  if (cx == null || cy == null || !payload) return null;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={payload.outOfControl ? 5 : 3}
      fill={payload.outOfControl ? CHART_COLORS.destructive : CHART_COLORS.accent}
      stroke={payload.outOfControl ? CHART_COLORS.destructive : 'transparent'}
      strokeWidth={payload.outOfControl ? 2 : 0}
    />
  );
};

const WeightSpcChart = ({ data }: Props) => {
  if (data.measurements.length === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">무게 측정 데이터가 없습니다.</p>;
  }

  const rawMin = Math.min(data.lcl, ...data.measurements.map(m => m.weight));
  const rawMax = Math.max(data.ucl, ...data.measurements.map(m => m.weight));
  const padding = rawMax === rawMin ? 5 : 1;
  const yMin = rawMin - padding;
  const yMax = rawMax + padding;

  return (
    <div className="space-y-2">
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data.measurements} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 14% 20%)" />
          <XAxis
            dataKey="timestamp"
            tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(215 14% 25%)' }}
          />
          <YAxis
            domain={[yMin, yMax]}
            tick={{ fill: 'hsl(215 14% 55%)', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(215 14% 25%)' }}
            unit="g"
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine
            y={data.ucl}
            stroke={CHART_COLORS.destructive}
            strokeDasharray="6 3"
            label={{ value: `UCL ${data.ucl.toFixed(1)}`, fill: CHART_COLORS.destructive, fontSize: 10, position: 'insideTopRight' }}
          />
          <ReferenceLine
            y={data.cl}
            stroke={CHART_COLORS.primary}
            strokeWidth={2}
            label={{ value: `CL ${data.cl.toFixed(1)}`, fill: CHART_COLORS.primary, fontSize: 10, position: 'insideTopRight' }}
          />
          <ReferenceLine
            y={data.lcl}
            stroke={CHART_COLORS.destructive}
            strokeDasharray="6 3"
            label={{ value: `LCL ${data.lcl.toFixed(1)}`, fill: CHART_COLORS.destructive, fontSize: 10, position: 'insideBottomRight' }}
          />
          <Line
            type="monotone"
            dataKey="weight"
            stroke={CHART_COLORS.accent}
            strokeWidth={1.5}
            dot={<CustomDot />}
            activeDot={{ r: 6 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      {/* Legend */}
      <div className="flex items-center justify-center gap-4 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="w-3 h-0.5 bg-primary inline-block" /> CL (평균)
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-0.5 border-t border-dashed border-destructive inline-block" /> UCL / LCL (±3σ)
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-destructive inline-block" /> 이상치
        </span>
      </div>
    </div>
  );
};

export default WeightSpcChart;

/**
 * Last-60s rolling weight trend with range-band overlays.
 */

import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, ReferenceArea } from 'recharts';
import type { LoadCellSample } from '@/hooks/use-loadcell';

interface RangeBand { name: string; min: number; max: number; color: string }

interface Props {
  samples: LoadCellSample[];
  ranges: RangeBand[];
}

export default function LoadCellTrendChart({ samples, ranges }: Props) {
  if (samples.length === 0) {
    return (
      <div className="rounded-lg border border-border/40 bg-secondary/20 h-32 flex items-center justify-center text-xs text-muted-foreground">
        샘플 데이터 수신 대기…
      </div>
    );
  }

  const t0 = new Date(samples[0].ts).getTime();
  const data = samples.map(s => ({
    t: (new Date(s.ts).getTime() - t0) / 1000,
    weight_g: s.weight_g,
  }));

  return (
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
          <XAxis
            dataKey="t"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={{ fontSize: 10 }}
            tickFormatter={(v) => `${v.toFixed(0)}s`}
          />
          <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
          <Tooltip
            contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 11 }}
            formatter={(v: any) => [`${Number(v).toFixed(2)} g`, '무게']}
            labelFormatter={(v: any) => `${Number(v).toFixed(2)} s`}
          />
          {ranges.map(r => (
            <ReferenceArea
              key={r.name}
              y1={r.min}
              y2={r.max}
              fill={r.color}
              fillOpacity={0.08}
              ifOverflow="extendDomain"
              label={{ value: r.name, position: 'insideTopRight', fontSize: 9, fill: r.color }}
            />
          ))}
          <Line
            type="monotone"
            dataKey="weight_g"
            stroke="hsl(var(--accent))"
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

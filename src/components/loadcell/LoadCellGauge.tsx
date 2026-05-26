/**
 * Half-circle weight gauge — pure SVG, no external lib.
 * Shows the live weight, highlights which class window the needle sits in.
 */

import { useMemo } from 'react';

interface RangeBand { name: string; min: number; max: number; color: string }

interface Props {
  weight_g: number;
  ranges: RangeBand[];
  matched?: string | null;
}

const ARC_LEN = 251.3; // approx length of the 80-radius semicircle path

export default function LoadCellGauge({ weight_g, ranges, matched }: Props) {
  const { gmin, gmax } = useMemo(() => {
    if (ranges.length === 0) return { gmin: -10, gmax: 100 };
    const lo = Math.min(...ranges.map(r => r.min));
    const hi = Math.max(...ranges.map(r => r.max));
    const span = hi - lo;
    return { gmin: Math.max(-50, lo - span * 0.5), gmax: hi + span * 0.5 };
  }, [ranges]);

  const frac = (v: number) => {
    const t = (v - gmin) / (gmax - gmin || 1);
    return Math.max(0, Math.min(1, t));
  };

  const needleAngle = -90 + frac(weight_g) * 180;
  const rad = (needleAngle - 90) * Math.PI / 180;
  const cx = 100, cy = 110, len = 70;
  const nx = cx + Math.cos(rad) * len;
  const ny = cy + Math.sin(rad) * len;

  const bands = ranges.map(r => {
    const f0 = frac(r.min);
    const f1 = frac(r.max);
    const startDeg = -180 + f0 * 180;
    const endDeg = -180 + f1 * 180;
    const start = polar(cx, cy, 80, startDeg);
    const end = polar(cx, cy, 80, endDeg);
    const large = endDeg - startDeg <= 180 ? 0 : 1;
    return {
      name: r.name,
      d: `M ${start.x} ${start.y} A 80 80 0 ${large} 1 ${end.x} ${end.y}`,
      color: r.color,
      hit: r.name === matched,
    };
  });

  const fgFrac = frac(weight_g);

  return (
    <svg viewBox="0 0 200 130" className="w-full max-w-md">
      <defs>
        <linearGradient id="lc-gauge-grad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="hsl(217 91% 60%)" />
          <stop offset="50%" stopColor="hsl(142 71% 45%)" />
          <stop offset="100%" stopColor="hsl(0 84% 60%)" />
        </linearGradient>
      </defs>

      {/* background arc */}
      <path d="M20 110 A 80 80 0 0 1 180 110"
        stroke="hsl(var(--secondary))" strokeWidth="14" fill="none" strokeLinecap="round" />

      {/* class bands */}
      {bands.map((b, i) => (
        <path key={i} d={b.d}
          stroke={b.color}
          strokeWidth={b.hit ? 6 : 4}
          fill="none"
          opacity={b.hit ? 1 : 0.55} />
      ))}

      {/* fill arc */}
      <path d="M20 110 A 80 80 0 0 1 180 110"
        stroke="url(#lc-gauge-grad)" strokeWidth="14" fill="none" strokeLinecap="round"
        strokeDasharray={`${fgFrac * ARC_LEN} 999`} />

      {/* needle */}
      <line x1={cx} y1={cy} x2={nx} y2={ny}
        stroke="hsl(var(--foreground))" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" fill="hsl(var(--foreground))" />
    </svg>
  );
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = deg * Math.PI / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

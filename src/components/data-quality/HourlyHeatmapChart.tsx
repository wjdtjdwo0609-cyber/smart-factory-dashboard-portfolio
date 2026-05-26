import { useState } from 'react';
import type { HourlyDefect } from '@/hooks/use-data-quality';

interface Props {
  data: HourlyDefect[];
}

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

const HourlyHeatmapChart = ({ data }: Props) => {
  const [hoveredCell, setHoveredCell] = useState<HourlyDefect | null>(null);

  const maxCount = Math.max(1, ...data.map(d => d.count));

  // Reorganize data into grid: days (Mon-Sun) x hours (0-23)
  const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // Mon to Sun
  const grid = dayOrder.map(day => {
    return Array.from({ length: 24 }, (_, hour) => {
      return data.find(d => d.dayOfWeek === day && d.hour === hour) || { hour, dayOfWeek: day, dayLabel: '', count: 0 };
    });
  });

  const totalDefects = data.reduce((sum, d) => sum + d.count, 0);
  if (totalDefects === 0) {
    return <p className="text-muted-foreground text-center py-12 text-sm">불량 데이터가 없습니다.</p>;
  }

  return (
    <div className="space-y-3">
      {/* Tooltip */}
      <div className="h-5 text-xs text-muted-foreground text-center font-mono">
        {hoveredCell
          ? `${DAY_LABELS[dayOrder.indexOf(hoveredCell.dayOfWeek)]}요일 ${hoveredCell.hour}시 — ${hoveredCell.count}건`
          : '셀에 마우스를 올려보세요'}
      </div>

      {/* Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[500px]">
          {/* Hour labels */}
          <div className="flex ml-8 mb-1">
            {Array.from({ length: 24 }, (_, i) => (
              <div key={i} className="flex-1 text-center text-[9px] text-muted-foreground/60 font-mono">
                {i % 3 === 0 ? i : ''}
              </div>
            ))}
          </div>

          {/* Rows */}
          {grid.map((row, dayIdx) => (
            <div key={dayIdx} className="flex items-center gap-1 mb-[2px]">
              <span className="w-7 text-right text-[10px] text-muted-foreground font-medium shrink-0">
                {DAY_LABELS[dayIdx]}
              </span>
              <div className="flex flex-1 gap-[2px]">
                {row.map((cell, hourIdx) => {
                  const intensity = cell.count / maxCount;
                  return (
                    <div
                      key={hourIdx}
                      className="flex-1 aspect-square rounded-[2px] cursor-pointer transition-all hover:ring-1 hover:ring-foreground/30"
                      style={{
                        backgroundColor: cell.count === 0
                          ? 'hsl(215 14% 15%)'
                          : `hsl(0 72% ${55 - intensity * 25}% / ${0.3 + intensity * 0.7})`,
                      }}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
        <span>적음</span>
        <div className="flex gap-[2px]">
          {[0, 0.25, 0.5, 0.75, 1].map(intensity => (
            <div
              key={intensity}
              className="w-3 h-3 rounded-[2px]"
              style={{
                backgroundColor: intensity === 0
                  ? 'hsl(215 14% 15%)'
                  : `hsl(0 72% ${55 - intensity * 25}% / ${0.3 + intensity * 0.7})`,
              }}
            />
          ))}
        </div>
        <span>많음</span>
      </div>
    </div>
  );
};

export default HourlyHeatmapChart;

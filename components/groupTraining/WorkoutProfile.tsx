import React, { useMemo } from 'react';
import type { WorkoutPlan } from '../../utils/parsers/tpWorkoutParser';
import { stepIntensityColor } from '../../utils/groupGameMetrics';

export const WorkoutProfile: React.FC<{
  plan: WorkoutPlan;
  height?: number;
  progressSec?: number;
  className?: string;
}> = ({ plan, height = 72, progressSec, className }) => {
  const bars = useMemo(() => {
    const total = Math.max(1, plan.totalDurationSec);
    let t = 0;
    const peak = Math.max(
      0.4,
      ...plan.steps.map((step) => step.powerPctEnd ?? step.powerPct ?? step.hrPct ?? 0.5)
    );
    return plan.steps.map((step) => {
      const start = t;
      t += step.durationSec;
      const pct = step.powerPctEnd ?? step.powerPct ?? step.hrPct ?? 0.45;
      const h = Math.max(6, (pct / peak) * (height - 8));
      return {
        id: step.id,
        x: (start / total) * 640,
        w: Math.max(1.2, (step.durationSec / total) * 640 - 1),
        h,
        color: stepIntensityColor(step.powerPct ?? pct),
      };
    });
  }, [plan, height]);

  const markerX = progressSec != null && plan.totalDurationSec > 0
    ? Math.max(0, Math.min(640, (progressSec / plan.totalDurationSec) * 640))
    : null;

  return (
    <div className={className}>
      <svg viewBox={`0 0 640 ${height}`} className="block h-auto w-full" preserveAspectRatio="none" role="img" aria-label={plan.name}>
        {bars.map((bar) => (
          <rect
            key={bar.id}
            x={bar.x}
            y={height - bar.h}
            width={bar.w}
            height={bar.h}
            fill={bar.color}
            opacity={0.9}
          />
        ))}
        {markerX != null && (
          <line x1={markerX} x2={markerX} y1={2} y2={height} stroke="#161616" strokeWidth="3" />
        )}
      </svg>
    </div>
  );
};

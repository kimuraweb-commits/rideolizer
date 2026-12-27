import React, { useMemo } from 'react';
import { TrainingZone } from '../../types';

interface ZoneMeterBarProps {
  label: string;
  unit: string;
  value: number | undefined;
  zones: TrainingZone[];
  mode: 'power' | 'hr';
  compact?: boolean;
}

const ZONE_COLORS = ['#64748b', '#10b981', '#3b82f6', '#eab308', '#f43f5e'];

function zoneRange(z: TrainingZone, mode: 'power' | 'hr'): [number, number] {
  return mode === 'power' ? z.powerRange : z.hrRange;
}

export const ZoneMeterBar: React.FC<ZoneMeterBarProps> = ({ label, unit, value, zones, mode, compact = false }) => {
  const { segments, markerPct, activeZone, maxVal } = useMemo(() => {
    if (!zones.length) {
      return { segments: [] as { id: string; pct: number; color: string; name: string }[], markerPct: 0, activeZone: null as TrainingZone | null, maxVal: 1 };
    }
    const max = Math.max(...zones.map((z) => zoneRange(z, mode)[1]), 1);
    const segs = zones.map((z, i) => {
      const [lo, hi] = zoneRange(z, mode);
      const width = Math.max(0, hi - lo);
      return {
        id: z.id,
        pct: (width / max) * 100,
        color: ZONE_COLORS[i] || '#94a3b8',
        name: z.id,
        lo,
        hi,
      };
    });
    const v = value ?? 0;
    const active = zones.find((z) => {
      const [lo, hi] = zoneRange(z, mode);
      return v >= lo && v <= hi;
    }) || (v > zoneRange(zones[zones.length - 1], mode)[1] ? zones[zones.length - 1] : zones[0]);
    const marker = Math.min(100, Math.max(0, (v / max) * 100));
    return { segments: segs, markerPct: marker, activeZone: active, maxVal: max };
  }, [zones, value, mode]);

  return (
    <div className={compact ? 'space-y-0.5' : 'space-y-1.5'}>
      <div className={`flex items-baseline justify-between ${compact ? 'text-[10px]' : 'text-xs'}`}>
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-100">
          {value != null ? Math.round(value) : '—'} {unit}
          {activeZone && (
            <span className="ml-2 text-[10px] uppercase tracking-wide text-slate-400">
              {activeZone.id}
            </span>
          )}
        </span>
      </div>
      <div className={`relative ${compact ? 'h-2.5' : 'h-4'} rounded-full overflow-hidden flex border border-slate-700/80 bg-slate-950`}>
        {segments.map((s) => (
          <div
            key={s.id}
            className="h-full"
            style={{ width: `${s.pct}%`, backgroundColor: s.color, opacity: 0.85 }}
            title={`${s.name}`}
          />
        ))}
        {value != null && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
            style={{ left: `calc(${markerPct}% - 1px)` }}
          />
        )}
      </div>
      {!compact && (
        <div className="flex text-[9px] text-slate-500 justify-between px-0.5">
          <span>0</span>
          <span>{Math.round(maxVal)}</span>
        </div>
      )}
    </div>
  );
};

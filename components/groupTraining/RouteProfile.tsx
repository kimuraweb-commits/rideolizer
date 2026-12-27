import React, { useMemo } from 'react';
import type { GpxRoute } from '../../utils/parsers/gpxRouteParser';
import { surfaceAt } from '../../utils/routeSurface';

type Marker = { id: string; label: string; distanceM: number; color: string };

function profileY(route: GpxRoute, distM: number, height: number, flat: boolean): number {
  if (flat) return height - 16;
  const min = route.minEleM;
  const span = Math.max(20, route.maxEleM - route.minEleM);
  const pts = route.points;
  if (pts.length < 2) return height - 6;
  const d = Math.max(0, Math.min(route.distanceM, distM));
  let i = 1;
  while (i < pts.length && pts[i].distM < d) i += 1;
  const b = pts[Math.min(i, pts.length - 1)];
  const a = pts[Math.max(0, i - 1)];
  const spanD = b.distM - a.distM;
  const ele = spanD <= 0 ? b.eleM : a.eleM + ((d - a.distM) / spanD) * (b.eleM - a.eleM);
  return height - 6 - ((ele - min) / span) * (height - 14);
}

function bandPath(route: GpxRoute, startM: number, endM: number, height: number, flat: boolean, width: number): string {
  const w = width;
  const h = height;
  const x0 = (startM / route.distanceM) * w;
  const x1 = (endM / route.distanceM) * w;
  const coords: string[] = [`${x0.toFixed(1)},${profileY(route, startM, h, flat).toFixed(1)}`];
  const step = Math.max(20, route.distanceM / 280);
  for (let dist = startM + step; dist < endM; dist += step) {
    const x = (dist / route.distanceM) * w;
    coords.push(`${x.toFixed(1)},${profileY(route, dist, h, flat).toFixed(1)}`);
  }
  coords.push(`${x1.toFixed(1)},${profileY(route, endM, h, flat).toFixed(1)}`);
  return `M${x0.toFixed(1)},${h} L${coords.join(' L')} L${x1.toFixed(1)},${h} Z`;
}

export const RouteProfile: React.FC<{
  route: GpxRoute;
  markers?: Marker[];
  height?: number;
  className?: string;
  flat?: boolean;
}> = ({ route, markers = [], height = 72, className, flat = false }) => {
  const path = useMemo(() => {
    const pts = route.points;
    if (pts.length < 2) return '';
    const w = 640;
    const h = height;
    if (flat) return `M0,${h} L0,${h - 16} L${w},${h - 16} L${w},${h} Z`;
    const min = route.minEleM;
    const span = Math.max(20, route.maxEleM - route.minEleM);
    const step = Math.max(1, Math.floor(pts.length / 280));
    const coords: string[] = [];
    for (let i = 0; i < pts.length; i += step) {
      const x = (pts[i].distM / route.distanceM) * w;
      const y = h - 6 - ((pts[i].eleM - min) / span) * (h - 14);
      coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const last = pts[pts.length - 1];
    coords.push(`${w},${(h - 6 - ((last.eleM - min) / span) * (h - 14)).toFixed(1)}`);
    return `M0,${h} L${coords.join(' L')} L${w},${h} Z`;
  }, [route, height, flat]);

  const bands = useMemo(() => {
    if ((!route.gravelSectors?.length && !route.cobbleSectors?.length && route.defaultSurface !== 'gravel') || route.distanceM <= 0) return null;
    const edges = [0, route.distanceM];
    [...(route.gravelSectors || []), ...(route.cobbleSectors || [])].forEach((sector) => {
      edges.push(Math.max(0, sector.startM), Math.min(route.distanceM, sector.endM));
    });
    const sorted = [...new Set(edges.map((value) => Math.round(value)))].sort((a, b) => a - b);
    return sorted.slice(0, -1).map((startM, index) => {
      const endM = sorted[index + 1];
      const kind = surfaceAt(route, (startM + endM) / 2);
      return {
        key: `${startM}-${endM}`,
        kind,
        d: bandPath(route, startM, endM, height, flat, 640),
      };
    });
  }, [route, height, flat]);

  return (
    <div className={className}>
      <svg viewBox={`0 0 640 ${height}`} className="w-full h-auto block" preserveAspectRatio="none" role="img" aria-label={route.name}>
        {bands ? (
          bands.map((band) => (
            <path
              key={band.key}
              d={band.d}
              fill={band.kind === 'cobble' ? '#8a7d6b' : band.kind === 'gravel' ? '#c9c3b4' : '#f6c945'}
              stroke="none"
            />
          ))
        ) : (
          <path d={path} fill="#f6c945" stroke="#161616" strokeWidth="2" />
        )}
        {bands && <path d={path} fill="none" stroke="#161616" strokeWidth="2" />}
        {markers.map((m) => {
          const x = Math.max(0, Math.min(640, (m.distanceM / route.distanceM) * 640));
          return (
            <g key={m.id}>
              <line x1={x} x2={x} y1={4} y2={height - 2} stroke="#161616" strokeWidth="4" />
              <line x1={x} x2={x} y1={4} y2={height - 2} stroke={m.color} strokeWidth="2" />
              <circle cx={x} cy={8} r="4.5" fill="#161616" />
              <circle cx={x} cy={8} r="3" fill={m.color} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

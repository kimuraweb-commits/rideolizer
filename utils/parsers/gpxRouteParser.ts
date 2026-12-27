/**
 * GPX útvonal a csoportos pályamenethez.
 * Távolság, magasság és simított meredekség a vizuális emelkedőhöz és a sebességbecsléshez.
 */

export type GpxRoutePoint = {
  distM: number;
  eleM: number;
  lat: number;
  lon: number;
};

export type GpxRouteGravelSector = {
  startM: number;
  endM: number;
};

export type GpxRoute = {
  id: string;
  name: string;
  sourceFileName: string;
  distanceM: number;
  elevationGainM: number;
  minEleM: number;
  maxEleM: number;
  points: GpxRoutePoint[];
  world?: string;
  gravelSectors?: GpxRouteGravelSector[];
  cobbleSectors?: GpxRouteGravelSector[];
  defaultSurface?: 'paved' | 'gravel' | 'cobble';
};

const EARTH_M = 6371000;

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = p2 - p1;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return EARTH_M * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function tagText(block: string, tag: string): string | undefined {
  const m = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m?.[1]?.replace(/<[^>]+>/g, '').trim() || undefined;
}

function attr(block: string, name: string): number | undefined {
  const m = block.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]+)"`, 'i'))
    || block.match(new RegExp(`\\b${name}\\s*=\\s*'([^']+)'`, 'i'));
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : undefined;
}

/** Nyers GPX pontok: trkpt, ha nincs, rtept. */
export function parseGpxPoints(xml: string): { lat: number; lon: number; ele: number }[] {
  const re = /<(trkpt|rtept)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  const raw: { lat: number; lon: number; ele: number | null }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const lat = attr(m[2], 'lat');
    const lon = attr(m[2], 'lon');
    if (lat == null || lon == null) continue;
    const eleRaw = tagText(m[3], 'ele');
    const ele = eleRaw != null ? Number(eleRaw) : null;
    raw.push({ lat, lon, ele: ele != null && Number.isFinite(ele) ? ele : null });
  }
  if (raw.length < 2) return [];

  let lastEle = raw.find((p) => p.ele != null)?.ele ?? 0;
  return raw.map((p) => {
    if (p.ele != null) lastEle = p.ele;
    return { lat: p.lat, lon: p.lon, ele: lastEle };
  });
}

function smoothElevation(eles: number[], window = 1): number[] {
  return eles.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let k = i - window; k <= i + window; k++) {
      if (k < 0 || k >= eles.length) continue;
      sum += eles[k];
      n += 1;
    }
    return sum / n;
  });
}

export function parseGpxRoute(xml: string, sourceFileName: string, id?: string): GpxRoute {
  const pts = parseGpxPoints(xml);
  if (pts.length < 2) throw new Error('A GPX fájlban nincs elég útvonalpont.');

  const trkName = xml.match(/<trk\b[\s\S]*?<name>([\s\S]*?)<\/name>/i)?.[1]?.replace(/<[^>]+>/g, '').trim();
  const name = trkName || tagText(xml, 'name') || sourceFileName.replace(/\.gpx$/i, '');
  const eles = smoothElevation(pts.map((p) => p.ele));
  const points: GpxRoutePoint[] = [];
  let dist = 0;
  let gain = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const step = haversineM(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
      dist += step;
      const rise = eles[i] - eles[i - 1];
      if (rise > 0.4) gain += rise;
    }
    points.push({ distM: dist, eleM: eles[i], lat: pts[i].lat, lon: pts[i].lon });
  }

  const minEleM = Math.min(...eles);
  const maxEleM = Math.max(...eles);
  return {
    id: id || `route_${Date.now().toString(36)}`,
    name,
    sourceFileName,
    distanceM: dist,
    elevationGainM: gain,
    minEleM,
    maxEleM,
    points,
  };
}

function pointIndexAt(route: GpxRoute, distM: number): number {
  const d = Math.max(0, Math.min(route.distanceM, distM));
  let lo = 0;
  let hi = route.points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (route.points[mid].distM < d) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function elevationAt(route: GpxRoute, distM: number): number {
  const i = pointIndexAt(route, distM);
  const b = route.points[i];
  const a = route.points[Math.max(0, i - 1)];
  const span = b.distM - a.distM;
  if (span <= 0) return b.eleM;
  const t = (Math.max(0, Math.min(route.distanceM, distM)) - a.distM) / span;
  return a.eleM + (b.eleM - a.eleM) * t;
}

/** Meredekség % egy kb. 80 m-es ablakon, hogy a Komoot zaj ne ugráljon. */
export function gradeAt(route: GpxRoute, distM: number, windowM = 80): number {
  const half = windowM / 2;
  const a = Math.max(0, distM - half);
  const b = Math.min(route.distanceM, distM + half);
  const span = b - a;
  if (span < 4) return 0;
  return ((elevationAt(route, b) - elevationAt(route, a)) / span) * 100;
}

export function formatKm(meters: number): string {
  return `${(meters / 1000).toFixed(meters >= 10000 ? 1 : 2)} km`;
}

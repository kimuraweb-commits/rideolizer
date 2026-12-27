import { parseGpxRoute, type GpxRoute } from '../utils/parsers/gpxRouteParser';
import { gpxFromRoute } from '../utils/routeGpx';
import { withRouteSurfaces } from '../utils/routeSurface';
import { withRouteWorld } from '../utils/worldRoute';
import { authService } from './authService';

const LOCAL_KEY = 'velonizer_group_routes_v1';
const HIDDEN_KEY = 'velonizer_group_routes_hidden_v1';
const PENDING_KEY = 'rideolizer_group_routes_pending_v1';

export type BuiltinRouteDef = {
  id: string;
  name: string;
  url: string;
  fileName: string;
  world: string;
};

export const BUILTIN_ROUTE: BuiltinRouteDef = {
  id: 'builtin-matra-kozep',
  name: 'Mátra Maraton középtáv',
  url: '/group-routes/matra-maraton-kozep.gpx',
  fileName: 'matra-maraton-kozep.gpx',
  world: 'forest',
};

export const BUILTIN_ROUTES: BuiltinRouteDef[] = [
  BUILTIN_ROUTE,
  {
    id: 'builtin-strade-medio',
    name: 'Strade Medio',
    url: '/group-routes/strade-medio.gpx',
    fileName: 'strade-medio.gpx',
    world: 'tuscan',
  },
  {
    id: 'builtin-strade-full',
    name: 'Strade Full',
    url: '/group-routes/strade-full.gpx',
    fileName: 'strade-full.gpx',
    world: 'tuscan',
  },
  {
    id: 'builtin-prc-70',
    name: 'Paris–Roubaix 70 km',
    url: '/group-routes/prc26-70km.gpx',
    fileName: 'prc26-70km.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-prc-145',
    name: 'Paris–Roubaix 145 km',
    url: '/group-routes/prc26-145km.gpx',
    fileName: 'prc26-145km.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-rvv-blue',
    name: 'Ronde van Vlaanderen kék kör',
    url: '/group-routes/rvv-blue.gpx',
    fileName: 'rvv-blue.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-rvv-red',
    name: 'Ronde van Vlaanderen piros kör',
    url: '/group-routes/rvv-red.gpx',
    fileName: 'rvv-red.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-eddy-merckx',
    name: 'Eddy Merckx útvonal',
    url: '/group-routes/eddy-merckx.gpx',
    fileName: 'eddy-merckx.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-gw-fields',
    name: 'Gent–Wevelgem Flanders Fields',
    url: '/group-routes/gw-flanders-fields.gpx',
    fileName: 'gw-flanders-fields.gpx',
    world: 'classics',
  },
  {
    id: 'builtin-gw-gravel',
    name: 'Gravel Gent–Wevelgem',
    url: '/group-routes/gw-gravel.gpx',
    fileName: 'gw-gravel.gpx',
    world: 'classics',
  },
];

export function isBuiltinRouteId(id: string | null | undefined): boolean {
  return BUILTIN_ROUTES.some((route) => route.id === id);
}

export const BUILTIN_WORKOUT = {
  name: '1p 330, 9p 200w, 10p 140w',
  url: '/group-workouts/1p330-9p200.fit',
  fileName: '1p330-9p200.fit',
};

function apiBase(): string {
  try {
    const viteEnv = (import.meta as any)?.env;
    const fromEnv = viteEnv?.VITE_API_BASE_URL as string | undefined;
    if (fromEnv) return fromEnv.replace(/\/$/, '');
  } catch { /* */ }
  if (typeof window !== 'undefined') return '';
  return 'http://localhost:3002';
}

function authHeaders(): HeadersInit {
  const token = authService.getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function loadUploaded(): GpxRoute[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUploaded(routes: GpxRoute[]): void {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(routes.slice(0, 100)));
}

function loadPending(): Array<GpxRoute & { gpx?: string }> {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePending(routes: Array<GpxRoute & { gpx?: string }>): void {
  localStorage.setItem(PENDING_KEY, JSON.stringify(routes.slice(0, 100)));
}

function parseStoredGpx(id: string, name: string, gpx: string, world?: string | null): GpxRoute {
  return withRouteWorld(parseGpxRoute(gpx, `${name}.gpx`, id), world);
}

async function fetchServerRoutes(): Promise<GpxRoute[] | null> {
  try {
    const res = await fetch(`${apiBase()}/api/group-routes`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows)) return null;
    return rows.map((row: { id: string; name: string; gpx: string; world?: string | null }) => parseStoredGpx(row.id, row.name, row.gpx, row.world));
  } catch {
    return null;
  }
}

async function saveServerRoute(route: GpxRoute, gpx: string): Promise<GpxRoute | null> {
  try {
    const res = await fetch(`${apiBase()}/api/group-routes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id: route.id, name: route.name, gpx, world: route.world || null }),
    });
    if (!res.ok) return null;
    const saved = await res.json();
    return parseStoredGpx(saved.id, saved.name, saved.gpx, saved.world);
  } catch {
    return null;
  }
}

async function syncPending(serverRoutes: GpxRoute[]): Promise<GpxRoute[]> {
  const known = new Set(serverRoutes.map((route) => route.id));
  const merged = [...serverRoutes];
  const left: Array<GpxRoute & { gpx?: string }> = [];
  const pending: Array<GpxRoute & { gpx?: string }> = [
    ...loadPending(),
    ...loadUploaded().map((route) => withRouteWorld(route, route.world)).filter((route) => !known.has(route.id) && !isBuiltinRouteId(route.id) && !localStorage.getItem('rideolizer_group_routes_synced_v1')),
  ];
  for (const route of pending) {
    if (known.has(route.id) || isBuiltinRouteId(route.id)) continue;
    const xml = typeof route.gpx === 'string' && route.gpx ? route.gpx : gpxFromRoute(route);
    const saved = await saveServerRoute(route, xml);
    if (saved) {
      merged.unshift(saved);
      known.add(saved.id);
    } else {
      left.push(route);
      merged.unshift(route);
    }
  }
  savePending(left);
  localStorage.setItem('rideolizer_group_routes_synced_v1', '1');
  return merged;
}

export async function listUploadedRoutes(): Promise<GpxRoute[]> {
  const server = await fetchServerRoutes();
  if (!server) return loadUploaded().map((route) => withRouteWorld(route, route.world));
  const merged = await syncPending(server);
  saveUploaded(merged);
  return merged;
}

async function loadBuiltinDef(def: BuiltinRouteDef): Promise<GpxRoute> {
  const res = await fetch(def.url);
  if (!res.ok) throw new Error(`A(z) ${def.name} útvonal nem tölthető be.`);
  const xml = await res.text();
  const parsed = parseGpxRoute(xml, def.fileName, def.id);
  return withRouteSurfaces(withRouteWorld({ ...parsed, name: def.name }, def.world));
}

export async function loadBuiltinRoute(): Promise<GpxRoute> {
  return loadBuiltinDef(BUILTIN_ROUTE);
}

export async function loadBuiltinRoutes(): Promise<GpxRoute[]> {
  return Promise.all(BUILTIN_ROUTES.map((def) => loadBuiltinDef(def)));
}

export async function loadBuiltinRouteById(id: string): Promise<GpxRoute | null> {
  const def = BUILTIN_ROUTES.find((route) => route.id === id);
  return def ? loadBuiltinDef(def) : null;
}

export async function importGpxFile(file: File, world?: string): Promise<GpxRoute> {
  const xml = await file.text();
  const route = withRouteWorld(parseGpxRoute(xml, file.name), world);
  const saved = await saveServerRoute(route, xml);
  const nextRoute = saved || route;
  if (!saved) savePending([{ ...route, gpx: xml }, ...loadPending().filter((item) => item.id !== route.id)]);
  const next = [nextRoute, ...loadUploaded().filter((item) => item.id !== nextRoute.id && item.sourceFileName !== file.name)];
  saveUploaded(next);
  return nextRoute;
}

export async function deleteUploadedRoute(id: string): Promise<void> {
  try {
    await fetch(`${apiBase()}/api/group-routes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
  } catch { /* helyi példányt akkor is töröljük */ }
  saveUploaded(loadUploaded().filter((route) => route.id !== id));
  savePending(loadPending().filter((route) => route.id !== id));
}

export function listHiddenRouteIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function hideRoute(id: string): Promise<void> {
  const next = [...new Set([...listHiddenRouteIds(), id])];
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
  await deleteUploadedRoute(id);
}

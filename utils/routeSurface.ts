import type { GpxRoute } from './parsers/gpxRouteParser';

export type RouteSurfaceKind = 'paved' | 'gravel' | 'cobble';

export type RouteGravelSector = {
  startM: number;
  endM: number;
};

type SurfaceSpec = {
  officialDistanceM: number;
  defaultKind?: RouteSurfaceKind;
  gravelKm?: Array<[number, number]>;
  cobbleKm?: Array<[number, number]>;
};

const STRADE_MEDIO: SurfaceSpec = {
  officialDistanceM: 87000,
  gravelKm: [
    [20.5, 22.6],
    [27.6, 33.4],
    [39.8, 47.8],
    [63.5, 65.7],
    [69.3, 71.7],
    [74.3, 75.4],
  ],
};

const STRADE_FULL: SurfaceSpec = {
  officialDistanceM: 137530,
  gravelKm: [
    [20.47, 22.42],
    [27.66, 33.46],
    [39.73, 44.17],
    [50.38, 56.73],
    [58.66, 67.95],
    [69.52, 78.80],
    [101.75, 102.87],
    [112.86, 113.87],
    [117.73, 120.10],
    [123.86, 124.96],
  ],
};

/** Cycling in Flanders kilométerjelei: a hegy eleje és a megadott hossz. */
const RVV_BLUE: SurfaceSpec = {
  officialDistanceM: 80300,
  cobbleKm: [
    [11.0, 13.11],
    [17.0, 17.35],
    [23.0, 23.55],
    [31.0, 31.53],
    [45.0, 45.75],
  ],
};

const RVV_RED: SurfaceSpec = {
  officialDistanceM: 115430,
  cobbleKm: [
    [52.0, 52.91],
    [57.0, 58.05],
    [93.0, 94.83],
    [110.0, 111.23],
  ],
};

const EDDY_MERCKX: SurfaceSpec = {
  officialDistanceM: 56130,
  cobbleKm: [
    [22.0, 24.11],
    [27.0, 27.5],
    [29.0, 29.35],
  ],
};

const GW_FIELDS: SurfaceSpec = {
  officialDistanceM: 84000,
  cobbleKm: [
    [73.0, 73.55],
    [75.0, 75.73],
  ],
};

const GW_GRAVEL: SurfaceSpec = {
  officialDistanceM: 91000,
  defaultKind: 'gravel',
  cobbleKm: [
    [45.0, 45.73],
  ],
};

const SURFACE_BY_ID: Record<string, SurfaceSpec> = {
  'builtin-strade-medio': STRADE_MEDIO,
  'builtin-strade-full': STRADE_FULL,
  'builtin-rvv-blue': RVV_BLUE,
  'builtin-rvv-red': RVV_RED,
  'builtin-eddy-merckx': EDDY_MERCKX,
  'builtin-gw-fields': GW_FIELDS,
  'builtin-gw-gravel': GW_GRAVEL,
};

function scaledSectors(distanceM: number, officialDistanceM: number, ranges: Array<[number, number]> | undefined): RouteGravelSector[] {
  if (!ranges?.length || distanceM <= 0) return [];
  const scale = distanceM / officialDistanceM;
  return ranges.map(([startKm, endKm]) => ({
    startM: startKm * 1000 * scale,
    endM: endKm * 1000 * scale,
  }));
}

export function gravelSectorsForRoute(routeId: string, distanceM: number): RouteGravelSector[] {
  const spec = SURFACE_BY_ID[routeId];
  if (!spec) return [];
  return scaledSectors(distanceM, spec.officialDistanceM, spec.gravelKm);
}

export function cobbleSectorsForRoute(routeId: string, distanceM: number): RouteGravelSector[] {
  const spec = SURFACE_BY_ID[routeId];
  if (!spec) return [];
  return scaledSectors(distanceM, spec.officialDistanceM, spec.cobbleKm);
}

export function withRouteSurfaces(route: GpxRoute): GpxRoute {
  const spec = SURFACE_BY_ID[route.id];
  if (!spec) return route;
  const gravelSectors = scaledSectors(route.distanceM, spec.officialDistanceM, spec.gravelKm);
  const cobbleSectors = scaledSectors(route.distanceM, spec.officialDistanceM, spec.cobbleKm);
  const defaultSurface = spec.defaultKind && spec.defaultKind !== 'paved' ? spec.defaultKind : undefined;
  if (!gravelSectors.length && !cobbleSectors.length && !defaultSurface) return route;
  return {
    ...route,
    ...(gravelSectors.length ? { gravelSectors } : {}),
    ...(cobbleSectors.length ? { cobbleSectors } : {}),
    ...(defaultSurface ? { defaultSurface } : {}),
  };
}

function inSectors(sectors: RouteGravelSector[] | undefined, distM: number): boolean {
  return Boolean(sectors?.some((sector) => distM >= sector.startM && distM < sector.endM));
}

export function surfaceAt(route: GpxRoute | null | undefined, distM: number): RouteSurfaceKind {
  if (!route) return 'paved';
  const d = Math.max(0, Math.min(route.distanceM, distM));
  if (inSectors(route.cobbleSectors, d)) return 'cobble';
  if (inSectors(route.gravelSectors, d)) return 'gravel';
  return route.defaultSurface || 'paved';
}

export function surfaceLabel(route: GpxRoute | null | undefined, distM: number): string | null {
  if (!routeHasSurfaces(route)) return null;
  const kind = surfaceAt(route, distM);
  if (kind === 'cobble') return 'Macskakő';
  if (kind === 'gravel') return route?.id.startsWith('builtin-strade') ? 'Strade bianche' : 'Murva';
  return 'Beton';
}

export function routeHasSurfaces(route: GpxRoute | null | undefined): boolean {
  return Boolean(route?.gravelSectors?.length || route?.cobbleSectors?.length || (route?.defaultSurface && route.defaultSurface !== 'paved'));
}

export function routeSurfaceLegend(route: GpxRoute | null | undefined): string | null {
  if (!routeHasSurfaces(route) || !route) return null;
  if (route.cobbleSectors?.length && route.defaultSurface === 'gravel') return 'Szürke: murva · Barna: macskakő';
  if (route.cobbleSectors?.length) return 'Sárga: beton · Barna: macskakő';
  return 'Sárga: beton · Szürke: strade bianche';
}

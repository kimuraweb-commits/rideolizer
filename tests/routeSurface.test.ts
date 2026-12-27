import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseGpxRoute } from '../utils/parsers/gpxRouteParser.ts';
import { inferRouteWorld, withRouteWorld } from '../utils/worldRoute.ts';
import { surfaceAt, surfaceLabel, withRouteSurfaces } from '../utils/routeSurface.ts';

const dir = dirname(fileURLToPath(import.meta.url));

function loadBuiltin(fileName: string, id: string, name: string) {
  const xml = readFileSync(join(dir, '../public/group-routes', fileName), 'utf8');
  const parsed = parseGpxRoute(xml, fileName, id);
  return withRouteSurfaces(withRouteWorld({ ...parsed, name }, 'tuscan'));
}

describe('strade builtin routes', () => {
  it('loads Strade Medio with paved start and official gravel sectors', () => {
    const route = loadBuiltin('strade-medio.gpx', 'builtin-strade-medio', 'Strade Medio');
    assert.equal(route.name, 'Strade Medio');
    assert.ok(route.distanceM > 85000 && route.distanceM < 89000);
    assert.equal(route.gravelSectors?.length, 6);
    assert.equal(inferRouteWorld(route), 'tuscan');
    assert.equal(surfaceAt(route, 1000), 'paved');
    assert.equal(surfaceLabel(route, 1000), 'Beton');
    const first = route.gravelSectors![0];
    assert.equal(surfaceAt(route, (first.startM + first.endM) / 2), 'gravel');
    assert.equal(surfaceLabel(route, (first.startM + first.endM) / 2), 'Strade bianche');
    assert.equal(surfaceAt(route, first.endM + 200), 'paved');
  });

  it('loads Strade Full with ten gravel sectors on the track', () => {
    const route = loadBuiltin('strade-full.gpx', 'builtin-strade-full', 'Strade Full');
    assert.equal(route.name, 'Strade Full');
    assert.ok(route.distanceM > 135000 && route.distanceM < 140000);
    assert.equal(route.gravelSectors?.length, 10);
    assert.equal(surfaceAt(route, 5000), 'paved');
    assert.equal(surfaceAt(route, 21000), 'gravel');
    assert.equal(surfaceAt(route, 30000), 'gravel');
    assert.equal(surfaceAt(route, 90000), 'paved');
    assert.equal(surfaceAt(route, 102200), 'gravel');
    assert.equal(surfaceAt(route, 124200), 'gravel');
  });
});

describe('classics builtin surfaces', () => {
  it('marks the Oude Kwaremont cobbles on the blue Flanders loop', () => {
    const xml = readFileSync(join(dir, '../public/group-routes/rvv-blue.gpx'), 'utf8');
    const parsed = parseGpxRoute(xml, 'rvv-blue.gpx', 'builtin-rvv-blue');
    const route = withRouteSurfaces(withRouteWorld({ ...parsed, name: 'Ronde van Vlaanderen kék kör' }, 'classics'));
    assert.equal(inferRouteWorld(route), 'classics');
    assert.ok(route.distanceM > 79000 && route.distanceM < 82000);
    assert.equal(route.cobbleSectors?.length, 5);
    assert.equal(surfaceAt(route, 2000), 'paved');
    const kwaremont = route.cobbleSectors![0];
    assert.equal(surfaceAt(route, (kwaremont.startM + kwaremont.endM) / 2), 'cobble');
    assert.equal(surfaceLabel(route, (kwaremont.startM + kwaremont.endM) / 2), 'Macskakő');
  });

  it('keeps the gravel Gent-Wevelgem route on gravel outside the Kemmelberg cobbles', () => {
    const xml = readFileSync(join(dir, '../public/group-routes/gw-gravel.gpx'), 'utf8');
    const parsed = parseGpxRoute(xml, 'gw-gravel.gpx', 'builtin-gw-gravel');
    const route = withRouteSurfaces(withRouteWorld({ ...parsed, name: 'Gravel Gent–Wevelgem' }, 'classics'));
    assert.equal(surfaceAt(route, 1000), 'gravel');
    const kemmel = route.cobbleSectors![0];
    assert.equal(surfaceAt(route, (kemmel.startM + kemmel.endM) / 2), 'cobble');
    assert.equal(surfaceLabel(route, 1000), 'Murva');
  });
});

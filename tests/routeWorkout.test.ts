import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { gradeAt, parseGpxRoute } from '../utils/parsers/gpxRouteParser.ts';
import { fitBufferHasAbsolutePower, parseFitWorkout } from '../utils/parsers/fitWorkoutParser.ts';
import { estimateSpeedKmh } from '../utils/routeRide.ts';
import { resolveStepTargetWatt } from '../utils/parsers/tpWorkoutParser.ts';

const dir = dirname(fileURLToPath(import.meta.url));

const SAMPLE_GPX = `<?xml version="1.0"?>
<gpx><trk><name>Teszt domb</name><trkseg>
<trkpt lat="47.0" lon="19.0"><ele>100</ele></trkpt>
<trkpt lat="47.001" lon="19.0"><ele>110</ele></trkpt>
<trkpt lat="47.002" lon="19.0"><ele>120</ele></trkpt>
</trkseg></trk></gpx>`;

describe('gpxRouteParser', () => {
  it('builds distance and a positive grade', () => {
    const route = parseGpxRoute(SAMPLE_GPX, 'teszt.gpx', 't1');
    assert.equal(route.name, 'Teszt domb');
    assert.ok(route.distanceM > 200);
    assert.ok(route.elevationGainM > 8);
    assert.ok(gradeAt(route, route.distanceM / 2) > 4);
  });

  it('parses the Mátra marathon GPX', () => {
    const xml = readFileSync(join(dir, '../public/group-routes/matra-maraton-kozep.gpx'), 'utf8');
    const route = parseGpxRoute(xml, 'matra.gpx', 'matra');
    assert.match(route.name, /Mátra/);
    assert.ok(route.distanceM > 50000 && route.distanceM < 70000);
    assert.ok(route.elevationGainM > 1000);
    assert.equal(route.points.length > 1000, true);
  });
});

describe('fitWorkoutParser', () => {
  it('turns the TrainingPeaks FIT into per-FTP percentages and expands repeats', () => {
    const buf = readFileSync(join(dir, 'fixtures/tp-workout-1p330.fit'));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    assert.equal(fitBufferHasAbsolutePower(ab), true);
    const plan = parseFitWorkout(ab, '1p330.fit', 200);
    assert.match(plan.name, /1p 330/);
    assert.equal(plan.steps[0].name, 'Warm up');
    assert.equal(plan.steps[0].durationSec, 1200);
    const hard = plan.steps.filter((s) => s.name === 'Hard');
    assert.equal(hard.length, 5);
    assert.equal(hard[0].durationSec, 60);
    assert.ok((hard[0].powerPct || 0) > 1.5);
    const kidA = resolveStepTargetWatt(hard[0], 100);
    const kidB = resolveStepTargetWatt(hard[0], 140);
    assert.ok(kidA != null && kidB != null);
    assert.ok(kidB > kidA);
    assert.equal(kidA, Math.round(100 * (hard[0].powerPct || 0)));
    assert.ok(plan.totalDurationSec > 7000);
  });
});

describe('routeRide', () => {
  it('rides faster on the flat than uphill at the same watts', () => {
    const flat = estimateSpeedKmh(120, 45, 0);
    const climb = estimateSpeedKmh(120, 45, 8);
    assert.ok(flat > 18);
    assert.ok(climb < flat - 4);
  });
});

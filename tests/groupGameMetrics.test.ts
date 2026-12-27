import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bandToLaneX,
  compareToTarget,
  clampLaneX,
  laneXFromEffort,
  laneXFromGap,
  laneBoundsForWheelEdge,
  laneXFromRelativeGap,
  laneXFromZone,
  riderWheelReachPx,
  formatStartCountdown,
  scheduledElapsedSec,
  visibleLaneBounds,
  rollingAverage,
  stepLaneMotion,
  intensityToGrade,
  riderTiltRad,
  applyWattBias,
  hrOnlySpeedKmh,
  packSpeedKmh,
  powerFromHeartRate,
  resolveEffectiveTargets,
  stepPowerPct,
  zoneIndexForHr,
  zoneIndexForWatt,
} from '../utils/groupGameMetrics.ts';
import { getPlanStepAt, parseWorkoutText } from '../utils/parsers/tpWorkoutParser.ts';
import type { TrainingZone } from '../types.ts';

const zones: TrainingZone[] = [
  { id: 'Z1', name: 'Z1', description: '', powerRange: [0, 110], hrRange: [90, 120], colorClass: '', wKgRange: [0, 2] },
  { id: 'Z2', name: 'Z2', description: '', powerRange: [111, 150], hrRange: [121, 145], colorClass: '', wKgRange: [2, 3] },
  { id: 'Z3', name: 'Z3', description: '', powerRange: [151, 180], hrRange: [146, 160], colorClass: '', wKgRange: [3, 3.6] },
  { id: 'Z4', name: 'Z4', description: '', powerRange: [181, 210], hrRange: [161, 175], colorClass: '', wKgRange: [3.6, 4.2] },
  { id: 'Z5', name: 'Z5', description: '', powerRange: [211, 300], hrRange: [176, 195], colorClass: '', wKgRange: [4.2, 6] },
];

describe('groupGameMetrics', () => {
  it('tilts riders by half the grade', () => {
    assert.ok(Math.abs(riderTiltRad(0)) < 1e-12);
    const climb = riderTiltRad(10);
    const descent = riderTiltRad(-8);
    assert.ok(Math.abs(climb + 0.5 * Math.atan(0.22)) < 1e-9);
    assert.ok(climb < 0);
    assert.ok(descent > 0);
    assert.ok(Math.abs(descent - Math.atan(0.176)) < 1e-9);
  });

  it('maps intensity to grade bands', () => {
    assert.equal(intensityToGrade(0.5), -4);
    assert.equal(intensityToGrade(0.65), 0);
    assert.equal(intensityToGrade(0.8), 3.5);
    assert.equal(intensityToGrade(1.0), 7.5);
    assert.equal(intensityToGrade(1.2), 12);
  });

  it('finds zone index for watt and HR', () => {
    assert.equal(zoneIndexForWatt(zones, 100), 0);
    assert.equal(zoneIndexForWatt(zones, 160), 2);
    assert.equal(zoneIndexForWatt(zones, 400), 4);
    assert.equal(zoneIndexForHr(zones, 130), 1);
    assert.equal(zoneIndexForHr(zones, 50), 0);
  });

  it('classifies pace band against target with tolerance', () => {
    assert.equal(compareToTarget(200, 200, 'power'), 'ok');
    assert.equal(compareToTarget(170, 200, 'power'), 'low');
    assert.equal(compareToTarget(230, 200, 'power'), 'high');
    assert.equal(compareToTarget(148, 150, 'hr'), 'ok');
    assert.equal(bandToLaneX('low'), 0.18);
    assert.equal(bandToLaneX('ok'), 0.5);
    assert.equal(bandToLaneX('high'), 0.82);
  });

  it('averages only the last 3 seconds of watts', () => {
    const now = 10_000;
    const avg = rollingAverage([
      { t: 6_000, v: 40 },
      { t: 7_500, v: 100 },
      { t: 9_000, v: 140 },
      { t: 10_000, v: 160 },
    ], now, 3000);
    assert.equal(avg, 400 / 3);
  });

  it('keeps the local freeride rider centered', () => {
    assert.equal(laneXFromRelativeGap(0, 200), 0.5);
    assert.ok(laneXFromRelativeGap(120, 200) > 0.5);
    assert.ok(laneXFromRelativeGap(-120, 200) < 0.5);
  });

  it('lets the outer wheel reach almost to the track edge', () => {
    const bounds = laneBoundsForWheelEdge(1280, 1);
    const reach = riderWheelReachPx(1);
    assert.ok(Math.abs(bounds.min * 1280 - (reach + 6)) < 1e-6);
    assert.ok(Math.abs((1 - bounds.max) * 1280 - (reach + 6)) < 1e-6);
    assert.equal(laneXFromRelativeGap(-200, 200, bounds.min, bounds.max), bounds.min);
    assert.equal(laneXFromRelativeGap(200, 200, bounds.min, bounds.max), bounds.max);
  });

  it('formats the start countdown and the elapsed time after the scheduled start', () => {
    assert.equal(formatStartCountdown(65_000), '1:05');
    assert.equal(formatStartCountdown(3_661_000), '1:01:01');
    const start = '2026-12-27T17:00:00.000Z';
    assert.equal(scheduledElapsedSec(start, Date.parse(start) - 5_000), 0);
    assert.equal(scheduledElapsedSec(start, Date.parse(start) + 90_400), 90);
  });

  it('keeps a shared ERG pack together and only offsets the zone', () => {
    assert.ok(Math.abs(laneXFromZone('ok', 0, 1) - 0.5) < 1e-9);
    assert.ok(laneXFromZone('low', 1, 3) < laneXFromZone('ok', 1, 3));
    assert.ok(laneXFromZone('high', 1, 3) > laneXFromZone('ok', 1, 3));
  });

  it('puts the freeride leader on the right and the slowest on the left', () => {
    assert.ok(laneXFromGap(0, 200, 0) > 0.75);
    assert.ok(laneXFromGap(200, 200, 2) < 0.25);
    assert.ok(laneXFromGap(0, 4, 0) > laneXFromGap(0, 4, 1));
  });

  it('lets a slow rider sit 100 px behind the red-stripe stop', () => {
    const wide = visibleLaneBounds(1280);
    const beside = Math.min(0.46, Math.max(1 / 3 + 0.03, (280 + 24 + 86) / 1280));
    assert.ok(Math.abs(wide.min - (beside - 100 / 1280)) < 1e-9);
    assert.equal(clampLaneX(0.12, wide.min, wide.max), wide.min);
    const narrow = visibleLaneBounds(720);
    assert.ok(narrow.min < visibleLaneBounds(720).max);
    assert.ok(narrow.min >= 0.08);
  });

  it('maps effort to a continuous lane and eases toward it', () => {
    assert.ok(Math.abs(laneXFromEffort(200, 200) - 0.5) < 0.001);
    assert.ok(laneXFromEffort(160, 200) < 0.35);
    assert.ok(laneXFromEffort(240, 200) > 0.65);
    let motion = { x: 0.5, v: 0 };
    const target = laneXFromEffort(240, 200);
    motion = stepLaneMotion(motion, target, 0.05);
    assert.ok(motion.x > 0.5 && motion.x < target);
    assert.ok(motion.v > 0);
    for (let i = 0; i < 80; i++) motion = stepLaneMotion(motion, target, 0.05);
    assert.ok(Math.abs(motion.x - target) < 0.02);
  });

  it('uses interpolated ramp power for game grade and targets', () => {
    const plan = parseWorkoutText(`
      <workout_file><name>R</name><workout>
        <Ramp Duration="100" PowerLow="0.5" PowerHigh="1.0"/>
      </workout></workout_file>
    `, 'r.zwo');
    const start = getPlanStepAt(plan, 0)!;
    const mid = getPlanStepAt(plan, 50)!;
    assert.equal(stepPowerPct(start.step), 0.5);
    assert.ok(Math.abs((stepPowerPct(mid.step) || 0) - 0.75) < 0.001);

    const slot = {
      ftp: 200,
      maxHr: 190,
      zones,
      powerDeviceId: 'p1',
      live: { power: 150 },
    };
    const t0 = resolveEffectiveTargets(start.step, slot);
    const t1 = resolveEffectiveTargets(mid.step, slot);
    assert.equal(t0.targetWatt, 100);
    assert.equal(t1.targetWatt, 150);
    assert.equal(t0.guideMode, 'power');
  });

  it('substitutes HR zone midpoint for HR-only riders', () => {
    const step = { id: 's', name: 'ss', durationSec: 60, powerPct: 0.8 };
    const slot = {
      ftp: 200,
      maxHr: 190,
      zones,
      hrDeviceId: 'h1',
      live: { heartRate: 150 },
    };
    const t = resolveEffectiveTargets(step, slot);
    assert.equal(t.guideMode, 'hr');
    assert.equal(t.targetWatt, 160);
    assert.equal(t.targetHr, Math.round((146 + 160) / 2));
  });

  it('maps heart rate onto the matching watt inside the zone', () => {
    assert.equal(powerFromHeartRate(133, zones), 131);
    assert.ok(powerFromHeartRate(170, zones) > powerFromHeartRate(130, zones));
    assert.equal(powerFromHeartRate(40, zones), 0);
  });

  it('sets HR-only speed from the heart-rate zone and keeps the rider near the pack', () => {
    const slow = hrOnlySpeedKmh({ heartRate: 110, zones, weightKg: 45, gradePct: 0, packSpeedKmh: null });
    const fast = hrOnlySpeedKmh({ heartRate: 170, zones, weightKg: 45, gradePct: 0, packSpeedKmh: null });
    assert.ok(fast > slow);
    assert.ok(slow > 0);

    const pack = 28;
    const near = hrOnlySpeedKmh({ heartRate: 150, zones, weightKg: 45, gradePct: 0, packSpeedKmh: pack });
    assert.ok(near >= pack * 0.82 && near <= pack * 1.12);
    const high = hrOnlySpeedKmh({ heartRate: 188, zones, weightKg: 45, gradePct: 0, packSpeedKmh: pack });
    const low = hrOnlySpeedKmh({ heartRate: 100, zones, weightKg: 45, gradePct: 0, packSpeedKmh: pack });
    assert.ok(high > low);
    assert.ok(high <= pack * 1.12);
    assert.ok(low >= pack * 0.82);
    assert.equal(hrOnlySpeedKmh({ heartRate: null, zones, weightKg: 45, gradePct: 0, packSpeedKmh: pack }), pack);
    assert.equal(hrOnlySpeedKmh({ heartRate: 160, zones, weightKg: 45, gradePct: 0, packSpeedKmh: 0 }), 0);
    assert.equal(packSpeedKmh([0, 26, 30]), 28);
  });

  it('keeps a temporary watt offset inside the ERG range', () => {
    assert.equal(applyWattBias(150, 10), 160);
    assert.equal(applyWattBias(150, -10), 140);
    assert.equal(applyWattBias(20, -10), 25);
    assert.equal(applyWattBias(null, 10), null);
  });
});

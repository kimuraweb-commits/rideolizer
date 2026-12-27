import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildZonesForKid, resolveFtp, resolveMaxHr, zonesToManual } from '../utils/groupZones.ts';
import { calculateTrainingZones } from '../utils/analysis.ts';
import type { GroupKid } from '../types/groupTraining.ts';

function kid(partial: Partial<GroupKid>): GroupKid {
  return {
    id: 'k1',
    name: 'Teszt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('groupZones', () => {
  it('resolves FTP from explicit value or 95% of 10 min test', () => {
    assert.equal(resolveFtp(kid({ ftp: 210 })), 210);
    assert.equal(resolveFtp(kid({ test10minWatt: 200 })), 190);
    assert.equal(resolveFtp(kid({})), 100);
  });

  it('resolves max HR from explicit value or threshold estimate', () => {
    assert.equal(resolveMaxHr(kid({ maxHr: 188 })), 188);
    assert.equal(resolveMaxHr(kid({ thresholdHr: 170 })), Math.round(170 / 0.85));
    assert.equal(resolveMaxHr(kid({})), 190);
  });

  it('builds five auto zones from FTP', () => {
    const zones = buildZonesForKid(kid({ ftp: 200, maxHr: 190, weightKg: 50 }));
    assert.equal(zones.length, 5);
    assert.deepEqual(zones[1].powerRange, [Math.round(200 * 0.55), Math.round(200 * 0.75)]);
    const auto = calculateTrainingZones(200, 190, undefined, 50);
    assert.deepEqual(zones.map((z) => z.powerRange), auto.map((z) => z.powerRange));
  });

  it('applies manual power/HR zone overrides', () => {
    const zones = buildZonesForKid(kid({
      ftp: 200,
      maxHr: 190,
      powerZones: [
        { id: 'Z1', name: 'Z1', min: 0, max: 90 },
        { id: 'Z2', name: 'Z2', min: 91, max: 140 },
        { id: 'Z3', name: 'Z3', min: 141, max: 170 },
        { id: 'Z4', name: 'Z4', min: 171, max: 200 },
        { id: 'Z5', name: 'Z5', min: 201, max: 280 },
      ],
      hrZones: [
        { id: 'Z1', name: 'Z1', min: 90, max: 120 },
        { id: 'Z2', name: 'Z2', min: 121, max: 140 },
        { id: 'Z3', name: 'Z3', min: 141, max: 155 },
        { id: 'Z4', name: 'Z4', min: 156, max: 170 },
        { id: 'Z5', name: 'Z5', min: 171, max: 190 },
      ],
    }));
    assert.deepEqual(zones[0].powerRange, [0, 90]);
    assert.deepEqual(zones[4].hrRange, [171, 190]);
    const manual = zonesToManual(zones);
    assert.equal(manual.power[2].min, 141);
    assert.equal(manual.hr[1].max, 140);
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cadenceFromCrank, parseCscCrank, parseCyclingPowerMeasurement } from '../utils/cyclingPower.ts';

describe('cyclingPower', () => {
  it('reads instantaneous power after the 16-bit flags', () => {
    const buf = new ArrayBuffer(4);
    const view = new DataView(buf);
    view.setUint16(0, 0, true);
    view.setInt16(2, 187, true);
    assert.equal(parseCyclingPowerMeasurement(view).power, 187);
  });

  it('reads crank data when the crank flag is set', () => {
    const buf = new ArrayBuffer(8);
    const view = new DataView(buf);
    view.setUint16(0, 0x20, true);
    view.setInt16(2, 210, true);
    view.setUint16(4, 40, true);
    view.setUint16(6, 2048, true);
    const parsed = parseCyclingPowerMeasurement(view);
    assert.equal(parsed.power, 210);
    assert.equal(parsed.crankRevs, 40);
    assert.equal(parsed.crankEventTime, 2048);
  });

  it('computes cadence from crank deltas', () => {
    const rpm = cadenceFromCrank(
      { crankRevs: 10, crankEventTime: 0 },
      { crankRevs: 11, crankEventTime: 1024 }
    );
    assert.equal(rpm, 60);
  });

  it('reads CSC crank fields', () => {
    const buf = new ArrayBuffer(5);
    const view = new DataView(buf);
    view.setUint8(0, 0x02);
    view.setUint16(1, 9, true);
    view.setUint16(3, 512, true);
    assert.deepEqual(parseCscCrank(view), { crankRevs: 9, crankEventTime: 512 });
  });
});

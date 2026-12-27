import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assignExclusiveDevice, devicesAvailableForSlot } from '../utils/deviceAssignment.ts';

describe('deviceAssignment', () => {
  it('moves a device off the previous rider', () => {
    const slots = [
      { kidId: 'a', powerDeviceId: 'trainer-1' },
      { kidId: 'b', powerDeviceId: undefined as string | undefined },
    ];
    const next = assignExclusiveDevice(slots, 'b', 'kidId', 'powerDeviceId', 'trainer-1');
    assert.equal(next[0].powerDeviceId, undefined);
    assert.equal(next[1].powerDeviceId, 'trainer-1');
  });

  it('hides devices already given to someone else', () => {
    const devices = [{ id: 't1' }, { id: 't2' }];
    const open = devicesAvailableForSlot(devices, ['t1', undefined], 't2');
    assert.deepEqual(open.map((d) => d.id), ['t2']);
  });
});

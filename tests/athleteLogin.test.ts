import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { athleteLoginFromName } from '../utils/athleteLogin.ts';

describe('athleteLogin', () => {
  it('builds the local login from the rider name', () => {
    assert.deepEqual(athleteLoginFromName('Dani'), {
      email: 'dani@rideolizer.local',
      password: 'Ride4LifeDani',
    });
    assert.equal(athleteLoginFromName('Ágoston').email, 'agoston@rideolizer.local');
    assert.equal(athleteLoginFromName('Dávid').email, 'david@rideolizer.local');
  });
});

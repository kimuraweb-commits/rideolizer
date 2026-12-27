import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseRegisterInput } = require('../server/registerAccount.js');

describe('parseRegisterInput', () => {
  it('normalizes a valid athlete signup', () => {
    assert.deepEqual(parseRegisterInput({
      name: '  Réka  ',
      email: ' Reka@Example.COM ',
      password: 'secret1',
    }), {
      name: 'Réka',
      email: 'reka@example.com',
      password: 'secret1',
      role: 'ATHLETE',
    });
  });

  it('accepts organizer signup', () => {
    assert.equal(parseRegisterInput({
      name: 'Edző',
      email: 'edzo@example.com',
      password: 'secret1',
      role: 'organizer',
    }).role, 'ORGANIZER');
  });

  it('rejects admin signup and short passwords', () => {
    assert.throws(() => parseRegisterInput({
      name: 'Admin',
      email: 'admin@example.com',
      password: 'secret1',
      role: 'ADMIN',
    }), /Sportolóként vagy szervezőként/);
    assert.throws(() => parseRegisterInput({
      name: 'Réka',
      email: 'reka@example.com',
      password: '123',
    }), /legalább 6/);
  });
});

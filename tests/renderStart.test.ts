import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rewriteDatabaseUrlToTunnel } from '../scripts/render-start.js';

describe('renderStart', () => {
  it('rewrites a remote MySQL URL onto the local SSH tunnel port', () => {
    const rewritten = rewriteDatabaseUrlToTunnel(
      'mysql://c6675velonizer:secret@91.227.138.34:3306/c6675velonizer',
      3307
    );
    assert.equal(
      rewritten,
      'mysql://c6675velonizer:secret@127.0.0.1:3307/c6675velonizer'
    );
  });
});

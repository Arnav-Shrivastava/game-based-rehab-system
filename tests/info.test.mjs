import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, FIELDS } from '../js/games/registry.js';
import { INFO, rowsFor } from '../js/games/info.js';

test('every exercise says what it works and what it records, using real field names', () => {
  for (const g of GAMES) {
    const info = INFO[g.id];
    assert.ok(info?.works && info.setup && info.short, g.id);
    const keys = rowsFor(g.id).map(([k]) => k);
    assert.ok(keys.length, g.id);
    assert.equal(new Set(keys).size, keys.length, g.id + ' repeats a row');
    for (const k of keys) assert.ok(k === 'accuracy' || FIELDS[k], `${g.id}: unknown field ${k}`);
    assert.ok(keys.includes(g.best.key), `${g.id}: the headline result ${g.best.key} is missing`);
  }
  assert.equal(Object.keys(INFO).length, GAMES.length);
});

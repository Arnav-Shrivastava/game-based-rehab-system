import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, GROUPS, FIELDS, CLINICAL } from '../js/games/registry.js';

test('every game is listed once, in a real group, with options whose defaults are among their choices', () => {
  assert.equal(new Set(GAMES.map(g => g.id)).size, GAMES.length, 'ids are unique');
  assert.equal(new Set(GAMES.map(g => g.gameType)).size, GAMES.length, 'stored game types are unique');
  const groups = new Set(GROUPS.map(g => g.id));
  for (const g of GAMES) {
    assert.ok(groups.has(g.group), `${g.id}: group ${g.group}`);
    assert.equal(typeof g.load, 'function', g.id);
    assert.ok(g.name && g.desc && g.steps.length, g.id);
    for (const o of g.options) assert.ok(o.choices.some(([v]) => v === o.value), `${g.id}.${o.key} default is a choice`);
  }
});

test('the headline measure of every game can be shown and is stored under a known label', () => {
  for (const g of GAMES) assert.ok(g.best.key === 'accuracy' || FIELDS[g.best.key], `${g.id}: ${g.best.key} has no label in FIELDS`);
  for (const g of GAMES) assert.ok(['high', 'low'].includes(g.best.better), g.id);
});

test('camera games say which view they need; side-on games do not require both shoulders', () => {
  for (const g of GAMES.filter(x => x.camera === 'pose')) {
    assert.ok(Array.isArray(g.needs), `${g.id} needs`);
    if (g.view === 'side') assert.deepEqual(g.needs, [], `${g.id}: side-on, shoulders overlap`);
  }
  for (const g of GAMES.filter(x => x.kind === 'assessment')) assert.ok(g.view, `${g.id} has a view`);
});

test('the new tests and games are present', () => {
  const ids = GAMES.map(g => g.id);
  for (const id of ['as-abduction', 'as-flexion', 'as-elbow', 'as-sts', 'shelf', 'paddle', 'rise']) assert.ok(ids.includes(id), id);
  assert.ok(GAMES.filter(g => g.group === 'assess').every(g => g.kind === 'assessment'));
  for (const id of ['as-sts', 'rise']) assert.ok(GAMES.find(g => g.id === id).caution.includes('therapist'), id + ' carries the safety note');
  for (const id of Object.keys(CLINICAL)) assert.ok(ids.includes(id));
});

test('every game module loads and exports create', async () => {
  globalThis.Image = class { set src(v) {} };
  globalThis.document = { getElementById: () => null };
  for (const g of GAMES) { const m = await g.load(); assert.equal(typeof m.create, 'function', g.id); }
});

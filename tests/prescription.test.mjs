import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../js/core/prescription.js';

const S = (o = {}) => ({ schemaVersion: 2, gameType: 'movement-arm-raise', difficulty: 'medium', completed: true, side: 'right', peakAngle: 80, date: '2026-12-01', ...o });

test('an item keeps only the choices its game offers', () => {
  const a = p.makeItem({ game: 'raise', side: 'left', mode: 'clinical', target: '90', note: ' stretch gently ' });
  assert.equal(a.ok, true);
  assert.deepEqual({ ...a.item, id: 'x' }, { id: 'x', game: 'raise', side: 'left', mode: 'clinical', target: 90, note: 'stretch gently' });
  const b = p.makeItem({ game: 'find', side: 'left', mode: 'clinical', target: '' }); // a thinking game has no arm and no clinical mode
  assert.equal(b.item.side, null); assert.equal(b.item.mode, 'play'); assert.equal(b.item.target, null);
  assert.equal(p.makeItem({ game: 'nope' }).ok, false);
  assert.equal(p.makeItem({ game: 'raise', target: 'abc' }).ok, false);
  assert.equal(p.makeItem({ game: 'raise', target: -5 }).ok, false);
});

test('target check: met, not yet, no sessions, and no judgement without a target', () => {
  const item = { game: 'raise', side: 'right', mode: 'play', target: 90 };
  assert.equal(p.checkTarget(item, []).status, 'no-sessions');
  assert.deepEqual(p.checkTarget(item, [S({ peakAngle: 80 })]), { status: 'not-yet', last: 80, date: '2026-12-01' });
  assert.equal(p.checkTarget(item, [S({ peakAngle: 80 }), S({ peakAngle: 92, date: '2026-12-08' })]).status, 'met');
  assert.equal(p.checkTarget({ ...item, target: null }, [S()]).status, 'none');
  assert.equal(p.checkTarget({ ...item, target: null }, []).status, 'none');
});

test('target check only looks at the right arm, the right mode, finished sessions, and uses the better direction', () => {
  const item = { game: 'raise', side: 'right', mode: 'play', target: 90 };
  assert.equal(p.checkTarget(item, [S({ side: 'left', peakAngle: 150 })]).status, 'no-sessions');
  assert.equal(p.checkTarget(item, [S({ mode: 'clinical', peakAngle: 150 })]).status, 'no-sessions');
  assert.equal(p.checkTarget(item, [S({ completed: false, peakAngle: 150 })]).status, 'no-sessions');
  assert.equal(p.checkTarget({ ...item, mode: 'clinical' }, [S({ mode: 'clinical', peakAngle: 95 })]).status, 'met');
  // a headline where lower is better: time for five stands
  const sts = { game: 'as-sts', side: null, mode: 'play', target: 15 };
  const T = o => ({ schemaVersion: 2, gameType: 'assess-sit-to-stand', completed: true, stsTime: 14, date: '2026-12-02', ...o });
  assert.equal(p.checkTarget(sts, [T({ stsTime: 14 })]).status, 'met');
  assert.equal(p.checkTarget(sts, [T({ stsTime: 18 })]).status, 'not-yet');
});

test('the prescription sets the arm and mode a game opens with, and leaves other options alone', () => {
  const out = p.applyToOptions({ raise: { reps: 8, side: 'right', level: 'easy' }, find: { count: 12 } }, [{ game: 'raise', side: 'left', mode: 'clinical' }, { game: 'reach', side: null, mode: 'play' }]);
  assert.deepEqual(out.raise, { reps: 8, side: 'left', level: 'easy', mode: 'clinical' });
  assert.deepEqual(out.reach, { mode: 'play' });
  assert.deepEqual(out.find, { count: 12 });
});

test('clinician scores are validated and never interpreted', () => {
  const ok = p.makeScore({ date: '2026-12-10', scale: ' Berg Balance Scale ', value: '41', note: 'with stick' });
  assert.equal(ok.ok, true); assert.equal(ok.score.value, 41); assert.equal(ok.score.scale, 'Berg Balance Scale'); assert.equal(ok.score.date, '2026-12-10');
  for (const bad of [{ date: '2026-12-10', scale: '', value: 3 }, { date: '2026-12-10', scale: 'X', value: '' }, { date: '2026-12-10', scale: 'X', value: 'abc' }, { date: 'nonsense', scale: 'X', value: 3 }]) assert.equal(p.makeScore(bad).ok, false);
  const list = [{ date: '2026-12-10', scale: 'A', value: 2 }, { date: '2026-11-01', scale: 'A', value: 1 }, { date: '2026-11-15', scale: 'B', value: 9 }];
  assert.deepEqual(p.scoresOf(list, 'A').map(s => s.value), [1, 2]);
  assert.deepEqual(p.scaleNames(list), ['A', 'B']);
  assert.deepEqual(p.scaleNames(undefined), []);
});

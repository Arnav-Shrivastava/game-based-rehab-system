import test from 'node:test';
import assert from 'node:assert/strict';
import { dualCompare, sessionKey, sessionLabel } from '../js/core/progress.js';

const S = o => ({ schemaVersion: 2, gameType: 'movement-reach-pop', completed: true, side: 'right', accuracy: 90, reactionTime: 1000, reachMax: 1.5, date: '2026-12-18', ...o });

test('with and without the thinking task are kept apart and labelled', () => {
  assert.notEqual(sessionKey(S({})), sessionKey(S({ thinkTask: 'colour' })));
  assert.ok(sessionLabel(S({ thinkTask: 'colour' }), 'Touch the circles').includes('with thinking task'));
});

test('compares the latest session of each kind for the same hand and mode', () => {
  const c = dualCompare([S({ reactionTime: 800 }), S({ side: 'left', reactionTime: 100 }), S({ reactionTime: 1000 }), S({ thinkTask: 'colour', reactionTime: 1500, accuracy: 72 })]);
  assert.equal(c.rows.find(r => r.key === 'reactionTime').single, 1000);
  assert.equal(c.rows.find(r => r.key === 'reactionTime').changePct, 50);
  assert.equal(c.rows.find(r => r.key === 'accuracy').changePct, -20);
  assert.ok(!c.rows.some(r => r.key === 'sparcMean'), 'measures without data are left out');
});

test('nothing to show without the task, and no comparison without a matching plain session', () => {
  assert.equal(dualCompare([S({})]), null);
  assert.equal(dualCompare([S({ side: 'left' }), S({ thinkTask: 'colour' })]).single, null);
});

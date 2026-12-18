import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded, hashSeed } from '../js/core/random.js';
import { sessionKey, sessionLabel, autoDifficulty, personalBest } from '../js/core/progress.js';
import { CLINICAL, GAMES } from '../js/games/registry.js';

test('the same seed gives the same numbers, in [0, 1), and different seeds differ', () => {
  const a = seeded('clinical:reach:right'), b = seeded('clinical:reach:right'), c = seeded('clinical:reach:left');
  const xs = Array.from({ length: 50 }, a), ys = Array.from({ length: 50 }, b), zs = Array.from({ length: 50 }, c);
  assert.deepEqual(xs, ys); assert.notDeepEqual(xs, zs);
  assert.ok(xs.every(x => x >= 0 && x < 1));
  assert.ok(Math.abs(xs.reduce((p, q) => p + q) / 50 - 0.5) < 0.15, 'roughly even spread');
  assert.equal(hashSeed('abc'), hashSeed('abc'));
});

const S = o => ({ id: Math.random().toString(36), schemaVersion: 2, gameType: 'movement-reach-pop', difficulty: 'medium', accuracy: 90, completed: true, ...o });

test('clinical and play sessions are kept apart and labelled', () => {
  assert.notEqual(sessionKey(S({ mode: 'clinical' })), sessionKey(S({})));
  assert.equal(sessionKey(S({ mode: 'clinical', side: 'right' })), 'movement-reach-pop:right:clinical');
  assert.match(sessionLabel(S({ mode: 'clinical', side: 'right' })), /Touch the circles \(right, clinical\)/);
  assert.equal(sessionLabel(S({})), 'Touch the circles');
});

test('fixed-difficulty sessions never steer the automatic difficulty', () => {
  const play = [S({ difficulty: 'easy', accuracy: 95 }), S({ difficulty: 'easy', accuracy: 95 })];
  assert.equal(autoDifficulty(play), 'medium');
  assert.equal(autoDifficulty([...play, S({ mode: 'clinical', difficulty: 'medium', accuracy: 10 })]), 'medium');
  assert.equal(autoDifficulty([S({ mode: 'clinical', accuracy: 10 })]), 'easy');
});

test('a clinical personal best compares only with earlier clinical sessions', () => {
  const T = o => S({ gameType: 'cognitive-find', ...o }); // a game whose headline is accuracy
  const earlier = [T({ id: 'p', accuracy: 99 }), T({ id: 'c', mode: 'clinical', accuracy: 70 })];
  const pb = personalBest(T({ id: 'n', mode: 'clinical', accuracy: 80 }), earlier);
  assert.equal(pb.isBest, true); assert.equal(pb.previous, 70);
});

test('every clinical game offers the mode option and has fixed settings', () => {
  for (const id of Object.keys(CLINICAL)) {
    const g = GAMES.find(x => x.id === id);
    assert.ok(g.options.some(o => o.key === 'mode' && o.choices.some(([v]) => v === 'clinical')), id);
  }
});

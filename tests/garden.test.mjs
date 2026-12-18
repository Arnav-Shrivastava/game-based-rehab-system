import test from 'node:test';
import assert from 'node:assert/strict';
import { garden, takesPart, UNLOCKS } from '../js/core/garden.js';

const groupOf = t => ({ a: 'arm', m: 'mind', b: 'balance' }[t]);
const S = (o = {}) => ({ schemaVersion: 2, gameType: 'a', completed: true, completionTime: 60, date: '2026-12-18T10:00:00', ...o });
const now = new Date('2026-12-18T18:00:00');

test('every session a person takes part in grows one plant, however it went', () => {
  const g = garden([S({ accuracy: 100 }), S({ accuracy: 0 }), S({ completed: false, endReason: 'pain', completionTime: 45 })], groupOf, now);
  assert.equal(g.plants.length, 3);
});

test('a session stopped straight away, or from the old version, grows nothing', () => {
  assert.equal(takesPart(S({ completed: false, completionTime: 5 })), false);
  assert.equal(takesPart(S({ schemaVersion: 1 })), false);
});

test('each kind of game grows its own plants in turn', () => {
  const g = garden([S(), S({ gameType: 'm' }), S(), S(), S(), S({ gameType: 'b' })], groupOf, now);
  assert.deepEqual(g.plants.map(p => p.type), ['daisy', 'bluebell', 'tulip', 'sunflower', 'daisy', 'fern']);
});

test('places unlock as the garden fills, and nothing is ever lost', () => {
  const many = n => Array.from({ length: n }, () => S({ date: '2026-01-01T10:00:00' })); // long ago: still there
  assert.deepEqual(garden(many(4), groupOf, now).places, []);
  assert.deepEqual(garden(many(4), groupOf, now).next, { left: 1, label: 'a pond' });
  assert.deepEqual(garden(many(10), groupOf, now).places, ['pond', 'bench']);
  assert.equal(garden(many(100), groupOf, now).next, null);
  assert.equal(garden(many(100), groupOf, now).places.length, UNLOCKS.length);
});

test('the week view counts the last seven days, today last', () => {
  const g = garden([S(), S(), S({ date: '2026-12-12T09:00:00' }), S({ date: '2026-12-01T09:00:00' })], groupOf, now);
  assert.equal(g.week.length, 7);
  assert.equal(g.week[6].count, 2);
  assert.equal(g.week[0].count, 1);
  assert.equal(g.daysThisWeek, 2);
});

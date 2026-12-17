import test from 'node:test';
import assert from 'node:assert/strict';
import * as a from '../js/core/agreement.js';

const near = (x, y, e = 0.01) => assert.ok(x != null && Math.abs(x - y) <= e, `${x} is not near ${y}`);

test('ICC(2,1) reproduces the Shrout & Fleiss (1979) worked example', () => {
  // six targets rated by four judges; published ICC(2,1) = 0.29 (checked here against an independent calculation: 0.28976)
  near(a.icc21([[9, 2, 5, 8], [6, 1, 3, 2], [8, 4, 6, 8], [7, 1, 2, 6], [10, 5, 6, 9], [6, 2, 4, 7]]), 0.2898, 0.0005);
});

test('ICC: identical methods give 1, a constant offset lowers it (absolute agreement), bad input gives null', () => {
  const x = [10, 25, 40, 61, 90, 118];
  near(a.icc21(x.map(v => [v, v])), 1, 1e-9);
  assert.ok(a.icc21(x.map(v => [v + 10, v])) < 0.99);
  assert.equal(a.icc21([[1, 2]]), null);
  assert.equal(a.icc21([[1, NaN], [2, 3]]), null);
});

test('variance components on a case worked by hand', () => {
  // groups [1,3] [5,7] [9,11]: MSB 32, MSW 2, n0 2 -> within 2, between 15
  const vc = a.varianceComponents([[1, 3], [5, 7], [9, 11]]);
  near(vc.within, 2, 1e-9); near(vc.between, 15, 1e-9); assert.equal(vc.k, 3); assert.equal(vc.N, 6);
  assert.equal(a.varianceComponents([[1, 2, 3]]), null);
});

test('summary: bias, error, share within 5 and 10 degrees, and a clustered interval worked by hand', () => {
  const pairs = [[1, 'a'], [3, 'a'], [5, 'b'], [7, 'b'], [9, 'c'], [11, 'c']].map(([d, id]) => ({ id, app: d, ref: 0 }));
  const s = a.summarise(pairs);
  assert.equal(s.n, 6); assert.equal(s.participants, 3);
  near(s.bias, 6); near(s.mae, 6); assert.equal(s.within5, 50); assert.equal(s.within10, 83);
  // cluster-robust SE = sqrt(3/2 * 128) / 6 = 2.309, t(2) = 4.303 -> 6 +/- 9.94
  near(s.biasCI[0], 6 - 4.303 * 2.3094, 0.02); near(s.biasCI[1], 6 + 4.303 * 2.3094, 0.02);
  near(s.sd, Math.sqrt(17), 0.01); near(s.loa[1], 6 + 1.96 * Math.sqrt(17), 0.02);
  near(s.sdPooled, Math.sqrt(14), 0.01); // the naive pooled spread ignores that readings cluster in people
});

test('sign: a positive bias means the app reads higher than the reference', () => {
  const s = a.summarise([{ id: 'a', app: 62, ref: 60 }, { id: 'b', app: 92, ref: 90 }, { id: 'c', app: 32, ref: 30 }]);
  near(s.bias, 2); near(s.mae, 2); near(s.sd, 0);
});

/** Seeded normal numbers so the test is repeatable. */
function rng(seed) { let s = seed; const u = () => { s = (s * 1664525 + 1013904223) % 4294967296; return (s + 1) / 4294967297; }; return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()); }

test('with many simulated people the estimates recover the true bias and spread', () => {
  const g = rng(7), pairs = [];
  for (let p = 0; p < 60; p++) { const own = 2 * g(); for (let j = 0; j < 8; j++) { const ref = 30 + 90 * ((j % 4) / 3); pairs.push({ id: 'P' + p, ref, app: ref + 1.5 + own + 3 * g() }); } }
  const s = a.summarise(pairs); // true: bias 1.5, SD sqrt(2^2 + 3^2) = 3.61
  near(s.bias, 1.5, 0.4); near(s.sd, 3.61, 0.4); assert.ok(s.biasCI[0] < 1.5 && s.biasCI[1] > 1.5, 'interval contains the truth');
  assert.ok(s.icc > 0.99);
});

test('clustering widens the interval compared with treating readings as separate people', () => {
  const g = rng(11), pairs = [];
  for (let p = 0; p < 8; p++) { const own = 4 * g(); for (let j = 0; j < 10; j++) pairs.push({ id: 'P' + p, ref: 60, app: 60 + own + 0.5 * g() }); }
  const s = a.summarise(pairs), d = pairs.map(x => x.app - x.ref), m = d.reduce((x, y) => x + y) / d.length;
  const naiveSE = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / (d.length - 1)) / Math.sqrt(d.length);
  assert.ok((s.biasCI[1] - s.biasCI[0]) / 2 > 3 * 1.96 * naiveSE, 'the honest interval is much wider');
});

test('empty and single-person data do not crash and give null instead of made-up numbers', () => {
  assert.deepEqual(a.summarise([]), { n: 0, participants: 0 });
  const one = a.summarise([{ id: 'a', app: 61, ref: 60 }, { id: 'a', app: 63, ref: 62 }]);
  assert.equal(one.biasCI, null); assert.equal(one.participants, 1);
});

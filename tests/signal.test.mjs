import test from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../js/core/signal.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);
const FS = 100;
/** Minimum-jerk reach of length D over T seconds: the textbook smooth movement. */
const minJerk = (D = 1, T = 1, fs = FS) => Array.from({ length: Math.round(T * fs) + 1 }, (_, i) => {
  const t = i / fs / T;
  return D * (10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5);
});
// Small repeatable "noise" so tests do not depend on Math.random.
const noise = (n, amp, seed = 7) => {
  let x = seed;
  return Array.from({ length: n }, () => { x = (x * 1664525 + 1013904223) % 4294967296; return amp * (x / 4294967296 - 0.5) * 2; });
};

test('resample gives an even grid and leaves long gaps empty', () => {
  const r = s.resample([0, 100, 200, 1000, 1100], [0, 1, 2, 10, 11], 10);
  near(r.v[0], 0); near(r.v[1], 1); near(r.v[2], 2);
  assert.equal(r.v[5], null); // inside the 800 ms hole
  near(r.v[10], 10);
  assert.deepEqual(s.longestRun(r.v), [0, 3]);
});

test('low-pass keeps a slow movement and removes fast jitter', () => {
  const n = 300, slow = Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * 1 * i / FS));
  const fast = Array.from({ length: n }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 30 * i / FS + 1));
  const out = s.lowpass(slow.map((x, i) => x + fast[i]), FS, 6);
  let err = 0;
  for (let i = 50; i < n - 50; i++) err = Math.max(err, Math.abs(out[i] - slow[i]));
  assert.ok(err < 0.08, 'max error ' + err);
});

test('speed of a straight constant-speed line', () => {
  const xs = Array.from({ length: 50 }, (_, i) => i * 0.03), ys = xs.map(x => x * 2);
  const sp = s.speedOf(xs, ys, FS);
  near(sp[10], Math.hypot(3, 6), 0.01);
});

test('SPARC: smooth reach is near -1.6 and a jerky reach is clearly lower', () => {
  const x = minJerk();
  const smooth = s.sparc(s.speedOf(x, x.map(() => 0), FS), FS);
  near(smooth, -1.6, 0.25); // value reported in the literature for a minimum-jerk reach; checked here by running it
  // Three separate sub-movements with pauses: a stop-start reach.
  const stop = [...minJerk(0.33, 0.4), ...Array(15).fill(0.33), ...minJerk(0.33, 0.4).map(v => v + 0.33), ...Array(15).fill(0.66), ...minJerk(0.34, 0.4).map(v => v + 0.66)];
  const jerky = s.sparc(s.speedOf(stop, stop.map(() => 0), FS), FS);
  assert.ok(jerky < smooth - 0.5, `jerky ${jerky} should be well below smooth ${smooth}`);
});

test('tracker jitter: smoothing first keeps SPARC and peak counts honest (30 fps, noise 2% of the reach)', () => {
  const fs = 30, x = minJerk(1, 1, fs), nz = noise(x.length, 0.02), zero = x.map(() => 0);
  const noisy = x.map((v, i) => v + nz[i]);
  const rawSp = s.speedOf(noisy, zero, fs), cleanSp = s.speedOf(s.lowpass(noisy, fs, 6), zero, fs);
  const raw = s.sparc(rawSp, fs), cleaned = s.sparc(cleanSp, fs), truth = s.sparc(s.speedOf(x, zero, fs), fs);
  assert.ok(cleaned > raw + 0.2, `smoothing should help: ${cleaned} vs ${raw}`);
  assert.ok(Math.abs(cleaned - truth) < 0.45, `smoothed ${cleaned} should stay near the true ${truth}`);
  assert.ok(s.countPeaks(rawSp) > 1, 'raw jitter makes false speed peaks');
  assert.equal(s.countPeaks(cleanSp), 1);
});

test('SPARC refuses too little signal', () => {
  assert.equal(s.sparc([0, 1, 2], FS), null);
  assert.equal(s.sparc(Array(20).fill(0), FS), null);
});

test('peak counting', () => {
  const x = minJerk();
  assert.equal(s.countPeaks(s.speedOf(x, x.map(() => 0), FS)), 1);
  const stop = [...minJerk(0.5, 0.5), ...Array(20).fill(0.5), ...minJerk(0.5, 0.5).map(v => v + 0.5)];
  assert.equal(s.countPeaks(s.speedOf(stop, stop.map(() => 0), FS)), 2);
  assert.equal(s.countPeaks([0, 0, 0]), 0);
});

test('path ratio and slope', () => {
  near(s.pathRatio([0, 1, 2], [0, 0, 0]), 1);
  near(s.pathRatio([0, 1, 0], [0, 1, 2]), Math.SQRT2 * 2 / 2, 0.001);
  assert.equal(s.pathRatio([1, 1], [1, 1]), null);
  near(s.slope([10, 8, 6, 4]), -2);
  assert.equal(s.slope([1]), null);
});

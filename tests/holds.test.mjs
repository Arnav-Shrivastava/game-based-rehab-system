import test from 'node:test';
import assert from 'node:assert/strict';
import { HoldDetector, StandCounter } from '../js/core/holds.js';

const near = (a, b, e = 0.05) => assert.ok(a != null && Math.abs(a - b) <= e, `${a} is not near ${b}`);
const mj = t => { t = Math.min(1, Math.max(0, t)); return 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5; };

test('a hold is noticed only after the angle has been still for the whole window', () => {
  const d = new HoldDetector(1000, 6);
  let found = null, at = null;
  for (let t = 0; t <= 4000; t += 33) {
    const a = t < 1500 ? 90 * mj(t / 1500) : 90 + 0.8 * Math.sin(t / 40); // raise for 1.5 s, then hold with a little wobble
    const r = d.add(t, a);
    if (r && !found) { found = r; at = t; }
  }
  assert.ok(found, 'hold found');
  assert.ok(at >= 2100 && at <= 2700, 'found once the arm had settled for about a second: ' + at); // the slow end of the raise is already within 6 degrees
  near(found.value, 90, 2); assert.ok(found.sd < 2);
});

test('a moving or shaking arm is not a hold, and a lost arm breaks it', () => {
  const d = new HoldDetector(1000, 6);
  for (let t = 0; t <= 3000; t += 33) assert.equal(d.add(t, 60 + 20 * Math.sin(t / 150)), null);
  const e = new HoldDetector(1000, 6);
  let got = null;
  for (let t = 0; t <= 900; t += 33) got = e.add(t, 50);
  assert.equal(e.add(933, null), null); // arm lost
  for (let t = 966; t <= 1500; t += 33) got = e.add(t, 50);
  assert.equal(got, null, 'must start over after a gap');
});

/** Shoulders rise by 0.9 trunk lengths when standing. Trunk 200, seated shoulder height 400 (down is larger). */
function session(cycles, { period = 3, hold = 0.5, T = 200, base = 400, lead = 1 } = {}) {
  const out = [];
  for (let t = 0; t < lead + cycles * period + 1; t += 1 / 30) {
    const c = (t - lead) / period; let u = 0;
    if (c >= 0 && c < cycles) { const x = c % 1, up = 0.4, dn = 0.4; u = x < up ? mj(x / up) : x < 1 - dn ? 1 : 1 - mj((x - (1 - dn)) / dn); }
    out.push({ t: t * 1000, y: base - 0.9 * T * u });
  }
  return out;
}

test('five sit-to-stands are counted and timed from leaving the seat to the fifth stand', () => {
  const sc = new StandCounter(400, 200), events = [];
  for (const s of session(5)) { const e = sc.add(s.t, s.y); if (e) events.push(e); }
  assert.equal(sc.count, 5);
  assert.equal(events.filter(e => e === 'stand').length, 5);
  assert.deepEqual(events.slice(0, 3), ['start', 'stand', 'sit']);
  // each cycle is 3 s; the fifth stand is about 4 cycles plus the rise: roughly 12 + 1 s after leaving the seat
  near(sc.totalFor(5), 13, 1.2);
  assert.equal(sc.repTimes.length, 5); near(sc.repTimes[2], 3, 0.1);
  assert.equal(sc.totalFor(6), null);
});

test('small movements and noise are not stands; a person who never rises gives no start', () => {
  const sc = new StandCounter(400, 200);
  for (let t = 0; t < 5000; t += 33) sc.add(t, 400 - 15 * Math.sin(t / 200)); // shoulders move by under 0.1 trunk length
  assert.equal(sc.count, 0); assert.equal(sc.startT, null);
  assert.equal(sc.add(6000, null), null);
});

test('rising halfway and sitting back is not counted', () => {
  const sc = new StandCounter(400, 200);
  for (let t = 0; t < 3000; t += 33) sc.add(t, 400 - 0.35 * 200 * mj(t / 1500 < 1 ? t / 1500 : 1));
  assert.equal(sc.count, 0);
});

import { DwellSelector } from '../js/core/holds.js';

test('dwell: holding on one target for the set time presses it once', () => {
  const d = new DwellSelector(1000), A = {}, fired = [];
  for (let i = 0; i < 40; i++) if (d.step(A, 0.05)) fired.push(i);
  assert.deepEqual(fired, [19], 'fires at 1 s and not again while the hand stays');
  assert.equal(d.progress, 0);
});

test('dwell: a short slip keeps the hold, a long one restarts it, and another target starts afresh', () => {
  const A = {}, B = {};
  let d = new DwellSelector(1000, 0.25), fired = 0;
  for (let i = 0; i < 8; i++) d.step(A, 0.05);
  d.step(null, 0.1); d.step(null, 0.1); // 0.2 s away: within the grace
  for (let i = 0; i < 12; i++) fired += d.step(A, 0.05) ? 1 : 0;
  assert.equal(fired, 1);
  d = new DwellSelector(1000, 0.25); fired = 0;
  for (let i = 0; i < 12; i++) d.step(A, 0.05);
  for (let i = 0; i < 8; i++) d.step(null, 0.05); // 0.4 s away
  for (let i = 0; i < 12; i++) fired += d.step(A, 0.05) ? 1 : 0;
  assert.equal(fired, 0, 'restarted, so 0.6 s is not enough');
  d = new DwellSelector(1000); fired = 0;
  for (let i = 0; i < 15; i++) d.step(A, 0.05);
  for (let i = 0; i < 15; i++) fired += d.step(B, 0.05) ? 1 : 0;
  assert.equal(fired, 0, 'moving to another target restarts the clock');
});

test('dwell: pressing the same target again needs the hand to leave it first', () => {
  const A = {}, d = new DwellSelector(500, 0.2);
  let n = 0;
  for (let i = 0; i < 40; i++) n += d.step(A, 0.05) ? 1 : 0;
  assert.equal(n, 1);
  for (let i = 0; i < 6; i++) d.step(null, 0.05); // away for 0.3 s
  for (let i = 0; i < 40; i++) n += d.step(A, 0.05) ? 1 : 0;
  assert.equal(n, 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from '../js/core/validation.js';

const P = (x, y, z = 0, vis = 1) => ({ x, y, z, v: vis });
const near = (a, b, e = 0.2) => assert.ok(a != null && Math.abs(a - b) <= e, `${a} is not near ${b}`);
const rad = d => d * Math.PI / 180;

/** Right arm of a person facing the camera. Shoulder at (200,200), hip straight below. Arm raised sideways by `deg`. */
function sideways(deg, elbowFlex = 0) {
  const sh = P(200, 200), hip = P(200, 400), L = 100;
  const el = P(sh.x - L * Math.sin(rad(deg)), sh.y + L * Math.cos(rad(deg)), 0);
  // forearm continues the upper arm, bent by elbowFlex further upward
  const dir = rad(deg - elbowFlex);
  const wr = P(el.x - L * Math.sin(dir), el.y + L * Math.cos(dir), 0);
  return { rsh: sh, rel: el, rwr: wr, rhip: hip };
}
const world = p => Object.fromEntries(Object.entries(p).map(([k, q]) => [k, { x: q.x / 1000, y: q.y / 1000, z: q.z / 1000, v: q.v }]));

test('shoulder angle matches the reference convention: 0 by the side, 90 horizontal', () => {
  for (const d of [0, 30, 60, 90, 120, 170]) {
    const p = sideways(d), m = v.measureAngle('abduction', p, world(p), 'right');
    near(m.a2, d); near(m.a3, d);
  }
});

test('elbow angle is reported as flexion: 0 straight, bigger when bent', () => {
  for (const f of [0, 30, 90, 120]) {
    const p = sideways(0, f), m = v.measureAngle('elbow', p, world(p), 'right');
    near(m.a2, f); near(m.a3, f);
  }
});

test('an arm pointing toward the camera is under-read in 2D but not in 3D', () => {
  // trunk straight down; the arm points sideways, down and toward the camera: truly 60 degrees from the trunk, but the picture shows only 45
  const sh = P(0, 0, 0), hip = P(0, 1, 0), el = P(-0.5, 0.5, 0.7071);
  const pose = { rsh: sh, rel: el, rhip: hip }, m = v.measureAngle('abduction', pose, pose, 'right');
  near(m.a2, 45); near(m.a3, 60);
});

test('joints that are not seen give null, never 0', () => {
  const p = sideways(60); p.rel.v = 0.1;
  const m = v.measureAngle('abduction', p, world(p), 'right');
  assert.equal(m.a2, null); assert.equal(m.a3, null);
  assert.deepEqual(v.measureAngle('abduction', sideways(60), null, 'left'), { a2: null, a3: null });
});

const holdFrames = (fn, { fps = 30, from = 0, to = 5000 } = {}) =>
  Array.from({ length: Math.round((to - from) / 1000 * fps) + 1 }, (_, i) => { const t = from + i * 1000 / fps; return { t, ...fn(t) }; });

test('a steady hold gives the median of the last three seconds, ignoring the settling at the start', () => {
  const s = holdFrames(t => ({ a2: t < 2000 ? 20 + t / 100 : 60 + ((t * 7) % 3 - 1) * 0.5, a3: 61 }));
  const r = v.holdStats(s, 0);
  assert.equal(r.ok, true, r.reasons.join());
  near(r.a2, 60, 0.6); near(r.a3, 61, 0.1); assert.ok(r.sd2 < 1.5); assert.equal(r.fps, 30);
});

test('a hold is refused when the arm wobbles, is hidden or the camera is slow', () => {
  const wobble = v.holdStats(holdFrames(t => ({ a2: 60 + 12 * Math.sin(t / 150), a3: 60 })), 0);
  assert.equal(wobble.ok, false); assert.match(wobble.reasons.join(), /moved too much/);
  const hidden = v.holdStats(holdFrames(t => ({ a2: t % 100 < 70 ? null : 60, a3: null })), 0);
  assert.equal(hidden.ok, false);
  const slow = v.holdStats(holdFrames(() => ({ a2: 60, a3: 60 }), { fps: 8 }), 0);
  assert.equal(slow.ok, false); assert.match(slow.reasons.join(), /frames per second/);
  const none = v.holdStats([], 0);
  assert.equal(none.ok, false); assert.equal(none.a2, null);
});

test('the trial order is fixed by the participant code, covers every angle, and keeps tests together', () => {
  const a = v.makePlan({ code: 'V01', tests: ['abduction', 'elbow'], repeats: 2 }), b = v.makePlan({ code: 'V01', tests: ['abduction', 'elbow'], repeats: 2 });
  assert.deepEqual(a, b);
  assert.equal(a.length, 2 * 2 * 4 * 2);
  assert.equal(new Set(a.map(x => x.key)).size, a.length);
  assert.ok(a.slice(0, 16).every(x => x.test === 'abduction') && a.slice(16).every(x => x.test === 'elbow'));
  assert.notDeepEqual(a.map(x => x.target), v.makePlan({ code: 'V02', tests: ['abduction', 'elbow'], repeats: 2 }).map(x => x.target));
  const right = a.filter(x => x.test === 'abduction' && x.side === 'right');
  assert.deepEqual(right.map(x => x.target).sort((x, y) => x - y), [30, 30, 60, 60, 90, 90, 120, 120]);
});

test('the export has the participant code only and blocks spreadsheet formulas', () => {
  const csv = v.trialsToCsv([{ code: 'V01', date: '2026-12-18', test: 'abduction', side: 'right', target: 60, repeat: 1, tool: 'goniometer', reference: 58, a2: 59.4, a3: 61, sd2: 1.2, sd3: 1.5, frames: 90, fps: 30, visiblePct: 100, brightness: 120, scalePct: 25, tilt: 1, attempts: 1 },
    { code: '=cmd', test: 'elbow', side: 'left', target: 30, repeat: 1, tool: 'jig', reference: 31, a2: null }]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('participantCode,date,test,view,side,target'));
  assert.ok(lines[1].startsWith('V01,2026-12-18,abduction,front,right,60,1,goniometer,58,59.4,61'));
  assert.ok(lines[2].startsWith("'=cmd"));
});

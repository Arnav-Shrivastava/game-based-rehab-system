import test from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../js/core/kinematics.js';

const near = (a, b, e = 0.01) => assert.ok(a != null && Math.abs(a - b) <= e, `${a} is not near ${b}`);
const FS = 30, L = 100;
const P = (x, y, v = 1) => ({ x, y, v });
const mj = t => { t = Math.min(1, Math.max(0, t)); return 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5; };

/**
 * A person facing the camera, hips straight below the shoulders. The person's RIGHT arm
 * (image left) is raised sideways by `deg(t)` degrees; `lean` slides the shoulders sideways.
 */
function body(deg, { lean = 0, vis = 1 } = {}) {
  const th = deg * Math.PI / 180, sh = P(200 + lean, 200), el = P(sh.x - L * Math.sin(th), 200 + L * Math.cos(th), vis);
  return { lsh: P(300 + lean, 200), rsh: sh, lhip: P(300, 400), rhip: P(200, 400), lel: P(300, 300), lwr: P(300, 400),
    rel: el, rwr: P(el.x - L * Math.sin(th), el.y + L * Math.cos(th), vis) };
}
const clip = (seconds, deg, opts = {}, fps = FS) =>
  Array.from({ length: Math.round(seconds * fps) + 1 }, (_, i) => ({ t: 1000 + i * 1000 / fps, pose: body(deg(i / fps / seconds), typeof opts === 'function' ? opts(i / fps / seconds) : opts) }));

test('a smooth raise from 0 to 90 degrees', () => {
  const m = k.repMetrics(clip(1.2, u => 90 * mj(u)), { side: 'right' });
  assert.equal(m.ok, true, m.flags.join());
  near(m.rom, 90, 3); near(m.peakAngle, 90, 3); near(m.minAngle, 0, 3);
  assert.equal(m.velPeaks, 1);
  assert.ok(m.sparc < -1 && m.sparc > -2.3, 'sparc ' + m.sparc);
  assert.ok(m.moveTime > 0.5 && m.moveTime < 1.3, 'move time ' + m.moveTime);
  near(m.pathRatio, 1.11, 0.12); // the hand travels along an arc, not a straight line
  near(m.trunkLean, 0, 0.5);
  assert.ok(m.peakSpeed > 0);
});

test('a stop-start raise is less smooth than a continuous one', () => {
  const steps = u => 90 * (mj(u * 3) / 3 + (u > 0.33 ? mj(u * 3 - 1) / 3 : 0) + (u > 0.66 ? mj(u * 3 - 2) / 3 : 0));
  const smooth = k.repMetrics(clip(2, u => 90 * mj(u)), { side: 'right' });
  const jerky = k.repMetrics(clip(2, u => steps(u)), { side: 'right' });
  assert.ok(jerky.sparc < smooth.sparc - 0.3, `${jerky.sparc} vs ${smooth.sparc}`);
  assert.ok(jerky.velPeaks > smooth.velPeaks);
});

test('the tail of the last movement and a rest before the raise are not part of the raise', () => {
  const clean = k.repMetrics(clip(1.2, u => 90 * mj(u)), { side: 'right' });
  // 0.5 s finishing a lowering, 0.8 s still, then the raise (what the arm raise records from the cue).
  const angle = t => t < 0.5 ? 35 * (1 - mj(t / 0.5)) : t < 1.3 ? 0 : 90 * mj((t - 1.3) / 1.2);
  const withTail = k.repMetrics(Array.from({ length: Math.round(2.5 * FS) + 1 }, (_, i) => ({ t: 1000 + i * 1000 / FS, pose: body(angle(i / FS)) })), { side: 'right' });
  assert.equal(withTail.velPeaks, 1);
  near(withTail.sparc, clean.sparc, 0.2);
  near(withTail.moveTime, clean.moveTime, 0.25);
});

test('a reach that ends at full speed (a touch) still counts one speed peak', () => {
  const m = k.repMetrics(clip(1, u => 90 * u * u), { side: 'right' });
  assert.equal(m.velPeaks, 1);
});

test('leaning the body is reported as trunk movement', () => {
  const still = k.repMetrics(clip(1.2, u => 90 * mj(u)), { side: 'right' });
  const lean = k.repMetrics(clip(1.2, u => 90 * mj(u), u => ({ lean: 35 * mj(u) })), { side: 'right' });
  near(still.trunkLean, 0, 0.5);
  near(lean.trunkLean, 9.9, 1.2);
});

test('a hidden arm marks the repetition as not clean, never as zero', () => {
  const frames = clip(1.2, u => 90 * mj(u)).map((f, i) => i % 2 ? { ...f, pose: body(0, { vis: 0.1 }) } : f);
  const m = k.repMetrics(frames, { side: 'right' });
  assert.equal(m.ok, false);
  assert.ok(m.flags.some(f => /out of view/.test(f)));
  assert.equal(k.repMetrics(clip(0.1, () => 0), { side: 'right' }).rom, null);
});

test('no movement is not a movement', () => {
  const m = k.repMetrics(clip(1, () => 40), { side: 'right' });
  assert.equal(m.peakSpeed === null || m.peakSpeed < 0.05, true);
});

test('session summary: clean reps only, fatigue, left/right', () => {
  const rep = (rom, side = 'right', okk = true) => ({ side, ok: okk, rom, peakSpeed: rom / 50, moveTime: 1, sparc: -1.5, velPeaks: 1, pathRatio: 1.1, trunkLean: 2 });
  const falling = [90, 88, 85, 80, 70, 60, 55, 50, 45].map(v => rep(v));
  const s = k.sessionSummary([...falling, rep(10, 'right', false)]);
  assert.equal(s.repsGood, 9); assert.equal(s.repsTotal, 10);
  near(s.romMean, 69, 1);
  assert.ok(s.fatigueRomPct < -30, 'fatigue ' + s.fatigueRomPct);
  const both = k.sessionSummary([rep(80, 'left'), rep(60, 'right')]);
  assert.equal(both.romSymmetry, 75);
  const none = k.sessionSummary([]);
  assert.equal(none.romMean, null); assert.equal(none.repsGood, 0); assert.equal(none.fatigueRomPct, null);
});

test('marker windows pair a start with its own end', () => {
  const w = k.windowsFromMarkers([
    { t: 0, type: 'target', data: { id: 1, side: 'left' } }, { t: 10, type: 'target', data: { id: 2 } },
    { t: 50, type: 'hit', data: { id: 2, side: 'right' } }, { t: 90, type: 'hit', data: { id: 1, side: 'left' } },
    { t: 95, type: 'hit', data: { id: 9 } }], 'target', 'hit');
  assert.deepEqual(w.map(x => [x.t0, x.t1]), [[10, 50], [0, 90]]);
  assert.equal(w[1].end.side, 'left');
});

test('reach direction: straight out is 0, up is 90, and the left/right sides match', () => {
  const p = side => ({ lsh: P(300, 200), rsh: P(200, 200), lhip: P(300, 400), rhip: P(200, 400), lwr: P(300 + side.l[0], 200 + side.l[1]), rwr: P(200 + side.r[0], 200 + side.r[1]) });
  const r = k.reachDirection(p({ l: [0, 0], r: [-200, 0] }), 'right'); // right arm, out to the image left
  near(r.dir, 0, 1); near(r.dist, 2, 0.05);
  near(k.reachDirection(p({ l: [150, -150], r: [0, 0] }), 'left').dir, 45, 1); // left arm out and up
  near(k.reachDirection(p({ l: [0, 0], r: [0, -100] }), 'right').dir, 90, 1);
  assert.equal(k.reachDirection({ lsh: P(1, 1, 0.1) }, 'right'), null);
});

test('session quality names the problem', () => {
  const frames = (fps, n = 60) => Array.from({ length: n }, (_, i) => ({ t: i * 1000 / fps, pose: body(0) }));
  const good = k.sessionQuality(frames(30), { needs: ['lsh', 'rsh'], brightnessMin: 90, width: 640 });
  assert.equal(good.ok, true, good.issues.join());
  const slow = k.sessionQuality(frames(8), { brightnessMin: 90, width: 640 });
  assert.ok(slow.issues.some(i => /frame rate/.test(i)));
  assert.ok(k.sessionQuality(frames(30), { brightnessMin: 30 }).issues.includes('low light'));
  assert.ok(k.sessionQuality(frames(30), { width: 640 * 4 }).issues.some(i => /far/.test(i)));
  assert.equal(k.sessionQuality([], {}).ok, false);
});

test('viewer curves: angle and speed on one grid, gaps left empty', () => {
  const frames = clip(1.2, u => 90 * mj(u)).map((f, i) => i >= 14 && i <= 22 ? { ...f, pose: body(0, { vis: 0.1 }) } : f);
  const v = k.viewSeries(frames, 'right');
  assert.equal(v.t.length, v.angle.length); assert.equal(v.t.length, v.speed.length);
  assert.ok(Math.max(...v.angle.filter(x => x != null)) > 80);
  assert.ok(v.angle.some(x => x == null), 'the hidden stretch stays empty');
  assert.deepEqual(k.viewSeries([], 'right'), { t: [], angle: [], speed: [] });
});

test('lean dynamics: speed towards each side and time to return', () => {
  // right lean of 10 degrees in 0.5 s, held, back in 1 s; left lean of 8 degrees in 1 s, back in 0.5 s. 30 samples per second.
  const lean = t => {
    if (t < 1) return 0;
    if (t < 1.5) return 10 * (t - 1) / 0.5;
    if (t < 2.5) return 10;
    if (t < 3.5) return 10 * (1 - (t - 2.5));
    if (t < 4.5) return 0;
    if (t < 5.5) return -8 * (t - 4.5);
    if (t < 6) return -8 * (1 - (t - 5.5) / 0.5);
    return 0;
  };
  const samples = Array.from({ length: 241 }, (_, i) => ({ t: i * 1000 / 30, lean: lean(i / 30) }));
  const d = k.leanDynamics(samples, { left: 8, right: 10 });
  near(d.speedRight, 20, 3); // 10 degrees in 0.5 s
  near(d.speedLeft, 8, 2);   // 8 degrees in 1 s; coming back to centre is not a lean
  near(d.recoveryRight, 0.8, 0.15); // from the end of the hold (10) down to 20% of 10 = 2 degrees
  assert.ok(d.recoveryLeft > 0 && d.recoveryLeft < 0.7, 'left recovery ' + d.recoveryLeft);
  assert.deepEqual(k.leanDynamics([], { left: 8, right: 10 }), { speedLeft: null, speedRight: null, recoveryLeft: null, recoveryRight: null });
});

test('viewer curve can show the elbow bend instead of the shoulder angle', () => {
  const bent = clip(1.2, () => 0).map((f, i, all) => { // upper arm down, forearm bending up to 90 degrees
    const u = mj(i / (all.length - 1)), d = -90 * u * Math.PI / 180, el = f.pose.rel;
    return { ...f, pose: { ...f.pose, rwr: P(el.x - L * Math.sin(d), el.y + L * Math.cos(d)) } };
  });
  const shoulder = k.viewSeries(bent, 'right'), elbow = k.viewSeries(bent, 'right', 'front', 'elbow');
  assert.ok(Math.max(...shoulder.angle.filter(x => x != null)) < 3, 'the shoulder does not move');
  near(Math.max(...elbow.angle.filter(x => x != null)), 90, 3);
});

test('side-on recordings are judged by trunk length, not by the overlapping shoulders', () => {
  const sideOn = Array.from({ length: 60 }, (_, i) => ({ t: i * 33, pose: {
    lsh: { x: 300, y: 200, v: 1 }, rsh: { x: 301, y: 203, v: 0.2 }, lhip: { x: 300, y: 400, v: 1 }, rhip: { x: 300, y: 400, v: 0.2 } } }));
  const q = k.sessionQuality(sideOn, { view: 'side', brightnessMin: 90, width: 640, height: 480 });
  assert.deepEqual(q.issues, []);
  assert.equal(q.visiblePct, 100);
  assert.equal(q.tiltDeg, null);
  assert.equal(q.distancePct, 42);
  assert.ok(k.sessionQuality(sideOn, { view: 'side', height: 4000, width: 640 }).issues.includes('too far from the camera'));
});

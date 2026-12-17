import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/core/metrics.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);

test('no data is null, never 0 or 100', () => {
  assert.equal(m.mean([]), null);
  assert.equal(m.accuracy(0, 0), null);
  assert.equal(m.accuracy(3, 1), 75);
  assert.equal(m.percentile([], 95), null);
  assert.equal(m.symmetry(null, 4), null);
});

test('joint angles', () => {
  const sh = { x: 0, y: 0 }, hip = { x: 0, y: 100 };
  near(m.shoulderAngle(sh, { x: 0, y: 50 }, hip), 0);
  near(m.shoulderAngle(sh, { x: 50, y: 0 }, hip), 90);
  near(m.shoulderAngle(sh, { x: 0, y: -50 }, hip), 180);
  near(m.elbowAngle(sh, { x: 50, y: 0 }, { x: 100, y: 0 }), 180);
});

test('trunk lean sign: positive is the person\'s right (image left)', () => {
  const body = dx => ({ lsh: { x: 60 + dx, y: 0 }, rsh: { x: 40 + dx, y: 0 }, lhip: { x: 60, y: 100 }, rhip: { x: 40, y: 100 } });
  near(m.trunkLean(body(0)), 0);
  near(m.trunkLean(body(-100)), 45);
  near(m.trunkLean(body(100)), -45);
});

test('side-stepping is not leaning', () => {
  const p = { lsh: { x: 260, y: 0 }, rsh: { x: 240, y: 0 }, lhip: { x: 260, y: 100 }, rhip: { x: 240, y: 100 } };
  near(m.trunkLean(p), 0);
});

test('reach does not change with camera distance', () => {
  const p = k => ({ lsh: { x: 100 * k, y: 0 }, rsh: { x: 0, y: 0 }, lwr: { x: 250 * k, y: 0 } });
  near(m.reach(p(1), 'l'), 1.5);
  near(m.reach(p(0.4), 'l'), 1.5);
});

function trace(fps, yOf) {
  const path = Array.from({ length: 201 }, (_, i) => ({ x: i * 4, y: 300 }));
  const tr = new m.TraceMeter(path, 40, 600);
  for (let t = 0; t <= 8000; t += 1000 / fps) tr.add(t, { x: t / 10, y: yOf(t) });
  return tr.summary();
}
test('trace result is the same at 30, 60 and 144 fps', () => {
  const y = t => t > 2000 && t < 4000 ? 380 : 300;
  const [a, b, c] = [30, 60, 144].map(f => trace(f, y));
  near(a.accuracy, b.accuracy, 2); near(b.accuracy, c.accuracy, 2);
  near(a.outsideSec, c.outsideSec, 0.1);
});
test('jitter per second is frame-rate independent and ignores tiny noise', () => {
  const shake = t => 300 + 10 * Math.sin(2 * Math.PI * 2 * t / 1000);
  near(trace(60, shake).jitterPerSec, 4, 0.3);
  near(trace(144, shake).jitterPerSec, 4, 0.3);
  assert.equal(trace(60, t => 300 + Math.sin(t)).jitterPerSec, 0);
});
test('jumping straight to the end does not count as finishing', () => {
  const path = Array.from({ length: 201 }, (_, i) => ({ x: i * 4, y: 300 }));
  const tr = new m.TraceMeter(path, 40, 600);
  tr.add(0, path[0]); tr.add(100, path[200]); tr.add(200, path[200]);
  assert.equal(tr.done, false);
});
test('never touching the path gives no score', () => {
  const tr = new m.TraceMeter([{ x: 0, y: 0 }, { x: 100, y: 0 }], 10, 600);
  tr.add(0, { x: 500, y: 500 });
  assert.equal(tr.summary().accuracy, null);
});

test('clock stops while paused', () => {
  let t = 0; const c = new m.GameClock(() => t);
  c.start(); t = 1000; c.pause(); t = 9000; c.start(); t = 9500;
  assert.equal(c.now, 1500);
});
test('mirrored view puts the person\'s right hand on the right of the screen', () => {
  const v = m.coverView(640, 480, 1280, 960);
  assert.deepEqual(v.map({ x: 0, y: 0 }), { x: 1280, y: 0 });
});

test('trace: time resting on the start is not counted as tracing', () => {
  const path = Array.from({ length: 101 }, (_, i) => ({ x: i * 5, y: 100 }));
  const run = rest => {
    const tr = new m.TraceMeter(path, 40, 600);
    let t = 0;
    for (let i = 0; i < rest; i++) tr.add(t += 50, { x: 2, y: 100 }); // resting on the start circle
    for (let i = 0; i <= 100; i++) tr.add(t += 50, { x: i * 5, y: 100 }); // then tracing exactly along the path
    return tr.summary();
  };
  const quick = run(0), rested = run(100); // 5 s of rest
  assert.ok(quick.activeSec > 0);
  assert.ok(Math.abs(rested.activeSec - quick.activeSec) < 0.3, `${rested.activeSec} vs ${quick.activeSec}`);
  assert.ok(Math.abs(rested.deviationPct - quick.deviationPct) < 0.2);
  assert.ok(rested.restSec >= 4.5, 'rest reported ' + rested.restSec);
  assert.ok(rested.speedPct > 0 && Math.abs(rested.speedPct - quick.speedPct) < 3);
  // standing still for ever on the start gives no number, not a perfect score
  const still = new m.TraceMeter(path, 40, 600);
  for (let i = 0; i < 100; i++) still.add(i * 50, { x: 2, y: 100 });
  assert.equal(still.summary().accuracy, null);
});

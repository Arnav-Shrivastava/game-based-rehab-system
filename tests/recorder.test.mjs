import test from 'node:test';
import assert from 'node:assert/strict';
import { Recorder, decodeFrames, traceToJson, traceFromJson, JOINTS } from '../js/core/recorder.js';
import { poseFromLandmarks } from '../js/games/tracker.js';
import { Traces } from '../js/traces.js';

const sample = (t, dx = 0) => {
  const pose = {}, world = {};
  JOINTS.forEach((k, i) => { pose[k] = { x: 100 + i * 20 + dx, y: 50 + i * 10, v: i % 2 ? 0.9 : 0.3 }; world[k] = { x: i / 10, y: -i / 20, z: 0.05 * i }; });
  return { t, w: 640, h: 480, pose, world };
};

test('recording round trip keeps positions to a fraction of a pixel', () => {
  const r = new Recorder();
  for (let i = 0; i < 90; i++) r.add(i * 33.3, sample(i * 33.3 + 5, i));
  r.add(3000, sample(89 * 33.3 + 5, 89)); // the same tracker sample seen twice is stored once
  r.mark(500, 'rep-start', { id: 1 });
  const trace = r.finish({ game: 'raise' });
  assert.equal(trace.n, 90);
  const f = decodeFrames(trace, { world: true });
  assert.equal(f.length, 90);
  assert.ok(Math.abs(f[10].pose.lsh.x - (100 + 1 * 20 + 10)) < 0.1);
  assert.ok(Math.abs(f[10].pose.lsh.y - 60) < 0.1);
  assert.ok(Math.abs(f[10].pose.lsh.v - 0.9) < 0.01);
  assert.ok(Math.abs(f[5].t - 5 * 33.3) < 0.05);
  assert.ok(Math.abs(f[3].world.rsh.z - 0.1) < 0.001);
  assert.deepEqual(trace.markers[0], { t: 500, type: 'rep-start', data: { id: 1 } });
});

test('about 5 kilobytes per second at 30 frames per second, including the 3D points', () => {
  const r = new Recorder();
  for (let i = 0; i < 300; i++) r.add(i * 33, sample(i * 33));
  const t = r.finish(), bytes = t.T.byteLength + t.XY.byteLength + t.V.byteLength + t.W.byteLength;
  assert.ok(bytes / 10 < 5200, `${bytes / 10} bytes per second`);
});

test('JSON file form round trips, and damaged files are refused', () => {
  const r = new Recorder();
  for (let i = 0; i < 20; i++) r.add(i * 33, sample(i * 33 + 1, i));
  const trace = { ...r.finish({ game: 'raise' }), sessionId: 'S1', patientId: 'P1' };
  const text = JSON.stringify(traceToJson(trace));
  const back = traceFromJson(JSON.parse(text));
  assert.equal(back.n, 20);
  assert.deepEqual(Array.from(back.XY), Array.from(trace.XY));
  assert.deepEqual(Array.from(back.W), Array.from(trace.W));
  assert.throws(() => traceFromJson({ version: 1, sessionId: 'x', n: 5, meta: { joints: JOINTS }, T: '', XY: '', V: '' }));
  assert.throws(() => traceFromJson({}));
});

test('a recording without 3D points is stored without them', () => {
  const r = new Recorder();
  const s = sample(1); delete s.world;
  r.add(0, s);
  const t = r.finish();
  assert.equal(t.W, null); assert.equal(t.meta.hasWorld, false);
});

test('landmarks become named pixel points', () => {
  const marks = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, visibility: 0.8, z: 0 }));
  const { pose, world } = poseFromLandmarks(marks, 640, 480, marks);
  assert.equal(pose.lsh.x, 0.11 * 640); assert.equal(pose.lkn.x, 0.25 * 640); assert.equal(pose.ran.v, 0.8);
  assert.equal(world.rwr.x, 0.16);
  assert.equal(poseFromLandmarks(marks, 640, 480).world, null);
});

test('the trace store does nothing, safely, where there is no IndexedDB', async () => {
  assert.equal(await Traces.get('x'), null);
  assert.equal(await Traces.count(), 0);
  await Traces.removeForPatient('p'); await Traces.clear(); await Traces.put({ sessionId: 'x' });
  await assert.rejects(() => Traces.importAll({}));
});

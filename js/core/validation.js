/**
 * Angle validation: collecting paired readings (the app's angle versus a reference tool such as a goniometer).
 * Pure functions, no camera and no page. See METRICS.md and Docs/05_Ethics_Aster for the protocol.
 *
 * Angles use the reference tool's convention so the two numbers can be compared directly:
 *  - shoulder (sideways or forward): 0 = arm hanging by the side, 90 = arm horizontal
 *  - elbow flexion: 0 = straight arm, larger = more bent
 */
import { shoulderAngle, elbowAngle, percentile, round, dist, mid } from './metrics.js';
import { csvCell } from './progress.js';

export const HOLD_MS = 5000;     // how long the arm is held
export const WINDOW_MS = 3000;   // the last part of the hold that is measured
export const SIDES = { left: 'l', right: 'r' };
/** Limits for accepting a hold. Design choices, not published values. */
export const LIMITS = { sdMax: 5, visibleMin: 80, fpsMin: 10, samplesMin: 12 };
const VIS = 0.5;

export const TESTS = {
  abduction: { label: 'Shoulder raised to the side', view: 'front', joints: ['sh', 'el', 'hip'], angles: [30, 60, 90, 120],
    reference: 'Shoulder abduction. 0 degrees = arm by the side.', body: 'Face the camera. Raise the arm out to the side.' },
  flexion: { label: 'Shoulder raised forward', view: 'side', joints: ['sh', 'el', 'hip'], angles: [30, 60, 90, 120],
    reference: 'Shoulder flexion. 0 degrees = arm by the side.', body: 'Stand side-on to the camera, the tested arm nearest to it. Raise the arm forward.' },
  elbow: { label: 'Elbow bend', view: 'side', joints: ['sh', 'el', 'wr'], angles: [30, 60, 90, 120],
    reference: 'Elbow flexion. 0 degrees = straight arm.', body: 'Stand side-on to the camera, the tested arm nearest to it. Upper arm by the side, bend the elbow.' },
};
export const TOOLS = { goniometer: 'Goniometer', inclinometer: 'Phone inclinometer', jig: 'Fixed jig or protractor board' };

const seen = (p, ...ks) => !!p && ks.every(k => p[k] && p[k].v >= VIS);
const vec3 = (a, b) => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
function angle3(u, v) {
  const m = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  if (!m) return null;
  return Math.acos(Math.min(1, Math.max(-1, (u.x * v.x + u.y * v.y + u.z * v.z) / m))) * 180 / Math.PI;
}

/** The app's angle for one frame, in the reference convention. a2 = from the picture, a3 = from MediaPipe's 3D points. Null if not seen. */
export function measureAngle(test, pose, world, side) {
  const t = TESTS[test], c = SIDES[side];
  if (!t || !c) return { a2: null, a3: null };
  const [a, b, d] = t.joints.map(j => c + j);
  const out = { a2: null, a3: null };
  if (seen(pose, a, b, d)) {
    out.a2 = test === 'elbow' ? 180 - elbowAngle(pose[a], pose[b], pose[d]) : shoulderAngle(pose[a], pose[b], pose[d]);
  }
  if (seen(world, a, b, d)) {
    const v = test === 'elbow' ? angle3(vec3(world[b], world[a]), vec3(world[b], world[d])) : angle3(vec3(world[a], world[d]), vec3(world[a], world[b]));
    out.a3 = v == null ? null : test === 'elbow' ? 180 - v : v;
  }
  return out;
}

const median = xs => { const v = xs.filter(x => x != null && Number.isFinite(x)); return v.length ? percentile(v, 50) : null; };
function sdOf(xs) {
  const v = xs.filter(x => x != null && Number.isFinite(x));
  if (v.length < 2) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

/**
 * Summary of one hold. samples: [{ t, a2, a3, brightness?, scalePct?, tilt? }] with t in ms.
 * Uses the last WINDOW_MS before the hold ends at t0 + HOLD_MS. A reading is accepted only if the arm was
 * still, the joints were seen and the camera kept up. `reasons` says in words why a hold was refused.
 */
export function holdStats(samples, t0, hold = HOLD_MS, win = WINDOW_MS) {
  const w = samples.filter(s => s.t >= t0 + hold - win && s.t <= t0 + hold);
  const valid = w.filter(s => s.a2 != null);
  const span = w.length > 1 ? (w[w.length - 1].t - w[0].t) / 1000 : 0;
  const r = {
    n: valid.length, frames: w.length,
    fps: span > 0 ? round((w.length - 1) / span, 0) : null,
    visiblePct: w.length ? Math.round(100 * valid.length / w.length) : 0,
    a2: round(median(valid.map(s => s.a2)), 1), a3: round(median(w.map(s => s.a3)), 1),
    sd2: round(sdOf(valid.map(s => s.a2)), 1), sd3: round(sdOf(w.map(s => s.a3)), 1),
    brightness: round(Math.min(...w.map(s => s.brightness).filter(x => x != null)), 0),
    scalePct: round(median(w.map(s => s.scalePct)), 0), tilt: round(median(w.map(s => s.tilt)), 1),
    reasons: [],
  };
  if (!Number.isFinite(r.brightness)) r.brightness = null;
  if (r.n < LIMITS.samplesMin) r.reasons.push('the arm was not seen for long enough');
  else if (r.visiblePct < LIMITS.visibleMin) r.reasons.push(`the arm was seen only ${r.visiblePct}% of the time`);
  if (r.fps != null && r.fps < LIMITS.fpsMin) r.reasons.push(`the camera ran at only ${r.fps} frames per second`);
  if (r.sd2 != null && r.sd2 > LIMITS.sdMax) r.reasons.push(`the arm moved too much (${r.sd2} degrees of wobble)`);
  r.ok = r.reasons.length === 0;
  return r;
}

/** Body size as a share of the picture, for the quality record: shoulder width (front) or trunk length (side). */
export function scalePct(view, pose, w, h) {
  if (view === 'side') return seen(pose, 'lsh', 'rsh', 'lhip', 'rhip') ? 100 * dist(mid(pose.lsh, pose.rsh), mid(pose.lhip, pose.rhip)) / h : null;
  return seen(pose, 'lsh', 'rsh') ? 100 * dist(pose.lsh, pose.rsh) / w : null;
}
/** Shoulder-line tilt from horizontal in degrees (front view). */
export const tiltDeg = pose => seen(pose, 'lsh', 'rsh') ? Math.abs(Math.atan2(pose.lsh.y - pose.rsh.y, pose.lsh.x - pose.rsh.x) * 180 / Math.PI) % 180 : null;

/* ---- Trial order ---- */
function mulberry32(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = s => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7);

/**
 * The trials for one participant. Tests stay in the order given (so the camera view changes as little as possible);
 * within a test and arm the target angles are shuffled, so nobody learns the pattern. The same code always gives the same order.
 */
export function makePlan({ code, tests, repeats = 2, sides = ['right', 'left'] }) {
  const rnd = mulberry32(hash(code)), plan = [];
  for (const test of tests) for (const side of sides) {
    const items = [];
    for (let rep = 1; rep <= repeats; rep++) for (const target of TESTS[test].angles) items.push({ test, side, target, repeat: rep });
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    plan.push(...items);
  }
  return plan.map(p => ({ ...p, key: `${p.test}|${p.side}|${p.target}|${p.repeat}` }));
}

/* ---- Export ---- */
export const CSV_COLUMNS = ['participantCode', 'date', 'test', 'view', 'side', 'target', 'repeat', 'referenceTool', 'referenceAngle',
  'appAngle2d', 'appAngle3d', 'sd2d', 'sd3d', 'frames', 'fps', 'visiblePct', 'brightness', 'bodySizePct', 'tiltDeg', 'attempts'];

/** One row per accepted trial. Participant code only: no name or other personal detail is ever stored. */
export function trialsToCsv(trials) {
  const rows = trials.map(t => [t.code, t.date, t.test, TESTS[t.test]?.view, t.side, t.target, t.repeat, t.tool, t.reference,
    t.a2, t.a3, t.sd2, t.sd3, t.frames, t.fps, t.visiblePct, t.brightness, t.scalePct, t.tilt, t.attempts]);
  return [CSV_COLUMNS, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/**
 * Measurement maths. Pure functions and small accumulators: no DOM, no camera.
 * Points are {x, y} in unmirrored image pixels (x right, y down) unless noted.
 * In that space the person's LEFT side is on the image's right.
 */

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** All summaries return null for "no data" so a missing value is never saved as 0. */
export const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
export function sd(xs) {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
export function percentile(xs, p) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const round = (v, d = 1) => v == null || Number.isNaN(v) ? null : Number(v.toFixed(d));
export const accuracy = (correct, wrong) => correct + wrong > 0 ? Math.round(100 * correct / (correct + wrong)) : null;

function angle(u, v) {
  const m = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
  if (!m) return null;
  return Math.acos(clamp((u.x * v.x + u.y * v.y) / m, -1, 1)) * 180 / Math.PI;
}
const vec = (a, b) => ({ x: b.x - a.x, y: b.y - a.y });

/** 2-D shoulder elevation: angle between trunk (shoulder to hip) and upper arm. 0 = arm by side. */
export const shoulderAngle = (shoulder, elbow, hip) => angle(vec(shoulder, hip), vec(shoulder, elbow));
/** 180 = straight arm. */
export const elbowAngle = (shoulder, elbow, wrist) => angle(vec(elbow, shoulder), vec(elbow, wrist));
/** Trunk side-lean in degrees from vertical. Positive = towards the person's right. */
export function trunkLean(p) {
  const s = mid(p.lsh, p.rsh), h = mid(p.lhip, p.rhip);
  return -Math.atan2(s.x - h.x, h.y - s.y) * 180 / Math.PI;
}
export const shoulderWidth = p => dist(p.lsh, p.rsh);
/** Hand-to-shoulder distance in shoulder widths (independent of screen and camera distance). */
export const reach = (p, side) => {
  const sw = shoulderWidth(p);
  return sw ? dist(p[side + 'wr'], p[side + 'sh']) / sw : null;
};
/** 100 = both sides equal. */
export function symmetry(a, b) {
  if (a == null || b == null || Math.max(a, b) <= 0) return null;
  return Math.round(100 * Math.max(0, Math.min(a, b)) / Math.max(a, b));
}

/** Counts direction changes whose swing exceeds `threshold`; frame-rate independent. */
export class ReversalCounter {
  constructor(threshold) { this.th = threshold; this.dir = 0; this.ext = null; this.count = 0; }
  add(v) {
    if (this.ext == null) { this.ext = this.lo = this.hi = v; return; }
    if (this.dir === 0) {
      this.lo = Math.min(this.lo, v); this.hi = Math.max(this.hi, v);
      if (v - this.lo > this.th) { this.dir = 1; this.ext = v; }
      else if (this.hi - v > this.th) { this.dir = -1; this.ext = v; }
    } else if ((v - this.ext) * this.dir > 0) this.ext = v;
    else if (Math.abs(v - this.ext) > this.th) { this.dir = -this.dir; this.ext = v; this.count++; }
  }
}

/**
 * Follows a pointer along a sampled path using real elapsed time.
 * Distances are in path units; `height` is the arena height in the same units.
 */
export class TraceMeter {
  constructor(path, tolerance, height) {
    this.path = path; this.tol = tolerance; this.h = height;
    this.idx = 0; this.started = false; this.lastT = null;
    this.inside = 0; this.outside = 0; this.devSum = 0;
    this.jitter = new ReversalCounter(height * 0.006);
    this.firstContact = null;
    this.moving = false; this.moveStart = null; this.origin = null; this.rest = 0; this.pathLen = 0; this.prev = null;
  }
  /** t in ms of active game time. Returns {inside, progress}. */
  add(t, p) {
    const window = Math.ceil(this.path.length * 0.08);
    const end = Math.min(this.path.length - 1, this.idx + window);
    let best = this.idx, bd = Infinity;
    for (let i = Math.max(0, this.idx - window); i <= end; i++) {
      const d = dist(p, this.path[i]);
      if (d < bd) { bd = d; best = i; }
    }
    const isIn = bd <= this.tol;
    if (!this.started) {
      if (dist(p, this.path[0]) > this.tol * 1.2) return { inside: false, progress: 0 };
      this.started = true; this.firstContact = t; this.lastT = t; this.origin = p;
      return { inside: true, progress: 0 };
    }
    // Time resting on the start is not tracing. Measuring begins when the pointer first moves away from where it landed.
    if (!this.moving) {
      if (dist(p, this.origin) <= this.tol * 0.5) { this.rest += clamp(t - this.lastT, 0, 250); this.lastT = t; return { inside: true, progress: 0 }; }
      this.moving = true; this.moveStart = t; this.lastT = t; this.prev = this.origin;
    }
    const dt = clamp(t - this.lastT, 0, 250);
    this.lastT = t;
    this.pathLen += dist(p, this.prev); this.prev = p;
    if (isIn) { this.inside += dt; if (best > this.idx) this.idx = best; } else this.outside += dt;
    this.devSum += bd * dt;
    const a = this.path[Math.max(0, best - 1)], b = this.path[Math.min(this.path.length - 1, best + 1)];
    // Perpendicular (not nearest-sample) deviation, so sample spacing adds no false wobble.
    this.jitter.add(((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / (dist(a, b) || 1));
    return { inside: isIn, progress: this.progress };
  }
  get progress() { return this.idx / (this.path.length - 1); }
  get done() { return this.progress >= 0.98; }
  summary() {
    const total = this.inside + this.outside;
    if (!this.started || total <= 0) return { accuracy: null, deviationPct: null, jitterPerSec: null, outsideSec: null, speedPct: null, restSec: round(this.rest / 1000, 1), progress: this.progress, activeSec: 0 };
    return {
      accuracy: Math.round(100 * (this.inside / total) * Math.min(1, this.progress / 0.98)),
      deviationPct: round(100 * this.devSum / total / this.h, 2),
      jitterPerSec: round(this.jitter.count / (total / 1000), 2),
      outsideSec: round(this.outside / 1000, 2),
      speedPct: round(100 * this.pathLen / this.h / (total / 1000), 1), // pointer speed, % of the arena height per second
      restSec: round(this.rest / 1000, 1),
      progress: this.progress, activeSec: total / 1000,
    };
  }
}

/** Game time that stops while paused. */
export class GameClock {
  constructor(source = () => performance.now()) { this.src = source; this.acc = 0; this.t0 = null; }
  start() { if (this.t0 == null) this.t0 = this.src(); }
  pause() { if (this.t0 != null) { this.acc += this.src() - this.t0; this.t0 = null; } }
  get now() { return this.acc + (this.t0 == null ? 0 : this.src() - this.t0); }
}

/** Maps camera pixels to a mirrored, cover-fitted view. */
export function coverView(w, h, aw, ah) {
  const k = Math.max(aw / w, ah / h), ox = (aw - w * k) / 2, oy = (ah - h * k) / 2;
  return { scale: k, map: p => ({ x: aw - (p.x * k + ox), y: p.y * k + oy }) };
}

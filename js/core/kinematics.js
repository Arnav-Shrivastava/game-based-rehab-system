/**
 * Movement-quality measures for one repetition and for a whole session.
 * Pure functions. A "frame" is { t, pose } with t in game-clock ms and pose as the tracker gives it:
 * { lsh: {x, y, v}, ... } in unmirrored image pixels, so the person's LEFT is on the image's right.
 * Hand and body distances are divided by a body scale (shoulder width from the front, trunk length from
 * the side), so numbers do not depend on the screen or camera distance. See METRICS.md for every formula.
 */
import { mean, percentile, round, symmetry, shoulderAngle, elbowAngle, trunkLean, dist, mid } from './metrics.js';
import { resample, longestRun, lowpass, derivative, speedOf, sparc, countPeaks, pathRatio, slope } from './signal.js';

export const HZ = 30;          // grid the analysis runs on
const VIS = 0.5;               // same visibility cut-off as the tracker
const CUT = 6;                 // low-pass cut-off in Hz for reaching movements
const MAX_PAUSE = 0.35;        // seconds; a longer stop starts a new movement
const SIDE = { left: 'l', right: 'r' };
const ok = (p, ...ks) => !!p && ks.every(k => p[k] && p[k].v >= VIS);
const median = xs => percentile(xs.filter(x => x != null), 50);

export function bodyScale(p, view = 'front') {
  if (view === 'side') {
    if (ok(p, 'lsh', 'rsh', 'lhip', 'rhip')) return dist(mid(p.lsh, p.rsh), mid(p.lhip, p.rhip));
    const c = ['l', 'r'].find(x => ok(p, x + 'sh', x + 'hip')); // side-on the far shoulder or hip is often hidden
    return c ? dist(p[c + 'sh'], p[c + 'hip']) : null;
  }
  return ok(p, 'lsh', 'rsh') ? dist(p.lsh, p.rsh) : null;
}

/** Frames whose time lies in [t0, t1]. */
export const slice = (frames, t0, t1) => frames.filter(f => f.t >= t0 && f.t <= t1);

/** Pairs start and end markers (same id) into time windows. Unfinished starts are dropped. */
export function windowsFromMarkers(markers, startType, endType, key = 'id') {
  const open = new Map(), out = [];
  for (const m of markers) {
    const id = m.data?.[key];
    if (m.type === startType) open.set(id, m);
    else if (m.type === endType && open.has(id)) {
      const s = open.get(id);
      open.delete(id);
      out.push({ t0: s.t, t1: m.t, start: s.data || {}, end: m.data || {} });
    }
  }
  return out;
}

/** Where a hand is relative to its shoulder: direction (0 = straight out, 90 = up, -90 = down) and distance in body scale. */
export function reachDirection(p, side, view = 'front') {
  const c = SIDE[side], sc = bodyScale(p, view);
  if (!sc || !ok(p, c + 'sh', c + 'wr', 'lsh', 'rsh')) return null;
  const out = Math.sign(p[c + 'sh'].x - mid(p.lsh, p.rsh).x) || 1;
  const ox = (p[c + 'wr'].x - p[c + 'sh'].x) * out, oy = -(p[c + 'wr'].y - p[c + 'sh'].y);
  return { dir: round(Math.atan2(oy, ox) * 180 / Math.PI, 0), dist: round(Math.hypot(ox, oy) / sc, 2) };
}

const series = (frames, fn) => frames.map(f => { const v = fn(f.pose); return v == null || !Number.isFinite(v) ? null : v; });

/** Smooths the longest gap-free stretch of a series; null outside it. */
function clean(ts, vs) {
  const r = resample(ts, vs, HZ), [a, b] = longestRun(r.v);
  if (b - a < 8) return null;
  return { t0: r.t0 + a * 1000 / HZ, v: lowpass(r.v.slice(a, b), HZ, CUT) };
}

/**
 * Measures one repetition of an arm movement.
 * o: { side: 'left'|'right', view: 'front'|'side' }.
 * Every number is null when the data cannot support it, never 0.
 */
export function repMetrics(frames, o) {
  const c = SIDE[o.side], view = o.view || 'front', n = frames.length;
  const empty = { side: o.side, ok: false, flags: [], rom: null, peakAngle: null, minAngle: null, elbowMin: null, elbowMax: null, peakAngSpeed: null,
    moveTime: null, peakSpeed: null, velPeaks: null, sparc: null, pathRatio: null, trunkLean: null, trunkShift: null, latency: null, fps: null, visiblePct: null };
  if (n < 8) return { ...empty, flags: ['too few frames'] };
  const ts = frames.map(f => f.t), span = (ts[n - 1] - ts[0]) / 1000;
  const fps = span > 0 ? (n - 1) / span : null;
  const need = [c + 'sh', c + 'el', c + 'wr', c + 'hip', 'lsh', 'rsh'];
  const visiblePct = Math.round(100 * frames.filter(f => ok(f.pose, ...need)).length / n);
  const res = { ...empty, fps: round(fps, 0), visiblePct };

  const scales = frames.map(f => bodyScale(f.pose, view)).filter(x => x);
  const sc = median(scales);
  if (!sc) return { ...res, flags: ['body not in view'] };

  // Joint angles over the whole repetition.
  const ang = clean(ts, series(frames, p => ok(p, c + 'sh', c + 'el', c + 'hip') ? shoulderAngle(p[c + 'sh'], p[c + 'el'], p[c + 'hip']) : null));
  if (ang) {
    res.peakAngle = round(Math.max(...ang.v), 0);
    res.minAngle = round(Math.min(...ang.v), 0);
    res.rom = round(Math.max(...ang.v) - Math.min(...ang.v), 0);
    res.peakAngSpeed = round(Math.max(...derivative(ang.v, HZ).map(Math.abs)), 0);
  }
  const elb = clean(ts, series(frames, p => ok(p, c + 'sh', c + 'el', c + 'wr') ? elbowAngle(p[c + 'sh'], p[c + 'el'], p[c + 'wr']) : null));
  if (elb) { res.elbowMin = round(Math.min(...elb.v), 0); res.elbowMax = round(Math.max(...elb.v), 0); }

  // Hand path relative to its own shoulder.
  const hx = clean(ts, series(frames, p => ok(p, c + 'sh', c + 'wr') ? (p[c + 'wr'].x - p[c + 'sh'].x) / sc : null));
  const hy = clean(ts, series(frames, p => ok(p, c + 'sh', c + 'wr') ? (p[c + 'wr'].y - p[c + 'sh'].y) / sc : null));
  if (hx && hy) {
    const a = Math.max(hx.t0, hy.t0), len = Math.min(hx.t0 + hx.v.length * 1000 / HZ, hy.t0 + hy.v.length * 1000 / HZ);
    const m = Math.floor((len - a) * HZ / 1000);
    const ox = Math.round((a - hx.t0) * HZ / 1000), oy = Math.round((a - hy.t0) * HZ / 1000);
    if (m >= 8) {
      const xs = hx.v.slice(ox, ox + m), ys = hy.v.slice(oy, oy + m), sp = speedOf(xs, ys, HZ), top = Math.max(...sp);
      // The movement is the stretch where the hand is faster than 10% of its top speed. Short stops inside it
      // (stop-start movements) stay in; a pause longer than MAX_PAUSE splits it, and the part holding the top speed is measured.
      // So the tail of the previous movement, or a rest before it, is not counted as part of this one.
      const thr = 0.1 * top, pk = sp.indexOf(top), bursts = [];
      for (let i = 0, s = -1; i <= sp.length; i++) {
        const up = i < sp.length && sp[i] > thr;
        if (up && s < 0) s = i;
        if (!up && s >= 0) { bursts.push([s, i - 1]); s = -1; }
      }
      const merged = [];
      for (const b of bursts) {
        const last = merged[merged.length - 1];
        if (last && b[0] - last[1] - 1 <= MAX_PAUSE * HZ) last[1] = b[1]; else merged.push([...b]);
      }
      const [on, off] = merged.find(b => pk >= b[0] && pk <= b[1]) || [pk, pk];
      const win = sp.slice(on, off + 1);
      if (top > 0 && win.length >= 4) {
        res.moveTime = round((off - on + 1) / HZ, 2);
        res.peakSpeed = round(top, 2);
        res.velPeaks = countPeaks([0, ...win, 0]); // zero edges: a reach that ends at full speed (a touch) still has its peak
        res.sparc = round(sparc(win, HZ), 2);
        res.pathRatio = round(pathRatio(xs.slice(on, off + 1), ys.slice(on, off + 1)), 2);
        res.latency = Math.round(a + on * 1000 / HZ - ts[0]);
      }
    }
  }

  // Body movement during the repetition (a sign of compensating).
  const leans = frames.filter(f => ok(f.pose, 'lsh', 'rsh', 'lhip', 'rhip')).map(f => trunkLean(f.pose));
  if (leans.length >= 5) {
    const start = median(leans.slice(0, 5));
    res.trunkLean = round(Math.max(...leans.map(l => Math.abs(l - start))), 1);
  }
  const shiftX = frames.filter(f => ok(f.pose, 'lsh', 'rsh')).map(f => mid(f.pose.lsh, f.pose.rsh).x / sc);
  if (shiftX.length >= 5) res.trunkShift = round(Math.max(...shiftX) - Math.min(...shiftX), 2);

  if (fps != null && fps < 10) res.flags.push('low frame rate');
  if (visiblePct < 70) res.flags.push('body often out of view');
  if (res.peakSpeed == null) res.flags.push('no clear movement');
  res.ok = res.flags.length === 0;
  return res;
}

/** Summary of many repetitions (only clean ones count). Keys are flat so the Progress table can show them. */
export function sessionSummary(reps) {
  const good = reps.filter(r => r.ok);
  const col = (k, list = good) => list.map(r => r[k]).filter(v => v != null);
  const avg = (k, d = 1) => round(mean(col(k)), d);
  const third = k => {
    const v = col(k);
    if (good.length < 6 || v.length < 6) return null;
    const t = Math.floor(v.length / 3), a = mean(v.slice(0, t)), b = mean(v.slice(-t));
    return a ? Math.round(100 * (b - a) / Math.abs(a)) : null;
  };
  const sideAvg = (side, k) => round(mean(col(k, good.filter(r => r.side === side))), 1);
  const rl = sideAvg('left', 'rom'), rr = sideAvg('right', 'rom');
  const trunk = col('trunkLean');
  return {
    repsGood: good.length, repsTotal: reps.length,
    romMean: avg('rom', 0), moveTimeMean: avg('moveTime', 2), peakSpeedMean: avg('peakSpeed', 2),
    sparcMean: avg('sparc', 2), velPeaksMean: avg('velPeaks', 1), pathRatioMean: avg('pathRatio', 2),
    trunkDispMax: trunk.length ? Math.max(...trunk) : null,
    fatigueRomPct: third('rom'), fatigueSpeedPct: third('peakSpeed'),
    romLeft: rl, romRight: rr, romSymmetry: symmetry(rl, rr),
  };
}

/**
 * Data-quality record for a whole recording. Side-on, the two shoulders overlap, so distance is judged from the
 * shoulder-to-hip length against the picture height (the same limits as the camera check) and tilt is not judged.
 */
export function sessionQuality(frames, { needs = [], brightnessMin = null, width = null, height = null, view = 'front' } = {}) {
  const n = frames.length;
  if (n < 2) return { ok: false, issues: ['no movement recorded'], fps: null, visiblePct: null, tiltDeg: null, distancePct: null, brightness: round(brightnessMin, 0) };
  const span = (frames[n - 1].t - frames[0].t) / 1000, fps = span > 0 ? (n - 1) / span : null;
  const keys = needs.length ? needs : ['lsh', 'rsh'];
  const side = view === 'side';
  const inView = f => side && !needs.length ? ok(f.pose, 'lsh', 'lhip') || ok(f.pose, 'rsh', 'rhip') : ok(f.pose, ...keys);
  const visiblePct = Math.round(100 * frames.filter(inView).length / n);
  const tilts = side ? [] : frames.filter(f => ok(f.pose, 'lsh', 'rsh')).map(f => Math.atan2(f.pose.rsh.y - f.pose.lsh.y, Math.abs(f.pose.rsh.x - f.pose.lsh.x)) * 180 / Math.PI);
  const tiltDeg = tilts.length ? round(median(tilts), 1) : null;
  const sizes = side ? frames.map(f => bodyScale(f.pose, 'side')).filter(x => x) : frames.filter(f => ok(f.pose, 'lsh', 'rsh')).map(f => dist(f.pose.lsh, f.pose.rsh));
  const against = side ? height : width, [near, far] = side ? [12, 60] : [8, 40];
  const distancePct = sizes.length && against ? Math.round(100 * median(sizes) / against) : null;
  const issues = [];
  if (fps != null && fps < 12) issues.push(`low frame rate (${Math.round(fps)} per second)`);
  if (visiblePct < 80) issues.push(`body often out of view (${visiblePct}% visible)`);
  if (brightnessMin != null && brightnessMin < 50) issues.push('low light');
  if (tiltDeg != null && Math.abs(tiltDeg) > 8) issues.push(`camera tilted (${tiltDeg} degrees)`);
  if (distancePct != null && (distancePct < near || distancePct > far)) issues.push(distancePct < near ? 'too far from the camera' : 'too close to the camera');
  return { ok: issues.length === 0, issues, fps: round(fps, 0), visiblePct, tiltDeg, distancePct, brightness: round(brightnessMin, 0) };
}

/**
 * Smoothed angle (shoulder, or elbow bend) and hand-speed curves for the movement viewer, on one even time grid (seconds).
 * Gaps in tracking stay empty (null) instead of being drawn as straight lines.
 */
export function viewSeries(frames, side, view = 'front', joint = 'shoulder') {
  const c = SIDE[side], n = frames.length;
  if (n < 8) return { t: [], angle: [], speed: [] };
  const ts = frames.map(f => f.t), T0 = ts[0], T1 = ts[n - 1], len = Math.floor((T1 - T0) * HZ / 1000) + 1;
  const sc = median(frames.map(f => bodyScale(f.pose, view)).filter(x => x)) || 1;
  const onGrid = vs => {
    const raw = resample(ts, vs, HZ), filled = resample(ts, vs, HZ, 1e9), off = Math.round((raw.t0 - T0) * HZ / 1000), out = new Array(len).fill(null);
    if (filled.v.length < 4) return out;
    const sm = lowpass(filled.v, HZ, CUT);
    for (let i = 0; i < sm.length; i++) if (off + i < len && raw.v[i] != null) out[off + i] = sm[i];
    return out;
  };
  const angle = onGrid(series(frames, joint === 'elbow'
    ? p => ok(p, c + 'sh', c + 'el', c + 'wr') ? 180 - elbowAngle(p[c + 'sh'], p[c + 'el'], p[c + 'wr']) : null // elbow bend: 0 = straight
    : p => ok(p, c + 'sh', c + 'el', c + 'hip') ? shoulderAngle(p[c + 'sh'], p[c + 'el'], p[c + 'hip']) : null));
  const x = onGrid(series(frames, p => ok(p, c + 'sh', c + 'wr') ? (p[c + 'wr'].x - p[c + 'sh'].x) / sc : null));
  const y = onGrid(series(frames, p => ok(p, c + 'sh', c + 'wr') ? (p[c + 'wr'].y - p[c + 'sh'].y) / sc : null));
  const fx = x.map(v => v ?? 0), fy = y.map(v => v ?? 0), sp = speedOf(fx, fy, HZ);
  return {
    t: Array.from({ length: len }, (_, i) => round((T0 + i * 1000 / HZ) / 1000, 2)),
    angle: angle.map(v => v == null ? null : round(v, 1)),
    speed: sp.map((v, i) => x[i] == null || y[i] == null ? null : round(v, 2)),
  };
}

/**
 * Lean speed and recovery for the balance game.
 * samples: [{ t (ms), lean (degrees from the person's own upright; negative = left, positive = right) }].
 * comfort: { left, right } = the comfortable lean range in degrees from calibration.
 * Speed = 90th percentile of the lean change over 250 ms windows while leaning away from upright, in degrees per second, towards each side.
 * Recovery = mean time from the furthest point of a lean (reaching at least half the comfortable range) back to within 20% of it.
 * Null when the data cannot support a number.
 */
export function leanDynamics(samples, comfort) {
  const out = { speedLeft: null, speedRight: null, recoveryLeft: null, recoveryRight: null };
  if (!samples || samples.length < 8) return out;
  const W = 250, left = [], right = [];
  let j = 0;
  for (let i = 0; i < samples.length; i++) {
    while (samples[i].t - samples[j].t > W) j++;
    const dt = samples[i].t - samples[j].t;
    if (dt < W * 0.6) continue;
    const v = (samples[i].lean - samples[j].lean) / (dt / 1000);
    // only leaning away from upright towards a side counts, not coming back to centre
    if (v > 1 && samples[i].lean > 0) right.push(v);
    else if (v < -1 && samples[i].lean < 0) left.push(-v);
  }
  const p90 = xs => xs.length >= 3 ? round(percentile(xs, 90), 0) : null;
  out.speedLeft = p90(left); out.speedRight = p90(right);
  for (const [side, sign, name] of [['left', -1, 'recoveryLeft'], ['right', 1, 'recoveryRight']]) {
    const c = comfort?.[side];
    if (!c) continue;
    const times = [];
    let peakT = null, peak = 0;
    for (const s of samples) {
      const x = sign * s.lean;
      if (x >= 0.5 * c && x >= peak) { peak = x; peakT = s.t; } // a plateau counts until its last moment
      else if (peakT != null && x <= 0.2 * c) { times.push((s.t - peakT) / 1000); peakT = null; peak = 0; }
    }
    if (times.length) out[name] = round(mean(times), 1);
  }
  return out;
}

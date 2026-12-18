/**
 * Turns a movement recording into repetitions and summary measures.
 * Each game marks its repetitions while it runs (see ctx.mark in runner.js); this file cuts the
 * recording at those marks. Pure code: no DOM, no storage.
 */
import { decodeFrames } from './recorder.js';
import { windowsFromMarkers, slice, repMetrics, sessionSummary, sessionQuality, reachDirection } from './kinematics.js';

/** Which games mark repetitions, and how. Other camera games still get a data-quality record. */
export const KINDS = { raise: 'raise', reach: 'reach', bilateral: 'bilateral' };

/** Smaller copy for storage: drops empty values. */
export function compact(rep) {
  const out = {};
  for (const [k, v] of Object.entries(rep)) {
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    out[k] = v;
  }
  return out;
}

export function analyse(trace, gameId, { needs = [], brightnessMin = null, view = 'front' } = {}) {
  const frames = decodeFrames(trace), kind = KINDS[gameId] || null, reps = [];
  const nearest = t => frames.reduce((b, f) => !b || Math.abs(f.t - t) < Math.abs(b.t - t) ? f : b, null);
  if (kind === 'raise') {
    for (const w of windowsFromMarkers(trace.markers, 'rep-start', 'rep-end')) {
      reps.push({ ...repMetrics(slice(frames, w.t0, w.t1), { side: w.start.side }), id: w.start.id, reached: !!w.end.ok, t: Math.round(w.t0) });
    }
  } else if (kind === 'reach') {
    for (const w of windowsFromMarkers(trace.markers, 'target', 'hit')) {
      const side = w.end.side, m = repMetrics(slice(frames, w.t0, w.t1), { side });
      const at = nearest(w.t1), where = at ? reachDirection(at.pose, side) : null;
      reps.push({ ...m, id: w.start.id, ms: Math.round(w.t1 - w.t0), dir: where?.dir ?? null, dist: where?.dist ?? null, t: Math.round(w.t0) });
    }
  } else if (kind === 'bilateral') {
    for (const w of windowsFromMarkers(trace.markers, 'pair', 'done')) {
      for (const side of ['left', 'right']) reps.push({ ...repMetrics(slice(frames, w.t0, w.t1), { side }), id: w.start.id, t: Math.round(w.t0) });
    }
  }
  return {
    reps,
    summary: reps.length ? sessionSummary(reps) : {},
    quality: sessionQuality(frames, { needs, brightnessMin, view, width: trace.meta.w, height: trace.meta.h }),
  };
}

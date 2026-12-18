/**
 * Thumb and index finger measures from the hand tracker. Pure functions.
 * The gap between the two fingertips is divided by the palm length, so it does not depend on distance from the camera.
 * The thresholds are design choices and have not been validated.
 */
import { mean, sd, round } from './metrics.js';

export const gapOf = hand => hand && hand.palm > 0 ? Math.hypot(hand.tip.x - hand.thumb.x, hand.tip.y - hand.thumb.y) / hand.palm : null;

/** Thresholds from the person's own open and closed gap, so a hand that cannot close fully can still pinch. */
export function thresholds(closed, open) {
  const lo = Number.isFinite(closed) ? closed : 0.2, range = Math.max(0.25, (Number.isFinite(open) ? open : 1.1) - lo);
  return { on: lo + 0.3 * range, off: lo + 0.55 * range };
}

/** Turns a stream of gaps into pinch and release events, with a dead band so tracker jitter cannot double-count. */
export class Pinch {
  constructor({ on, off }) { this.on = on; this.off = off; this.closed = false; this.armed = false; }
  /** Returns 'pinch', 'release' or null. A lost hand (null) changes nothing. A hand first seen already closed does not count. */
  add(gap) {
    if (gap == null) return null;
    if (!this.closed && gap <= this.on && this.armed) { this.closed = true; return 'pinch'; }
    if (this.closed && gap >= this.off) { this.closed = false; return 'release'; }
    if (gap >= this.off) this.armed = true;
    return null;
  }
}

/**
 * Summary of a finger-tapping run. samples: [{ t (ms), gap }]. taps: times (ms) of each closing.
 * rate: taps per second between the first and last tap. amp: average widest opening between taps (palm lengths).
 * rhythmCv: spread of the time between taps as % of its average. ampChangePct: last third of openings against the first third.
 */
export function tapSummary(samples, taps) {
  const none = { tapCount: taps.length, tapRate: null, tapAmp: null, tapRhythmCv: null, tapAmpChangePct: null };
  if (taps.length < 3) return none;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]);
  const opens = taps.slice(1).map((t, i) => {
    const between = samples.filter(s => s.gap != null && s.t > taps[i] && s.t < t).map(s => s.gap);
    return between.length ? Math.max(...between) : null;
  }).filter(x => x != null);
  const third = Math.floor(opens.length / 3);
  const first = third >= 1 ? mean(opens.slice(0, third)) : null, last = third >= 1 ? mean(opens.slice(-third)) : null;
  return {
    tapCount: taps.length,
    tapRate: round((taps.length - 1) / ((taps[taps.length - 1] - taps[0]) / 1000), 2),
    tapAmp: round(mean(opens), 2),
    tapRhythmCv: gaps.length >= 2 ? Math.round(100 * sd(gaps) / mean(gaps)) : null,
    tapAmpChangePct: first ? Math.round(100 * (last - first) / first) : null,
  };
}

/** Pure logic for the assessment tests and the angle games. No camera, no page. */
import { percentile, round } from './metrics.js';

/**
 * Notices when a joint angle has been held still.
 * add(t, angle) with t in ms. A hold is reported when the last `spanMs` of readings covers at least 90% of that time
 * and varies by no more than `tol` degrees from top to bottom. Returns { value (median), sd, min, max } or null.
 */
export class HoldDetector {
  constructor(spanMs = 1000, tol = 6) { this.span = spanMs; this.tol = tol; this.pts = []; }
  reset() { this.pts = []; }
  add(t, a) {
    if (a == null) { this.pts = []; return null; } // a lost arm breaks the hold
    this.pts.push({ t, a });
    while (this.pts.length && t - this.pts[0].t > this.span) this.pts.shift();
    if (this.pts.length < 5 || t - this.pts[0].t < this.span * 0.9) return null;
    const v = this.pts.map(p => p.a), min = Math.min(...v), max = Math.max(...v);
    if (max - min > this.tol) return null;
    const m = v.reduce((x, y) => x + y, 0) / v.length;
    return { value: round(percentile(v, 50), 1), sd: round(Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / (v.length - 1)), 1), min, max };
  }
}

/**
 * Counts sit-to-stand repetitions from how high the shoulders are above where they were when seated,
 * measured in trunk lengths (shoulder midpoint to hip midpoint), so it does not depend on camera distance.
 * low: below this the person is seated. high: above this the person is standing. Both are design choices, not validated.
 */
export class StandCounter {
  constructor(baseY, trunk, { low = 0.2, high = 0.5 } = {}) {
    Object.assign(this, { base: baseY, trunk, low, high, state: 'sit', startT: null, stands: [], d: 0 });
  }
  /** t in ms, y = shoulder midpoint height in the picture (down is larger). Returns 'start', 'stand', 'sit' or null. */
  add(t, y) {
    if (y == null || !this.trunk) return null;
    const d = this.d = (this.base - y) / this.trunk;
    if (this.state === 'sit') {
      let ev = null;
      if (d >= this.low && this.startT == null) { this.startT = t; ev = 'start'; }
      if (d >= this.high) { this.state = 'stand'; this.stands.push(t); return 'stand'; }
      return ev;
    }
    if (d <= this.low) { this.state = 'sit'; return 'sit'; }
    return null;
  }
  get count() { return this.stands.length; }
  /** Seconds for every stand: the first from leaving the seat, the others from the previous stand. */
  get repTimes() { return this.stands.map((t, i) => (t - (i ? this.stands[i - 1] : this.startT)) / 1000); }
  /** Seconds from leaving the seat to the n-th stand, or null if not reached. */
  totalFor(n) { return this.stands.length >= n && this.startT != null ? (this.stands[n - 1] - this.startT) / 1000 : null; }
}

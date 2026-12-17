/**
 * Signal maths for movement recordings. Pure functions: no DOM, no camera.
 * Times are in milliseconds unless a name says otherwise. Missing values are null.
 */

/** Linear interpolation onto an even time grid. Gaps longer than maxGap ms stay null. */
export function resample(ts, vs, hz, maxGap = 250) {
  const pts = [];
  for (let i = 0; i < ts.length; i++) if (vs[i] != null && Number.isFinite(vs[i])) pts.push([ts[i], vs[i]]);
  if (pts.length < 2) return { fs: hz, t0: pts.length ? pts[0][0] : 0, v: [] };
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0], dt = 1000 / hz, n = Math.floor((t1 - t0) / dt) + 1;
  const v = new Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * dt;
    while (j < pts.length - 2 && pts[j + 1][0] < t) j++;
    const [ta, va] = pts[j], [tb, vb] = pts[j + 1];
    v[i] = tb - ta > maxGap && t > ta && t < tb ? null : tb === ta ? va : va + (vb - va) * Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
  }
  return { fs: hz, t0, v };
}

/** Longest run of non-null values, as [start, end). */
export function longestRun(v) {
  let best = [0, 0], s = -1;
  for (let i = 0; i <= v.length; i++) {
    const ok = i < v.length && v[i] != null;
    if (ok && s < 0) s = i;
    if (!ok && s >= 0) { if (i - s > best[1] - best[0]) best = [s, i]; s = -1; }
  }
  return best;
}

/**
 * Zero-phase second-order Butterworth low-pass (run forward and backward, so it adds no delay).
 * Because it runs twice, the amplitude at `fc` is about half, not 0.7. Needs gap-free input.
 */
export function lowpass(v, fs, fc = 6) {
  const n = v.length;
  if (n < 4) return v.slice();
  fc = Math.min(fc, fs * 0.4);
  const w = Math.tan(Math.PI * fc / fs), k1 = Math.SQRT2 * w, k2 = w * w, a0 = 1 + k1 + k2;
  const b0 = k2 / a0, b1 = 2 * b0, b2 = b0, a1 = 2 * (k2 - 1) / a0, a2 = (1 - k1 + k2) / a0;
  const pass = x => {
    const y = new Array(x.length);
    let z1 = 0, z2 = 0;
    for (let i = 0; i < x.length; i++) {
      const o = b0 * x[i] + z1;
      z1 = b1 * x[i] - a1 * o + z2;
      z2 = b2 * x[i] - a2 * o;
      y[i] = o;
    }
    return y;
  };
  const pad = Math.min(n - 1, Math.round(fs));
  const ext = [];
  for (let i = pad; i >= 1; i--) ext.push(2 * v[0] - v[i]); // odd reflection keeps the ends smooth
  ext.push(...v);
  for (let i = 1; i <= pad; i++) ext.push(2 * v[n - 1] - v[n - 1 - i]);
  const fwd = pass(ext), back = pass(fwd.reverse()).reverse();
  return back.slice(pad, pad + n);
}

/** Rate of change per second (central differences). */
export function derivative(v, fs) {
  const n = v.length, d = new Array(n);
  if (n < 2) return n ? [0] : [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    d[i] = (v[b] - v[a]) * fs / (b - a);
  }
  return d;
}

export const speedOf = (xs, ys, fs) => {
  const dx = derivative(xs, fs), dy = derivative(ys, fs);
  return dx.map((a, i) => Math.hypot(a, dy[i]));
};

/** In-place radix-2 FFT of a complex signal held as separate real and imaginary arrays. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const xr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const xi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + xr; im[i + k] = ui + xi;
        re[i + k + len / 2] = ur - xr; im[i + k + len / 2] = ui - xi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/**
 * SPARC smoothness (Balasubramanian et al. 2015): the arc length of the normalised speed spectrum.
 * Always negative; nearer 0 is smoother, more negative is less smooth.
 * Takes the speed profile of ONE movement. Returns null if there is too little signal.
 */
export function sparc(speed, fs, { padLevel = 4, fcMax = 10, amp = 0.05 } = {}) {
  if (speed.length < 8 || !(Math.max(...speed) > 0)) return null;
  const nfft = 2 ** (Math.ceil(Math.log2(speed.length)) + padLevel);
  const re = new Array(nfft).fill(0), im = new Array(nfft).fill(0);
  speed.forEach((x, i) => { re[i] = x; });
  fft(re, im);
  const half = nfft / 2, mag = [], freq = [];
  for (let k = 0; k <= half; k++) { mag.push(Math.hypot(re[k], im[k])); freq.push(k * fs / nfft); }
  const top = Math.max(...mag);
  const f = [], m = [];
  for (let k = 0; k < mag.length; k++) if (freq[k] <= fcMax) { f.push(freq[k]); m.push(mag[k] / top); }
  let first = -1, last = -1;
  for (let k = 0; k < m.length; k++) if (m[k] >= amp) { if (first < 0) first = k; last = k; }
  if (first < 0 || last <= first) return null;
  const fs2 = f.slice(first, last + 1), ms = m.slice(first, last + 1), span = fs2[fs2.length - 1] - fs2[0];
  let len = 0;
  for (let k = 1; k < fs2.length; k++) len += Math.hypot((fs2[k] - fs2[k - 1]) / span, ms[k] - ms[k - 1]);
  return -len;
}

/** Number of separate speed peaks: local maxima that are tall and stand out from their surroundings. */
export function countPeaks(v, { heightFrac = 0.1, promFrac = 0.1 } = {}) {
  const top = Math.max(...v);
  if (!(top > 0)) return 0;
  let n = 0;
  for (let i = 1; i < v.length - 1; i++) {
    if (!(v[i] > v[i - 1] && v[i] >= v[i + 1]) || v[i] < heightFrac * top) continue;
    let lo = v[i];
    for (let j = i - 1; j >= 0 && v[j] <= v[i]; j--) lo = Math.min(lo, v[j]);
    let ro = v[i];
    for (let j = i + 1; j < v.length && v[j] <= v[i]; j++) ro = Math.min(ro, v[j]);
    if (v[i] - Math.max(lo, ro) >= promFrac * top) n++;
  }
  return n;
}

/** Length of the path divided by the straight-line distance from start to end. 1 = perfectly straight. */
export function pathRatio(xs, ys) {
  if (xs.length < 2) return null;
  let len = 0;
  for (let i = 1; i < xs.length; i++) len += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  const straight = Math.hypot(xs[xs.length - 1] - xs[0], ys[ys.length - 1] - ys[0]);
  return straight > 1e-9 ? len / straight : null;
}

/** Least-squares slope of values against their position 0, 1, 2... */
export function slope(v) {
  const n = v.length;
  if (n < 2) return null;
  const mx = (n - 1) / 2, my = v.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  v.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; });
  return num / den;
}

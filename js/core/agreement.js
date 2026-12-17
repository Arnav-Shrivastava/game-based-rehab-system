/**
 * Agreement between the app's angle and a reference reading (goniometer or similar).
 * Pure maths, used by tools/analyse_agreement.mjs. Formulas are written out in METRICS.md.
 * Each participant gives several readings, so they are NOT independent: the limits and the confidence interval
 * are estimated with the participant as the unit (Bland & Altman 1999), not by pooling readings as if they were separate people.
 */
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const r = (v, d = 2) => v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d));
/** t value for a two-sided 95% interval. Table for small df, 1.96 beyond 120. */
const T975 = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
export const tCrit = df => df < 1 ? null : df <= 30 ? T975[df] : df <= 40 ? 2.021 : df <= 60 ? 2.000 : df <= 120 ? 1.980 : 1.960;

/**
 * Intraclass correlation, two-way random effects, absolute agreement, single measurement: ICC(2,1) of Shrout & Fleiss 1979
 * (called ICC(A,1) by McGraw & Wong 1996). rows = one array per target; columns = one rater or method each.
 */
export function icc21(rows) {
  const n = rows.length, k = rows[0]?.length;
  if (n < 2 || !k || k < 2 || rows.some(x => x.length !== k || x.some(v => !Number.isFinite(v)))) return null;
  const grand = mean(rows.flat()), rowM = rows.map(mean), colM = Array.from({ length: k }, (_, j) => mean(rows.map(x => x[j])));
  const ssr = k * rowM.reduce((a, m) => a + (m - grand) ** 2, 0), ssc = n * colM.reduce((a, m) => a + (m - grand) ** 2, 0);
  const sst = rows.flat().reduce((a, v) => a + (v - grand) ** 2, 0), sse = sst - ssr - ssc;
  const msr = ssr / (n - 1), msc = ssc / (k - 1), mse = sse / ((n - 1) * (k - 1));
  const den = msr + (k - 1) * mse + k * (msc - mse) / n;
  return den === 0 ? null : (msr - mse) / den;
}

/**
 * One-way variance components of the differences with the participant as the group.
 * groups: array (one per participant) of arrays of differences. Returns the within and between variance.
 */
export function varianceComponents(groups) {
  const g = groups.filter(x => x.length), k = g.length, N = g.reduce((a, x) => a + x.length, 0);
  if (k < 2 || N <= k) return null;
  const grand = g.flat().reduce((a, b) => a + b, 0) / N, gm = g.map(mean);
  const ssb = g.reduce((a, x, i) => a + x.length * (gm[i] - grand) ** 2, 0), ssw = g.reduce((a, x, i) => a + x.reduce((s, v) => s + (v - gm[i]) ** 2, 0), 0);
  const msb = ssb / (k - 1), msw = ssw / (N - k), n0 = (N - g.reduce((a, x) => a + x.length ** 2, 0) / N) / (k - 1);
  return { within: msw, between: Math.max(0, (msb - msw) / n0), k, N };
}

/**
 * Agreement summary. pairs: [{ id (participant), app, ref }]. Differences are app minus reference, so a positive bias means the app reads high.
 * Reports: bias with a 95% interval that respects clustering, mean absolute error, the share of readings within 5 and 10 degrees,
 * 95% limits of agreement from the variance components (within + between participants), the naive pooled limits for comparison, and ICC(2,1).
 */
export function summarise(pairs) {
  const p = pairs.filter(x => Number.isFinite(x.app) && Number.isFinite(x.ref));
  if (!p.length) return { n: 0, participants: 0 };
  const d = p.map(x => x.app - x.ref), N = d.length, bias = mean(d);
  const ids = [...new Set(p.map(x => x.id))], groups = ids.map(id => p.filter(x => x.id === id).map(x => x.app - x.ref));
  const sdPooled = N > 1 ? Math.sqrt(d.reduce((a, v) => a + (v - bias) ** 2, 0) / (N - 1)) : null;
  const vc = varianceComponents(groups), sd = vc ? Math.sqrt(vc.within + vc.between) : sdPooled;
  // cluster-robust standard error of the mean difference (participant totals of deviations)
  let ci = null;
  if (ids.length >= 2) {
    const tot = groups.map(g => g.reduce((a, v) => a + (v - bias), 0));
    const se = Math.sqrt(ids.length / (ids.length - 1) * tot.reduce((a, t) => a + t * t, 0)) / N, t = tCrit(ids.length - 1);
    ci = [bias - t * se, bias + t * se];
  }
  return {
    n: N, participants: ids.length, bias: r(bias), biasCI: ci && ci.map(v => r(v)),
    mae: r(mean(d.map(Math.abs))), within5: Math.round(100 * d.filter(v => Math.abs(v) <= 5).length / N), within10: Math.round(100 * d.filter(v => Math.abs(v) <= 10).length / N),
    sd: r(sd), loa: sd == null ? null : [r(bias - 1.96 * sd), r(bias + 1.96 * sd)],
    sdPooled: r(sdPooled), loaPooled: sdPooled == null ? null : [r(bias - 1.96 * sdPooled), r(bias + 1.96 * sdPooled)],
    icc: r(icc21(p.map(x => [x.app, x.ref])), 3),
  };
}

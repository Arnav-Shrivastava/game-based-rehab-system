import { mean, percentile, round, shoulderAngle, trunkLean, dist, accuracy, clamp } from '../core/metrics.js';
import { seen } from './tracker.js';
import { SIDES } from './body.js';

// Target height as a share of the person's own comfortable maximum.
const LEVEL = { easy: [0.6, 0.75], medium: [0.75, 0.9], hard: [0.85, 1] };
const HOLD_MS = 1000, LIMIT_MS = 20000, REST_ANGLE = 35;

export function create(ctx) {
  const clinical = ctx.options.mode === 'clinical', side = ctx.options.side, c = SIDES[side], reps = ctx.options.reps || 6, [lo, hi] = LEVEL[ctx.difficulty];
  const keys = [c + 'sh', c + 'el', c + 'hip', 'lsh', 'rsh', 'lhip', 'rhip'];
  const angleOf = p => seen(p, ...keys) ? shoulderAngle(p[c + 'sh'], p[c + 'el'], p[c + 'hip']) : null;
  let rid = 0, done = 0, correct = 0, wrong = 0, state = 'lower', target = 60, born = 0, heldSince = null, peak = 0, angle = 0, ease = 1;
  const peaks = [], all = [], repTimes = [], leans = [];
  let targetAt = null; // where the target was last drawn, for the ring
  const pick = new Image();
  pick.src = new URL('../../vendor/twemoji/1f34e.svg', import.meta.url).href;

  function next(now) {
    const max = clamp(ctx.cal.maxAngle ?? 90, 35, 180);
    target = Math.max(REST_ANGLE + 5, max * (lo + ctx.rand() * (hi - lo)) * ease);
    state = 'raise';
    ctx.mark('rep-start', { id: ++rid, side });
    born = now;
    heldSince = null;
    peak = 0;
    ctx.say(`Raise your ${side} arm to the circle.`, done < 2);
  }
  function finishRep(now, ok) {
    ctx.mark('rep-end', { id: rid, ok });
    if (peak) peaks.push(peak);
    if (ok) {
      correct++;
      repTimes.push((now - born) / 1000);
      ctx.sounds.correct();
      if (targetAt) ctx.burst(targetAt.x, targetAt.y);
      ease = 1;
    } else {
      wrong++;
      if (!clinical) ease = Math.max(0.7, ease - 0.1); // clinical mode keeps every target fixed
    }
    done++;
    ctx.count(`${done} of ${reps}`);
    state = 'lower';
    ctx.say('Lower your arm slowly.', done < 3);
    if (!ctx.practice) {
      ctx.progress(done / reps);
      if (done >= reps) ctx.finish();
    }
  }

  return {
    visible: s => seen(s.pose, ...keys),
    async calibrate(cal) {
      const rest = await cal.hold('Sit or stand tall with your arms by your sides.', 2, s => seen(s.pose, ...keys) ? trunkLean(s.pose) : null);
      ctx.cal.restLean = mean(rest) ?? 0;
      const raise = await cal.hold(`Raise your ${side} arm out to the side, as high as is comfortable.`, 5, s => angleOf(s.pose));
      ctx.cal.maxAngle = percentile(raise, 95);
    },
    begin() {
      ctx.count(`0 of ${reps}`);
      ctx.say('Lower your arm to begin.');
    },
    frame(dt, now, fresh) {
      const { g } = ctx, p = ctx.sample?.pose, v = ctx.view;
      const a = p ? angleOf(p) : null;
      if (a == null) { heldSince = null; return; }
      if (fresh) {
        angle = a;
        all.push(a);
        leans.push(Math.abs(trunkLean(p) - (ctx.cal.restLean || 0)));
        if (state === 'raise') peak = Math.max(peak, a);
      }
      if (state === 'lower' && angle < REST_ANGLE) next(now);
      if (state === 'raise') {
        if (angle >= target - 4) {
          heldSince ??= now;
          if (now - heldSince >= HOLD_MS) finishRep(now, true);
        } else heldSince = null;
        if (state === 'raise' && now - born > LIMIT_MS) finishRep(now, false);
      }
      draw(g, p, v, now);
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong,
      extra: {
        peakAngle: round(percentile(all, 98), 0), meanPeakAngle: round(mean(peaks), 0),
        repTime: round(mean(repTimes), 1), trunkLeanMax: round(percentile(leans, 95), 1),
        comfortMax: round(ctx.cal.maxAngle, 0), reps,
      },
    }),
  };

  /** Arm guide around the shoulder, measured from the trunk. */
  function draw(g, p, v, now) {
    const sh = v.map(p[c + 'sh']), hip = v.map(p[c + 'hip']), el = v.map(p[c + 'el']);
    const out = side === 'right' ? 1 : -1, trunk = Math.atan2(hip.x - sh.x, hip.y - sh.y);
    const at = deg => {
      const t = trunk + out * deg * Math.PI / 180;
      return { x: Math.sin(t), y: Math.cos(t) };
    };
    const R = Math.max(dist(sh, el) * 1.9, 60);
    g.lineCap = 'round';
    g.beginPath();
    for (let d = 0; d <= angle; d += 4) g.lineTo(sh.x + at(d).x * R * 0.6, sh.y + at(d).y * R * 0.6);
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(255,209,102,.9)';
    g.stroke();
    const u = at(angle);
    g.beginPath();
    g.moveTo(sh.x, sh.y);
    g.lineTo(sh.x + u.x * R, sh.y + u.y * R);
    g.lineWidth = 8;
    g.strokeStyle = '#ffd166';
    g.stroke();
    if (state !== 'raise') return;
    const t = at(target), x = sh.x + t.x * R, y = sh.y + t.y * R, s = ctx.size.h * 0.1;
    targetAt = { x, y };
    g.beginPath();
    g.arc(x, y, s * 0.75, 0, 7);
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fill();
    if (pick.complete && pick.naturalWidth) g.drawImage(pick, x - s / 2, y - s / 2, s, s);
    if (heldSince != null) {
      g.beginPath();
      g.arc(x, y, s * 0.75, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, (now - heldSince) / HOLD_MS));
      g.lineWidth = 10;
      g.strokeStyle = '#1e9e5a';
      g.stroke();
    }
  }
}

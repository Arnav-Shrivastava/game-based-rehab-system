/**
 * Sit-to-stand: the five-times sit-to-stand test, and the same movement as an exercise with a large count.
 * Stands are counted from how high the shoulders rise above their seated height, in trunk lengths (see StandCounter in js/core/holds.js).
 * The thresholds are design choices and not validated. A therapist must stay beside the person.
 */
import { mean, percentile, round, mid, dist, clamp } from '../core/metrics.js';
import { StandCounter } from '../core/holds.js';
import { seen } from './tracker.js';

const KEYS = ['lsh', 'rsh', 'lhip', 'rhip'];
const LIMIT_MS = 60000; // from the first rise
const shoulderY = p => seen(p, ...KEYS) ? mid(p.lsh, p.rsh).y : null;
const trunkOf = p => seen(p, ...KEYS) ? dist(mid(p.lsh, p.rsh), mid(p.lhip, p.rhip)) : null;

export function createSts(ctx, { game = false } = {}) {
  const reps = game ? ctx.options.reps || 5 : 5;
  let sc = null, startedAt = null;
  return {
    visible: s => seen(s.pose, ...KEYS),
    async calibrate(cal) {
      const got = await cal.hold('Sit tall on a firm chair with your feet flat. Face the camera and stay still.', 3, s => shoulderY(s.pose) == null ? null : { y: shoulderY(s.pose), t: trunkOf(s.pose) });
      ctx.cal.base = percentile(got.map(x => x.y), 50);
      ctx.cal.trunk = percentile(got.map(x => x.t), 50);
    },
    begin() {
      sc = new StandCounter(ctx.cal.base, ctx.cal.trunk);
      ctx.count(`0 of ${reps}`);
      ctx.say(game ? `Stand up and sit down ${reps} times. Take your time.` : `Stand up and sit down ${reps} times, as fast as is safe. Start when you are ready.`);
    },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose;
      if (fresh && p) {
        const e = sc.add(now, shoulderY(p));
        if (e === 'start') startedAt = now;
        if (e === 'stand') {
          ctx.mark('stand', { n: sc.count });
          ctx.sounds.correct(); ctx.count(`${sc.count} of ${reps}`);
          if (game) ctx.burst(ctx.size.w / 2, ctx.size.h / 2);
          if (!ctx.practice) { ctx.progress(sc.count / reps); if (sc.count >= reps) ctx.finish(); }
        }
      }
      if (startedAt != null && now - startedAt > LIMIT_MS && !ctx.practice) ctx.finish();
      draw(ctx, sc, startedAt, now, reps, game);
    },
    result() {
      const times = sc?.repTimes ?? [], n = sc?.count ?? 0;
      const total = sc ? sc.totalFor(reps) : null;
      return {
        accuracy: null, correct: n, wrong: Math.max(0, reps - n),
        extra: {
          stsTime: total == null ? null : round(total, 1), stsRepMean: times.length ? round(mean(times), 1) : null,
          stsSlowingPct: times.length >= 3 && times[0] > 0 ? Math.round(100 * (times[times.length - 1] - times[0]) / times[0]) : null,
          standsAsked: reps,
        },
      };
    },
  };
}

function draw(ctx, sc, startedAt, now, reps, game) {
  const g = ctx.g, { w, h } = ctx.size;
  g.textAlign = 'center';
  // height of the shoulders above the seated position, as a bar
  const x = w - 70, top = 150, bottom = h - 70, f = clamp(sc.d / 0.9, 0, 1);
  g.fillStyle = 'rgba(16,48,47,.55)'; g.beginPath(); g.roundRect(x - 14, top - 10, 52, bottom - top + 20, 14); g.fill();
  g.fillStyle = sc.state === 'stand' ? '#1e9e5a' : '#ffd166'; g.fillRect(x - 6, bottom - f * (bottom - top), 36, f * (bottom - top));
  for (const t of [sc.low, sc.high]) { const y = bottom - clamp(t / 0.9, 0, 1) * (bottom - top); g.fillStyle = '#fff'; g.fillRect(x - 10, y - 1, 44, 2); }
  g.fillStyle = 'rgba(31,29,26,.75)'; g.beginPath(); g.roundRect(w / 2 - 80, h - (game ? 62 : 78), 160, 52, 14); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif';
  g.fillText(startedAt == null ? 'Ready' : ((now - startedAt) / 1000).toFixed(1) + ' s', w / 2, h - (game ? 26 : 40));
  if (!game) return;
  // the count of stands, large enough to read from the chair
  const cx = w / 2, cy = h / 2;
  g.lineWidth = 16; g.lineCap = 'round';
  g.beginPath(); g.arc(cx, cy, 110, 0, 7); g.fillStyle = 'rgba(25,25,24,.6)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.stroke();
  if (sc.count) { g.beginPath(); g.arc(cx, cy, 110, -Math.PI / 2, -Math.PI / 2 + Math.min(1, sc.count / reps) * 2 * Math.PI); g.strokeStyle = '#3fbf7f'; g.stroke(); }
  g.fillStyle = '#fff'; g.font = 'bold 72px sans-serif'; g.fillText(`${Math.min(sc.count, reps)} / ${reps}`, cx, cy + 24);
}

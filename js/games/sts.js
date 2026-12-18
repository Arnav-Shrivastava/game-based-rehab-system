/**
 * Sit-to-stand: the five-times sit-to-stand test, and Rise & Grow (the same movement as a game, a plant grows with each stand).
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
      ctx.say(game ? `Stand up and sit down ${reps} times to grow the plant. Take your time.` : `Stand up and sit down ${reps} times, as fast as is safe. Start when you are ready.`);
    },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose;
      if (fresh && p) {
        const e = sc.add(now, shoulderY(p));
        if (e === 'start') startedAt = now;
        if (e === 'stand') {
          ctx.mark('stand', { n: sc.count });
          ctx.sounds.correct(); ctx.count(`${sc.count} of ${reps}`);
          if (game) ctx.burst(ctx.size.w / 2, ctx.size.h - 330);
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
  g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif';
  g.fillText(startedAt == null ? 'Ready' : ((now - startedAt) / 1000).toFixed(1) + ' s', w / 2, h - 40);
  if (!game) return;
  // a plant that grows with every stand
  const cx = w / 2, base = h - 130, grow = Math.min(1, sc.count / reps), tall = 40 + 220 * grow;
  g.strokeStyle = '#5a3d1e'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx - 60, base + 10); g.lineTo(cx + 60, base + 10); g.stroke();
  g.strokeStyle = '#2f8f4e'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, base + 10); g.lineTo(cx, base + 10 - tall); g.stroke();
  for (let i = 0; i < sc.count; i++) {
    const y = base - (i + 1) * (tall / (reps + 1)), s = i % 2 ? 1 : -1;
    g.fillStyle = '#3fae63'; g.beginPath(); g.ellipse(cx + s * 26, y, 24, 11, s * -0.5, 0, 7); g.fill();
  }
  if (sc.count >= reps) { g.fillStyle = '#e0457b'; g.beginPath(); g.arc(cx, base + 10 - tall - 14, 20, 0, 7); g.fill(); g.fillStyle = '#ffd166'; g.beginPath(); g.arc(cx, base + 10 - tall - 14, 8, 0, 7); g.fill(); }
}

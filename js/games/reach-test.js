/**
 * Forward reach: camera side-on, arm held forward at shoulder height, then reach further without stepping. Three reaches.
 * The distance is how far the wrist moves forward from its starting place, in trunk lengths (shoulder to hip).
 * This is NOT the standard Functional Reach Test, which is measured in centimetres with a ruler, and it is not validated.
 * A therapist must stay beside the person.
 */
import { mean, percentile, round, mid, dist } from '../core/metrics.js';
import { HoldDetector } from '../core/holds.js';
import { seen } from './tracker.js';
import { SIDES } from './body.js';

const REPS = 3, LIMIT_MS = 25000;
const MIN_REACH = 8, BACK = 4; // hundredths of a trunk length (design choices)

export function createReachTest(ctx) {
  const side = ctx.options.side || 'right', c = SIDES[side], keys = [c + 'sh', c + 'wr', c + 'hip'];
  const hold = new HoldDetector(1000, 5), got = [];
  let phase = 'reach', born = 0, value = null, done = 0, timeouts = 0;
  const read = p => p && seen(p, ...keys) ? { x: p[c + 'wr'].x, sx: p[c + 'sh'].x, trunk: dist(p[c + 'sh'], p[c + 'hip']) } : null;
  const reachOf = r => r ? 100 * ctx.cal.dir * (r.x - ctx.cal.x) / ctx.cal.trunk : null;

  function next(now) { phase = 'reach'; born = now; hold.reset(); ctx.say('Reach forward as far as is safe, without stepping. Hold it still.', done < 1); }

  return {
    visible: s => seen(s.pose, ...keys),
    async calibrate(cal) {
      const got0 = await cal.hold(`Stand side-on. Hold your ${side} arm straight out in front at shoulder height and stay still.`, 3, s => read(s.pose));
      ctx.cal.x = percentile(got0.map(r => r.x), 50);
      ctx.cal.trunk = percentile(got0.map(r => r.trunk), 50);
      ctx.cal.dir = percentile(got0.map(r => r.x - r.sx), 50) >= 0 ? 1 : -1; // which way the person is facing on screen
    },
    begin() { ctx.count(`0 of ${REPS}`); next(0); },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose, v = ctx.view;
      if (!p || !v) return;
      if (fresh) {
        value = reachOf(read(p));
        if (phase === 'reach') {
          const h = value != null && value >= MIN_REACH ? hold.add(now, value) : (hold.reset(), null);
          if (h) {
            got.push(h.value / 100); done++;
            ctx.mark('hold', { side, value: h.value / 100 });
            ctx.sounds.correct(); ctx.count(`${done} of ${REPS}`);
            phase = 'back'; ctx.say('Come back upright, arm still out in front.', false);
          } else if (now - born > LIMIT_MS) { timeouts++; done++; phase = 'back'; ctx.say('Come back upright.', false); }
          if (phase === 'back' && !ctx.practice) ctx.progress(done / REPS);
        } else if (value != null && value < BACK) {
          if (done >= REPS && !ctx.practice) return ctx.finish();
          next(now);
        }
      }
      draw(v, p);
    },
    result: () => ({
      accuracy: null, correct: got.length, wrong: timeouts,
      extra: { reachFwdMax: got.length ? round(Math.max(...got), 2) : null, reachFwdMean: round(mean(got), 2), assessHolds: got.length },
    }),
  };

  function draw(v, p) {
    if (!seen(p, ...keys)) return;
    const { g, size: { w, h } } = ctx, wr = v.map(p[c + 'wr']), sh = v.map(p[c + 'sh']);
    g.lineCap = 'round'; g.beginPath(); g.moveTo(sh.x, sh.y); g.lineTo(wr.x, wr.y); g.lineWidth = 9; g.strokeStyle = '#ffd166'; g.stroke();
    g.beginPath(); g.arc(wr.x, wr.y, 11, 0, 7); g.fillStyle = '#fff'; g.fill();
    g.fillStyle = 'rgba(31,29,26,.7)'; g.beginPath(); g.roundRect(w / 2 - 110, h - 92, 220, 64, 16); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
    g.fillText(value == null ? '' : Math.max(0, value / 100).toFixed(2) + ' trunk', w / 2, h - 50);
  }
}

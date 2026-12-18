/**
 * Games and tests driven by one joint angle (shoulder raised sideways or forward, elbow bend).
 *  - createAssessment: a fixed test. Reach as far as is comfortable and hold still; three holds per arm. No targets, no scoring.
 *  - createShelf: Shelf Picker, forward shoulder raise to fruit on a shelf (camera side-on).
 *  - createPaddle: Paddle, bend and straighten the elbow to a steady beat.
 * All read the angle with the same function as the validation page (js/core/validation.js), so game, test and study agree.
 */
import { mean, sd, percentile, round, accuracy, symmetry, clamp } from '../core/metrics.js';
import { measureAngle } from '../core/validation.js';
import { HoldDetector } from '../core/holds.js';
import { seen } from './tracker.js';
import { SIDES, PACE } from './body.js';

const JOINTS = { abduction: ['sh', 'el', 'hip'], flexion: ['sh', 'el', 'hip'], elbow: ['sh', 'el', 'wr'] };
const REST = { abduction: 20, flexion: 20, elbow: 15 };    // below this the arm counts as lowered
const MIN_UP = { abduction: 30, flexion: 30, elbow: 25 };  // a hold is only looked for above this
const WORDS = {
  abduction: side => `Raise your ${side} arm out to the side as high as is comfortable. Hold it still.`,
  flexion: side => `Raise your ${side} arm forward as high as is comfortable. Hold it still.`,
  elbow: side => `Bend your ${side} elbow as far as is comfortable. Hold it still.`,
};
const LIMIT_MS = 25000;
const cap = s => s[0].toUpperCase() + s.slice(1);
const need = (test, side) => JOINTS[test].map(j => SIDES[side] + j);
const read = (test, side, p) => p ? measureAngle(test, p, null, side).a2 : null;
const FRUIT = () => Object.assign(new Image(), { src: new URL('../../vendor/twemoji/1f34e.svg', import.meta.url).href });

/** The tested arm drawn over the person. */
function drawArm(g, v, p, side, test) {
  const c = SIDES[side], pts = [c + 'sh', c + 'el', test === 'elbow' ? c + 'wr' : c + 'hip'].filter(k => seen(p, k)).map(k => v.map(p[k]));
  if (pts.length < 2) return;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y));
  g.lineWidth = 9; g.strokeStyle = '#ffd166'; g.stroke();
  for (const q of pts) { g.beginPath(); g.arc(q.x, q.y, 7, 0, 7); g.fillStyle = '#fff'; g.fill(); }
}

/** A vertical angle gauge at the right edge: 0 at the bottom, `max` at the top. */
function gauge(g, size, angle, max, { marks = [], zone = null, label = true } = {}) {
  const x = size.w - 74, top = 150, bottom = size.h - 70, Y = a => bottom - clamp(a / max, 0, 1) * (bottom - top);
  g.fillStyle = 'rgba(16,48,47,.55)'; g.beginPath(); g.roundRect(x - 14, top - 16, 56, bottom - top + 32, 14); g.fill();
  if (zone) { g.fillStyle = 'rgba(30,158,90,.55)'; g.fillRect(x - 10, Y(zone[1]), 48, Math.max(4, Y(zone[0]) - Y(zone[1]))); }
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.textAlign = 'right'; g.lineWidth = 1;
  for (let a = 0; a <= max; a += 30) { g.beginPath(); g.moveTo(x - 10, Y(a)); g.lineTo(x + 38, Y(a)); g.stroke(); if (label) g.fillText(a + '\u00B0', x - 18, Y(a) + 4); }
  for (const m of marks) { g.fillStyle = m.color || '#1e9e5a'; g.fillRect(x - 10, Y(m.a) - 2, 48, 4); }
  if (angle != null) {
    g.beginPath(); g.moveTo(x - 6, Y(angle)); g.lineTo(x - 26, Y(angle) - 11); g.lineTo(x - 26, Y(angle) + 11); g.fillStyle = '#ffd166'; g.fill();
    g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(Math.round(angle) + '\u00B0', x + 14, top - 26);
  }
  return Y;
}

/* ------------------------------------------------------------------ assessment */

export function createAssessment(ctx, test) {
  const sides = ctx.options.side === 'both' ? ['right', 'left'] : [ctx.options.side || 'right'], REPS = 3, total = sides.length * REPS;
  const hold = new HoldDetector(1000, 5), got = { left: [], right: [] }, sds = [];
  let si = 0, rep = 0, phase = 'move', born = 0, angle = null, done = 0, timeouts = 0;
  const side = () => sides[Math.min(si, sides.length - 1)]; // stays valid in the last frame after the final hold

  function next(now, first) {
    phase = 'move'; born = now; hold.reset();
    ctx.say((first || rep === 0 ? (sides.length > 1 ? `${cap(side())} arm. ` : '') : '') + WORDS[test](side()), first || rep === 0);
  }
  function lowered(now) {
    if (++rep >= REPS) { rep = 0; si++; }
    if (si >= sides.length) { if (!ctx.practice) return ctx.finish(); si = 0; }
    next(now);
  }

  return {
    visible: s => seen(s.pose, ...need(test, side())),
    begin() { ctx.count(`0 of ${total}`); next(0, true); },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose, v = ctx.view;
      if (!p || !v) return;
      if (fresh) {
        angle = read(test, side(), p);
        if (phase === 'move') {
          const h = angle != null && angle >= MIN_UP[test] ? hold.add(now, angle) : (hold.reset(), null);
          if (h) {
            got[side()].push(h.value); sds.push(h.sd); done++;
            ctx.mark('hold', { side: side(), value: h.value });
            ctx.sounds.correct(); ctx.count(`${done} of ${total}`);
            if (!ctx.practice) ctx.progress(done / total);
            phase = 'lower'; ctx.say('Lower your arm slowly.', false);
          } else if (now - born > LIMIT_MS) {
            timeouts++; phase = 'lower'; ctx.say('Lower your arm slowly.', false);
          }
        } else if (angle != null && angle < REST[test]) lowered(now);
      }
      drawArm(ctx.g, v, p, side(), test);
      const marks = [...got.left.map(a => ({ a })), ...got.right.map(a => ({ a }))];
      gauge(ctx.g, ctx.size, angle, 180, { marks });
    },
    result() {
      const all = [...got.left, ...got.right], l = round(mean(got.left), 0), r = round(mean(got.right), 0);
      return {
        accuracy: null, correct: all.length, wrong: timeouts,
        extra: {
          romMax: all.length ? Math.round(Math.max(...all)) : null, romMean: round(mean(all), 0), romLeft: l, romRight: r, romSymmetry: symmetry(l, r),
          holdSd: round(mean(sds), 1), assessHolds: all.length,
        },
      };
    },
  };
}

/* ------------------------------------------------------------------ Shelf Picker */

const SHELF = { easy: [0.5, 0.7], medium: [0.65, 0.85], hard: [0.8, 1] };

export function createShelf(ctx) {
  const side = ctx.options.side, reps = ctx.options.reps || 6, [lo, hi] = SHELF[ctx.difficulty], test = 'flexion', apple = FRUIT();
  let rid = 0, done = 0, correct = 0, wrong = 0, state = 'lower', target = 60, born = 0, heldSince = null, peak = 0, angle = null, ease = 1;
  const peaks = [], all = [], times = [], HOLD = 1000;
  let fruitAt = null;

  function next(now) {
    const max = clamp(ctx.cal.maxAngle ?? 90, 40, 175);
    target = Math.max(MIN_UP[test] + 8, max * (lo + ctx.rand() * (hi - lo)) * ease);
    state = 'raise'; ctx.mark('rep-start', { id: ++rid, side }); born = now; heldSince = null; peak = 0;
    ctx.say(`Raise your ${side} arm forward to the fruit.`, done < 2);
  }
  function finish(now, ok) {
    ctx.mark('rep-end', { id: rid, ok });
    if (peak) peaks.push(peak);
    if (ok) { correct++; times.push((now - born) / 1000); ctx.sounds.correct(); if (fruitAt) ctx.burst(fruitAt.x, fruitAt.y); ease = 1; } else { wrong++; ease = Math.max(0.75, ease - 0.1); }
    done++; ctx.count(`${done} of ${reps}`); state = 'lower'; ctx.say('Lower your arm slowly.', done < 3);
    if (!ctx.practice) { ctx.progress(done / reps); if (done >= reps) ctx.finish(); }
  }
  return {
    visible: s => seen(s.pose, ...need(test, side)),
    async calibrate(cal) {
      await cal.hold('Stand side-on to the camera, the arm you are testing nearest to it, arm by your side.', 2, s => seen(s.pose, ...need(test, side)) ? 1 : null);
      const up = await cal.hold(`Raise your ${side} arm forward, as high as is comfortable.`, 5, s => read(test, side, s.pose));
      ctx.cal.maxAngle = percentile(up, 95);
    },
    begin() { ctx.count(`0 of ${reps}`); ctx.say('Lower your arm to begin.'); },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose, v = ctx.view;
      if (!p || !v) return;
      const a = read(test, side, p);
      if (a == null) { heldSince = null; return; }
      if (fresh) { angle = a; all.push(a); if (state === 'raise') peak = Math.max(peak, a); }
      if (state === 'lower' && angle < REST[test] + 8) next(now);
      if (state === 'raise') {
        if (Math.abs(angle - target) <= 6 || angle >= target) { heldSince ??= now; if (now - heldSince >= HOLD) finish(now, true); } else heldSince = null;
        if (state === 'raise' && now - born > LIMIT_MS) finish(now, false);
      }
      drawArm(ctx.g, v, p, side, test);
      const max = clamp((ctx.cal.maxAngle ?? 90) * 1.2, 90, 180), Y = gauge(ctx.g, ctx.size, angle, max, { zone: state === 'raise' ? [target - 6, target + 6] : null });
      if (state === 'raise') {
        const s = ctx.size.h * 0.09, x = ctx.size.w - 74 - 70, y = Y(target);
        fruitAt = { x, y };
        ctx.g.beginPath(); ctx.g.arc(x, y, s * 0.75, 0, 7); ctx.g.fillStyle = 'rgba(255,255,255,.85)'; ctx.g.fill();
        if (apple.complete && apple.naturalWidth) ctx.g.drawImage(apple, x - s / 2, y - s / 2, s, s);
        if (heldSince != null) { ctx.g.beginPath(); ctx.g.arc(x, y, s * 0.75, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, (now - heldSince) / HOLD)); ctx.g.lineWidth = 9; ctx.g.strokeStyle = '#1e9e5a'; ctx.g.stroke(); }
      }
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong,
      extra: { peakAngle: round(percentile(all, 98), 0), meanPeakAngle: round(mean(peaks), 0), repTime: round(mean(times), 1), comfortMax: round(ctx.cal.maxAngle, 0) },
    }),
  };
}

/* ------------------------------------------------------------------ Paddle */

export function createPaddle(ctx) {
  const side = ctx.options.side, test = 'elbow', beat = 2200 * (PACE[ctx.options.speed] || 1), NEED = 300;
  let angle = null, target = 'bend', born = 0, inZone = 0, lastTick = null, correct = 0, wrong = 0, lastBendAt = null, hit = false;
  const cycles = [], reached = [];
  const zone = () => {
    const { rest, range } = ctx.cal;
    return target === 'bend' ? [rest + 0.68 * range, rest + 1.1 * range] : [Math.max(0, rest - 5), rest + 0.28 * range];
  };
  return {
    visible: s => seen(s.pose, ...need(test, side)),
    async calibrate(cal) {
      const r = await cal.hold('Let your arm hang straight down by your side.', 2, s => read(test, side, s.pose));
      const b = await cal.hold(`Bend your ${side} elbow as far as is comfortable.`, 4, s => read(test, side, s.pose));
      ctx.cal.rest = percentile(r, 50) ?? 0;
      ctx.cal.range = Math.max(25, (percentile(b, 95) ?? 90) - ctx.cal.rest);
    },
    begin() { ctx.count('0 in time'); born = 0; ctx.say('Bend and straighten your elbow with the beat.'); },
    frame(dt, now, fresh) {
      const p = ctx.sample?.pose, v = ctx.view;
      if (!p || !v) return;
      if (fresh) angle = read(test, side, p);
      const [lo, hi] = zone(), inside = angle != null && angle >= lo && angle <= hi;
      if (lastTick != null && inside) inZone += now - lastTick;
      lastTick = now;
      if (!hit && inZone >= NEED) { // reached this beat's zone and stayed in it long enough
        hit = true; correct++; ctx.sounds.pop(); ctx.burst(ctx.size.w / 2, ctx.size.h - 70); ctx.count(`${correct} in time`);
        if (target === 'bend') { reached.push(angle - ctx.cal.rest); if (lastBendAt != null) cycles.push((now - lastBendAt) / 1000); lastBendAt = now; }
      }
      if (now - born >= beat) { // the beat is over: next target
        if (!hit) { wrong++; ctx.sounds.wrong(); }
        hit = false; inZone = 0; born = now;
        target = target === 'bend' ? 'straight' : 'bend';
        ctx.say(target === 'bend' ? 'Bend' : 'Straighten', false);
      }
      drawArm(ctx.g, v, p, side, test);
      gauge(ctx.g, ctx.size, angle, Math.min(180, Math.ceil((ctx.cal.rest + ctx.cal.range * 1.25) / 30) * 30), { zone: [lo, hi], label: true });
      const { w, h } = ctx.size, f = clamp((now - born) / beat, 0, 1);
      ctx.g.fillStyle = 'rgba(16,48,47,.55)'; ctx.g.fillRect(w / 2 - 150, h - 44, 300, 14);
      ctx.g.fillStyle = hit ? '#1e9e5a' : '#ffd166'; ctx.g.fillRect(w / 2 - 150, h - 44, 300 * f, 14);
      ctx.g.fillStyle = '#fff'; ctx.g.font = 'bold 26px sans-serif'; ctx.g.textAlign = 'center'; ctx.g.fillText(target === 'bend' ? 'Bend' : 'Straighten', w / 2, h - 56);
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong,
      extra: { cycleTime: round(mean(cycles), 1), cycleTimeSd: round(sd(cycles), 2), romMean: round(mean(reached), 0), comfortMax: round(ctx.cal.rest + ctx.cal.range, 0) },
    }),
  };
}

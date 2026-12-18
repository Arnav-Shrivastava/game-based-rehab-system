/**
 * Games and tests that use one hand's thumb and index finger.
 *  - createPinch: Pinch the Butterfly. Move the fingertips onto a butterfly and pinch.
 *  - createTapping: a fixed test. Tap thumb and index finger as big and fast as is comfortable for 10 seconds.
 * Both first measure the person's own open and closed hand. Thresholds are design choices and not validated.
 */
import { mean, percentile, round, accuracy, dist } from '../core/metrics.js';
import { gapOf, thresholds, Pinch, tapSummary } from '../core/hand-measures.js';
import { RADIUS, PACE, drawHand } from './body.js';

const LEVEL = { easy: { life: 12, scale: 1.3 }, medium: { life: 9, scale: 1 }, hard: { life: 6, scale: 0.8 } };
const WINGS = ['#e06a7a', '#7fa8e8', '#f6c945', '#a98fd6'];
const TAP_MS = 10000;

async function ownRange(ctx, cal) {
  const read = s => gapOf(s.hand);
  const which = ctx.options.side ? `your ${ctx.options.side} hand` : 'one hand';
  const open = await cal.hold(`Hold ${which} up and open your thumb and first finger as wide as is comfortable.`, 3, read);
  const closed = await cal.hold('Now bring your thumb and first finger together, as close as you can.', 3, read);
  ctx.cal.open = percentile(open, 75);
  ctx.cal.closed = percentile(closed, 25);
}

/** The pinch point and fingertips on screen, or null. */
function points(ctx) {
  const hand = ctx.sample?.hand, v = ctx.view;
  if (!hand || !v) return null;
  const tip = v.map(hand.tip), thumb = v.map(hand.thumb);
  return { tip, thumb, mid: { x: (tip.x + thumb.x) / 2, y: (tip.y + thumb.y) / 2 }, gap: gapOf(hand) };
}

function drawFingers(g, p, closed) {
  g.beginPath(); g.moveTo(p.tip.x, p.tip.y); g.lineTo(p.thumb.x, p.thumb.y);
  g.lineWidth = 5; g.strokeStyle = closed ? '#1e9e5a' : 'rgba(255,255,255,.85)'; g.stroke();
  drawHand(g, p.tip, '#ffd166'); drawHand(g, p.thumb, '#ffd166');
}

function butterfly(g, x, y, r, color, t) {
  const flap = 0.75 + 0.25 * Math.sin(t / 140);
  g.save(); g.translate(x, y); g.lineWidth = 3.5; g.strokeStyle = '#1f1d1a'; g.fillStyle = color; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath(); g.ellipse(s * r * 0.5 * flap, -r * 0.3, r * 0.52 * flap, r * 0.46, s * 0.5, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(s * r * 0.38 * flap, r * 0.36, r * 0.36 * flap, r * 0.32, -s * 0.6, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -r * 0.5); g.quadraticCurveTo(s * r * 0.15, -r * 0.95, s * r * 0.34, -r * 0.9); g.stroke();
  }
  g.fillStyle = '#4a3b2a'; g.beginPath(); g.ellipse(0, 0, r * 0.12, r * 0.6, 0, 0, 7); g.fill(); g.stroke();
  g.restore();
}

export function createPinch(ctx) {
  const L = LEVEL[ctx.difficulty], pace = PACE[ctx.options.speed] || 1;
  let fly = null, nextAt = 500, correct = 0, wrong = 0, pinches = 0, closed = false, detector = null;
  const times = [], gaps = [];
  const radius = () => RADIUS[ctx.options.size || 'medium'] * ctx.size.h * L.scale;

  function spawn(now) {
    const { w, h } = ctx.size, r = radius();
    fly = { x: r + 30 + ctx.rand() * (w - 2 * r - 60), y: 170 + ctx.rand() * Math.max(10, h - 260 - r), born: now, color: WINGS[Math.floor(ctx.rand() * WINGS.length)] };
  }
  return {
    visible: s => !!s.hand,
    calibrate: cal => ownRange(ctx, cal),
    begin() {
      detector = new Pinch(thresholds(ctx.cal.closed, ctx.cal.open));
      ctx.say('Move your fingers onto the butterfly, then pinch.');
      ctx.count('0 caught');
    },
    frame(dt, now, fresh) {
      const { g } = ctx, r = radius(), p = points(ctx), life = L.life * pace * 1000;
      if (!fly && now >= nextAt) spawn(now);
      if (fly && now - fly.born > life) { wrong++; ctx.sounds.wrong(); fly = null; nextAt = now + 700; }
      if (p && fresh) {
        const event = detector.add(p.gap);
        if (event === 'pinch') {
          pinches++;
          closed = true;
          gaps.push(p.gap);
          if (fly && dist(p.mid, fly) < r + 20) {
            correct++;
            times.push(now - fly.born);
            ctx.sounds.pop();
            ctx.burst(fly.x, fly.y);
            ctx.count(correct + ' caught');
            fly = null;
            nextAt = now + 700;
          }
        } else if (event === 'release') closed = false;
      }
      if (fly) butterfly(g, fly.x + Math.sin(now / 500) * 6, fly.y + Math.cos(now / 380) * 5, r, fly.color, now);
      if (p) drawFingers(g, p, closed);
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong,
      extra: {
        reactionTime: times.length ? Math.round(mean(times)) : null, pinches,
        pinchClosed: round(mean(gaps), 2), pinchOpen: round(ctx.cal.open, 2),
      },
    }),
  };
}

export function createTapping(ctx) {
  let detector = null, startAt = null, finished = false, last = null;
  const taps = [], samples = [];
  return {
    visible: s => !!s.hand,
    calibrate: cal => ownRange(ctx, cal),
    begin() {
      detector = new Pinch(thresholds(ctx.cal.closed, ctx.cal.open));
      ctx.say('Tap your thumb and first finger together, as big and as fast as is comfortable. The clock starts at your first tap.');
      ctx.count('0 taps');
    },
    frame(dt, now, fresh) {
      const p = points(ctx), { g, size: { w, h } } = ctx;
      if (p && fresh && !finished) {
        if (startAt != null) samples.push({ t: now, gap: p.gap });
        const event = detector.add(p.gap);
        if (event === 'pinch') {
          startAt ??= now;
          taps.push(now);
          last = now;
          ctx.sounds.pop();
          ctx.count(`${taps.length} taps`);
        }
      }
      if (p) drawFingers(g, p, last != null && now - last < 150);
      const left = startAt == null ? TAP_MS : Math.max(0, TAP_MS - (now - startAt));
      g.fillStyle = 'rgba(31,29,26,.7)'; g.beginPath(); g.roundRect(w / 2 - 90, h - 90, 180, 62, 16); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
      g.fillText(startAt == null ? 'Ready' : (left / 1000).toFixed(1) + ' s', w / 2, h - 47);
      if (!ctx.practice && startAt != null) {
        ctx.progress((now - startAt) / TAP_MS);
        if (left === 0 && !finished) { finished = true; ctx.finish(); }
      }
    },
    result() {
      const s = tapSummary(samples, taps);
      return { accuracy: null, correct: taps.length, wrong: 0, extra: s };
    },
  };
}

import { TraceMeter, mean, round, dist } from '../core/metrics.js';
import { drawHand } from './body.js';

// tol and amp: share of screen height.
const LEVEL = {
  easy: { bends: 1, tol: 0.09, amp: 0.2 },
  medium: { bends: 2, tol: 0.065, amp: 0.24 },
  hard: { bends: 3, tol: 0.045, amp: 0.27 },
};
const ROUND_LIMIT_MS = 60000;

export function create(ctx) {
  const L = LEVEL[ctx.difficulty], rounds = ctx.options.rounds || 3, camera = ctx.options.input !== 'touch';
  const canvas = document.getElementById('view');
  let n = 0, finished = 0, meter, path, trail = [], roundStart = 0, pointer = null, waitUntil = 0;
  const palms = [], done = [], starts = [];

  function newPath() {
    const { w, h } = ctx.size, x0 = w * 0.1, span = w * 0.8, cy = h * 0.54, flip = n % 2 ? -1 : 1;
    path = Array.from({ length: 301 }, (_, i) => {
      const t = i / 300;
      return { x: x0 + span * t, y: cy + flip * Math.sin(t * Math.PI * L.bends) * h * L.amp };
    });
    meter = new TraceMeter(path, L.tol * h, h);
    trail = [];
  }
  function startRound(now) {
    newPath();
    roundStart = now;
    ctx.count(`${n + 1} of ${rounds}`);
    ctx.say('Start on the green circle and follow the path to the flag.', n === 0);
  }
  function closeRound(now, ok) {
    const s = meter.summary();
    done.push(s);
    // A hand already resting on the start gives no reaction time.
    const start = meter.firstContact - roundStart; // time to reach the start circle (resting on it is no longer counted as tracing)
    if (s.accuracy != null && start > 100) starts.push(start);
    if (ok) {
      finished++;
      ctx.sounds.correct();
      ctx.burst(path[path.length - 1].x, path[path.length - 1].y);
    }
    n++;
    waitUntil = now + 1200;
    if (!ctx.practice) {
      ctx.progress(n / rounds);
      if (n >= rounds) ctx.finish();
    }
  }
  const onMove = e => {
    const r = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return {
    visible: s => !!s.hand,
    begin() {
      if (!camera) {
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerdown', onMove);
      }
      startRound(0);
    },
    // A path in old pixel coordinates cannot be continued, so the round starts again.
    resize() {
      if (!meter) return;
      newPath();
      roundStart = ctx.clock.now;
    },
    frame(dt, now, fresh) {
      const { g } = ctx, { h } = ctx.size;
      if (waitUntil) {
        if (now < waitUntil) return;
        waitUntil = 0;
        startRound(now);
      }
      let p = pointer;
      if (camera) {
        const hand = ctx.sample?.hand, v = ctx.view;
        p = hand ? v.map(hand.tip) : null;
        if (hand && fresh) palms.push(hand.palm * v.scale);
      }
      if (p && (!camera || fresh)) {
        const r = meter.add(now, p), last = trail[trail.length - 1];
        if (meter.started && (!last || dist(last, p) > 0.5)) {
          trail.push({ ...p, ok: r.inside });
          if (trail.length > 1500) trail.shift();
        }
      }
      draw(g, h, p);
      if (meter.done) closeRound(now, true);
      else if (now - roundStart > ROUND_LIMIT_MS) closeRound(now, false);
    },
    result() {
      const partial = meter && meter.started && !waitUntil && n < rounds;
      const all = partial ? [...done, meter.summary()] : done;
      const used = all.filter(s => s.accuracy != null), total = used.reduce((a, s) => a + s.activeSec, 0);
      const avg = k => total ? used.reduce((a, s) => a + s[k] * s.activeSec, 0) / total : null;
      const dev = avg('deviationPct'), palm = mean(palms);
      return {
        accuracy: used.length ? Math.round(mean(used.map(s => s.accuracy))) : null,
        correct: finished, wrong: all.length - finished,
        extra: {
          reactionTime: starts.length ? Math.round(mean(starts)) : null,
          deviationPct: round(dev, 2),
          deviationPalm: dev != null && palm ? round(dev / 100 * ctx.size.h / palm, 2) : undefined,
          jitterPerSec: round(avg('jitterPerSec'), 2),
          speedPct: round(avg('speedPct'), 1),
          outOfBoundsTime: used.length ? round(used.reduce((a, s) => a + s.outsideSec, 0), 1) : null,
        },
      };
    },
    end() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onMove);
    },
  };

  function draw(g, h, p) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const stroke = (pts, width, color) => {
      g.beginPath();
      pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y));
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    };
    stroke(path, L.tol * h * 2 + 8, '#10302f');
    stroke(path, L.tol * h * 2, '#eef6f4');
    stroke(path.slice(0, meter.idx + 1), L.tol * h * 2, '#bfe3cf');
    for (let i = 1; i < trail.length; i++) stroke([trail[i - 1], trail[i]], 5, trail[i].ok ? '#0b6e6e' : '#b3392f');
    const a = path[0], b = path[path.length - 1];
    g.beginPath();
    g.arc(a.x, a.y, 22, 0, 7);
    g.fillStyle = '#1e9e5a';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#fff';
    g.stroke();
    stroke([{ x: b.x, y: b.y + 26 }, { x: b.x, y: b.y - 30 }], 6, '#10302f');
    g.beginPath();
    g.moveTo(b.x, b.y - 30);
    g.lineTo(b.x + 34, b.y - 18);
    g.lineTo(b.x, b.y - 4);
    g.fillStyle = '#c8352b';
    g.fill();
    if (p) drawHand(g, p, '#0b6e6e');
  }
}

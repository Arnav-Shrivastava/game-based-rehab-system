import { mean, sd, percentile, round, trunkLean, shoulderWidth, symmetry, accuracy, clamp, mid } from '../core/metrics.js';
import { seen } from './tracker.js';
import { PACE } from './body.js';
import { leanDynamics } from '../core/kinematics.js';

// fall: seconds. spread: share of basket travel used. catchW: basket width as a share of the screen.
const LEVEL = {
  easy: { fall: 6, spread: 0.65, catchW: 0.24 },
  medium: { fall: 4.5, spread: 0.85, catchW: 0.18 },
  hard: { fall: 3.5, spread: 1, catchW: 0.14 },
};
const KEYS = ['lsh', 'rsh', 'lhip', 'rhip'];
const MIN_RANGE = 5; // degrees, so a very small range is still playable

export function create(ctx) {
  const L = LEVEL[ctx.difficulty], pace = PACE[ctx.options.speed] || 1;
  let items = [], nextAt = 500, correct = 0, wrong = 0, lean = 0, shown = 0, lastSide = 1;
  const left = [], right = [], track = [];
  const fruit = ['1f34e', '1f34a', '1f34c'].map(n => Object.assign(new Image(), { src: new URL(`../../vendor/twemoji/${n}.svg`, import.meta.url).href }));
  const read = s => seen(s.pose, ...KEYS) ? trunkLean(s.pose) : null;

  return {
    visible: s => seen(s.pose, ...KEYS),
    async calibrate(cal) {
      const xs = [], widths = [];
      const rest = await cal.hold('Sit or stand tall and stay still.', 5, s => {
        const v = read(s);
        if (v != null) {
          xs.push(mid(s.pose.lsh, s.pose.rsh).x);
          widths.push(shoulderWidth(s.pose));
        }
        return v;
      });
      ctx.cal.rest = mean(rest) ?? 0;
      const w = mean(widths), spread = sd(xs);
      ctx.cal.sway = w && spread != null ? round(100 * spread / w, 1) : null;
      const l = await cal.hold('Lean to your left, only as far as is comfortable.', 3, read);
      const r = await cal.hold('Now lean to your right, only as far as is comfortable.', 3, read);
      ctx.cal.left = Math.max(MIN_RANGE, percentile(l.map(v => ctx.cal.rest - v), 90) ?? 0);
      ctx.cal.right = Math.max(MIN_RANGE, percentile(r.map(v => v - ctx.cal.rest), 90) ?? 0);
    },
    begin() {
      ctx.say('Lean to move the basket. Catch the fruit.');
      ctx.count('0 caught');
    },
    frame(dt, now, fresh) {
      const { g } = ctx, { w, h } = ctx.size;
      if (fresh) {
        const v = read(ctx.sample);
        if (v != null) {
          lean = v - ctx.cal.rest;
          track.push({ t: now, lean });
          if (lean > 0) right.push(lean);
          else left.push(-lean);
        }
      }
      // Full basket travel is 85% of the comfortable range, separately for each side.
      const goal = clamp(lean / (0.85 * (lean > 0 ? ctx.cal.right : ctx.cal.left)), -1, 1);
      shown += (goal - shown) * Math.min(1, dt * 10);
      const half = w * L.catchW / 2, span = w / 2 - half - 10, bx = w / 2 + shown * span, by = h - 90, size = h * 0.09;
      if (now >= nextAt) {
        lastSide = -lastSide; // alternate sides so both are trained equally
        items.push({ x: w / 2 + lastSide * span * L.spread * (0.4 + 0.6 * ctx.rand()), y: 60, img: fruit[Math.floor(ctx.rand() * 3)] });
        nextAt = now + L.fall * pace * 750;
      }
      const speed = (by - 60) / (L.fall * pace);
      items = items.filter(it => {
        const before = it.y;
        it.y += speed * dt;
        if (before < by && it.y >= by && Math.abs(it.x - bx) <= half + size * 0.25) {
          correct++;
          ctx.sounds.pop();
          ctx.burst(bx, by);
          ctx.count(correct + ' caught');
          return false;
        }
        if (it.y > h + 20) {
          wrong++;
          ctx.sounds.wrong();
          return false;
        }
        return true;
      });
      for (const it of items) {
        g.beginPath();
        g.arc(it.x, it.y, size * 0.68, 0, 7);
        g.fillStyle = 'rgba(255,255,255,.85)';
        g.fill();
        if (it.img.complete && it.img.naturalWidth) g.drawImage(it.img, it.x - size / 2, it.y - size / 2, size, size);
      }
      // a woven basket, the same width as the catching area
      g.beginPath();
      g.roundRect(bx - half, by, half * 2, 46, [8, 8, 24, 24]);
      g.fillStyle = '#d9a566';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#1f1d1a';
      g.stroke();
      g.lineWidth = 2;
      for (let x = bx - half + 16; x < bx + half - 8; x += 20) { g.beginPath(); g.moveTo(x, by + 8); g.lineTo(x - 6, by + 38); g.stroke(); }
      g.beginPath(); g.moveTo(bx - half + 4, by + 22); g.lineTo(bx + half - 4, by + 22); g.stroke();
    },
    result() {
      const l = round(percentile(left, 95), 1), r = round(percentile(right, 95), 1);
      return {
        accuracy: accuracy(correct, wrong), correct, wrong,
        extra: {
          leanLeft: l, leanRight: r, leanSymmetry: symmetry(l, r), sway: ctx.cal.sway ?? null,
          ...(({ speedLeft, speedRight, recoveryLeft, recoveryRight }) => ({ leanSpeedLeft: speedLeft, leanSpeedRight: speedRight, recoveryLeft, recoveryRight }))(leanDynamics(track, { left: ctx.cal.left, right: ctx.cal.right })),
          comfortLeft: round(ctx.cal.left, 1), comfortRight: round(ctx.cal.right, 1),
        },
      };
    },
  };
}

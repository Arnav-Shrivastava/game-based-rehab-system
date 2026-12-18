import { mean, accuracy, dist } from '../core/metrics.js';
import { seen } from './tracker.js';
import { RADIUS, PACE, handPoint, reachableSpot, drawBubble, drawHand } from './body.js';

// window: longest allowed gap in ms between the two touches.
const LEVEL = {
  easy: { reach: 1.0, life: 9, window: 1500 },
  medium: { reach: 1.3, life: 7, window: 1000 },
  hard: { reach: 1.6, life: 5, window: 600 },
};
const COLORS = { left: '#2667c9', right: '#1e9e5a' };

export function create(ctx) {
  const L = LEVEL[ctx.difficulty], pace = PACE[ctx.options.speed] || 1;
  let pid = 0, pair = null, nextAt = 600, correct = 0, wrong = 0, retries = 0;
  const gaps = [], times = [];
  const radius = () => RADIUS[ctx.options.size || 'medium'] * ctx.size.h;

  return {
    visible: s => seen(s.pose, 'lsh', 'rsh') && !!handPoint(s.pose, 'left') && !!handPoint(s.pose, 'right'),
    begin() {
      ctx.say('Touch both circles together, one with each hand.');
      ctx.count('0 pairs');
    },
    frame(dt, now) {
      const { g } = ctx, r = radius(), p = ctx.sample?.pose, v = ctx.view, life = L.life * pace * 1000;
      if (!pair && now >= nextAt) {
        const spot = side => ({ ...reachableSpot(ctx, side, L.reach, r), at: null });
        pair = { id: ++pid, born: now, left: spot('left'), right: spot('right') };
        ctx.mark('pair', { id: pid });
      }
      for (const side of ['left', 'right']) {
        const hp = v && p ? handPoint(p, side) : null;
        if (!hp) continue;
        const q = v.map(hp);
        drawHand(g, q, COLORS[side]);
        // Each circle only accepts the hand on its own side, so one hand cannot do both.
        if (pair && pair[side].at == null && dist(q, pair[side]) < r + 14) {
          pair[side].at = now;
          ctx.sounds.pop();
        }
      }
      if (!pair) return;
      const { left, right } = pair;
      if (left.at != null && right.at != null && Math.abs(left.at - right.at) <= L.window) {
        correct++;
        ctx.mark('done', { id: pair.id });
        gaps.push(Math.abs(left.at - right.at));
        times.push(Math.max(left.at, right.at) - pair.born);
        ctx.sounds.correct();
        ctx.burst(left.x, left.y);
        ctx.burst(right.x, right.y);
        ctx.count(correct + (correct === 1 ? ' pair' : ' pairs'));
        pair = null;
        nextAt = now + 900 * pace;
        return;
      }
      for (const b of [left, right]) {
        if (b.at != null && now - b.at > L.window) {
          b.at = null;
          retries++;
          ctx.say('Try to touch them together.', false);
        }
      }
      if (now - pair.born > life) {
        wrong++;
        ctx.sounds.wrong();
        pair = null;
        nextAt = now + 900 * pace;
        return;
      }
      for (const side of ['left', 'right']) {
        const b = pair[side];
        drawBubble(g, b.x, b.y, b.at != null ? r * 0.7 : r, COLORS[side], 1 - (now - pair.born) / life);
      }
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong,
      extra: {
        avgSyncDelay: gaps.length ? Math.round(mean(gaps)) : null,
        reactionTime: times.length ? Math.round(mean(times)) : null,
        retries,
      },
    }),
  };
}

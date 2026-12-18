import { mean, percentile, round, reach, elbowAngle, trunkLean, accuracy, dist } from '../core/metrics.js';
import { seen } from './tracker.js';
import { RADIUS, PACE, SIDES, handPoint, reachableSpot, drawBubble, drawHand } from './body.js';

// reach: shoulder widths. life and gap: seconds. max: targets at once.
const LEVEL = {
  easy: { reach: 1.1, life: 7, gap: 2, max: 1 },
  medium: { reach: 1.5, life: 5, gap: 1.4, max: 2 },
  hard: { reach: 1.8, life: 3.5, gap: 1, max: 3 },
};
const COLORS = ['#2667c9', '#1e9e5a', '#c8352b'];
// Thinking task "pop only the blue ones": blue is also marked with a square, the others with other shapes, so colour is not the only clue.
const SHAPE = { '#2667c9': '\u25A0', '#1e9e5a': '\u25B2', '#c8352b': '\u25CF' };
const GO = COLORS[0];

export function create(ctx) {
  const L = LEVEL[ctx.difficulty], pace = PACE[ctx.options.speed] || 1;
  const only = ctx.options.side !== 'both' ? ctx.options.side : null;
  const think = ctx.options.think === 'colour';
  let thinkErrors = 0;
  let tid = 0, targets = [], nextSpawn = 400, correct = 0, wrong = 0, other = 0, touchingOther = false;
  const times = [], reaches = { left: [], right: [] }, hits = { left: 0, right: 0 }, elbows = [], leans = [];
  const radius = () => RADIUS[ctx.options.size || 'medium'] * ctx.size.h;

  return {
    visible: s => seen(s.pose, 'lsh', 'rsh')
      && (only ? !!handPoint(s.pose, only) : !!(handPoint(s.pose, 'left') || handPoint(s.pose, 'right'))),
    begin() {
      const which = think ? 'the blue square fruit only. Leave the others' : 'the bubbles';
      ctx.say(only ? `Use your ${only} hand. Touch ${which}.` : `Reach out and touch ${which}.`);
      ctx.count('0 popped');
    },
    frame(dt, now, fresh) {
      const { g } = ctx, r = radius(), p = ctx.sample?.pose, v = ctx.view;
      if (fresh && seen(p, 'lsh', 'rsh')) {
        for (const side of ['left', 'right']) {
          if (seen(p, SIDES[side] + 'wr')) reaches[side].push(reach(p, SIDES[side]));
        }
        if (seen(p, 'lhip', 'rhip')) leans.push(Math.abs(trunkLean(p)));
      }
      if (now >= nextSpawn && targets.length < L.max) {
        const side = only || (ctx.rand() < 0.5 ? 'left' : 'right');
        const spot = reachableSpot(ctx, side, L.reach, r), pick = ctx.rand();
        // the same number of random draws with or without the task, so clinical target positions stay the same
        const color = think ? (pick < 0.55 ? GO : COLORS[pick < 0.78 ? 1 : 2]) : COLORS[Math.floor(pick * 3)];
        targets.push({ ...spot, born: now, color, id: ++tid });
        ctx.mark('target', { id: tid, side });
        nextSpawn = now + L.gap * pace * 1000;
      }
      const life = L.life * pace * 1000;
      targets = targets.filter(t => {
        // a flower to leave alone goes sooner, so waiting for it to go does not slow the game
        if (now - t.born < (think && t.color !== GO ? Math.min(life, 2500 * pace) : life)) return true;
        if (think && t.color !== GO) return false; // correctly left alone
        wrong++;
        ctx.sounds.wrong();
        return false;
      });
      let nearOther = false;
      for (const side of ['left', 'right']) {
        const hp = v && p ? handPoint(p, side) : null;
        if (!hp) continue;
        const q = v.map(hp), allowed = !only || only === side;
        const hit = targets.find(t => dist(q, t) < r + 14);
        if (hit && allowed && think && hit.color !== GO) {
          targets.splice(targets.indexOf(hit), 1);
          wrong++;
          thinkErrors++;
          ctx.sounds.wrong();
          ctx.say('Only the blue ones.', false);
        } else if (hit && allowed) {
          targets.splice(targets.indexOf(hit), 1);
          correct++;
          hits[side]++;
          ctx.mark('hit', { id: hit.id, side });
          times.push(now - hit.born);
          ctx.sounds.pop();
          ctx.burst(hit.x, hit.y);
          const c = SIDES[side];
          if (seen(p, c + 'sh', c + 'el', c + 'wr')) elbows.push(elbowAngle(p[c + 'sh'], p[c + 'el'], p[c + 'wr']));
          ctx.count(correct + ' popped');
        } else if (hit) {
          nearOther = true;
          if (!touchingOther) {
            other++;
            ctx.say(`Use your ${only} hand.`);
          }
        }
        drawHand(g, q, allowed ? '#ffd166' : '#9aa7a6');
      }
      touchingOther = nearOther;
      for (const t of targets) {
        drawBubble(g, t.x, t.y, r, t.color, 1 - (now - t.born) / life);
        if (think) { g.fillStyle = '#fff'; g.font = `bold ${Math.round(r)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SHAPE[t.color], t.x, t.y); g.textBaseline = 'alphabetic'; }
      }
    },
    result() {
      const l = round(percentile(reaches.left, 95), 2), rr = round(percentile(reaches.right, 95), 2);
      const known = (only ? [only === 'left' ? l : rr] : [l, rr]).filter(x => x != null);
      return {
        accuracy: accuracy(correct, wrong), correct, wrong,
        extra: {
          reactionTime: times.length ? Math.round(mean(times)) : null,
          reachMax: known.length ? Math.max(...known) : null, reachMaxLeft: l, reachMaxRight: rr,
          elbowAtTouch: round(mean(elbows), 0), trunkLeanMax: round(percentile(leans, 95), 1),
          thinkTask: think ? 'colour' : undefined, thinkErrors: think ? thinkErrors : undefined,
          hitsLeft: hits.left, hitsRight: hits.right, otherHandTouches: only ? other : undefined,
          handUsed: hits.left && hits.right ? 'Both' : hits.left ? 'Left' : hits.right ? 'Right' : undefined,
        },
      };
    },
  };
}

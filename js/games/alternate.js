import { mean, accuracy } from '../core/metrics.js';
import { palette, shuffle, ball, scatter, pop, shake, capital } from './balls.js';

const LEVEL = { easy: 2, medium: 3, hard: 4 };

/** True when only the colour just touched remains, so no legal move is left. */
export const stuck = (remaining, last) => remaining.length > 0 && last != null && remaining.every(c => c === last);

export function create(ctx) {
  const colours = palette(LEVEL[ctx.difficulty]), rounds = ctx.options.rounds || 3;
  const each = Math.max(2, Math.round((ctx.options.count || 9) / colours.length));
  let n = 0, correct = 0, wrong = 0, lastColour = null, last = 0, remaining = [];
  const times = [], log = [];

  function round() {
    ctx.layer.replaceChildren();
    lastColour = null;
    remaining = shuffle(colours.flatMap(c => Array(each).fill(c)));
    last = ctx.clock.now;
    ctx.say('Touch any flower to begin. Then always change colour.');
    ctx.count(`${remaining.length} left`);
    scatter(ctx, remaining.map(c => ball(c, ctx, e => picked(e.currentTarget, c))));
  }
  function picked(el, colour) {
    if (colour === lastColour) {
      wrong++;
      log.push({ time: Math.round(ctx.clock.now / 1000), color: colour, reason: 'same-color' });
      ctx.sounds.wrong();
      shake(el);
      ctx.say(`You just touched ${colour}. Choose a different colour.`, false);
      return;
    }
    correct++;
    lastColour = colour;
    remaining.splice(remaining.indexOf(colour), 1);
    times.push(ctx.clock.now - last);
    last = ctx.clock.now;
    ctx.sounds.pop();
    pop(el);
    ctx.count(`${remaining.length} left`);
    const size = colours.length * each;
    if (!ctx.practice) ctx.progress((n + (size - remaining.length) / size) / rounds);
    if (!remaining.length) {
      n++;
      if (n >= rounds && !ctx.practice) ctx.finish();
      else round();
      return;
    }
    if (stuck(remaining, lastColour)) {
      lastColour = null;
      ctx.say(`Only ${colour} is left. You may touch it.`);
    } else ctx.say(`${capital(colour)} done. Now a different colour.`, false);
  }
  return {
    begin: round,
    resize: round,
    frame() {},
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong, wrongLog: log,
      extra: { reactionTime: times.length ? Math.round(mean(times)) : null },
    }),
  };
}

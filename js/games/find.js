import { mean, accuracy } from '../core/metrics.js';
import { palette, shuffle, ball, scatter, pop, shake } from './balls.js';

const LEVEL = { easy: 2, medium: 3, hard: 4 }; // colours on screen

export function create(ctx) {
  const colours = palette(LEVEL[ctx.difficulty]), rounds = ctx.options.rounds || 3, count = ctx.options.count || 9;
  let n = 0, correct = 0, wrong = 0, left = 0, last = 0, total = 0;
  const times = [], log = [];
  const order = shuffle(colours);

  function round() {
    ctx.layer.replaceChildren();
    const target = order[n % order.length];
    const others = colours.filter(c => c !== target);
    const want = Math.max(2, Math.round(count / colours.length));
    const set = [...Array(want).fill(target), ...Array.from({ length: Math.max(1, count - want) }, (_, i) => others[i % others.length])];
    left = want;
    total = want;
    last = ctx.clock.now;
    ctx.say(`Touch every ${target} flower.`);
    ctx.count(`${left} left`);
    scatter(ctx, shuffle(set).map(c => ball(c, ctx, e => picked(e.currentTarget, c, target))));
  }
  function picked(el, colour, target) {
    if (colour !== target) {
      wrong++;
      log.push({ time: Math.round(ctx.clock.now / 1000), color: colour, expected: target });
      ctx.sounds.wrong();
      shake(el);
      ctx.say(`That one is ${colour}. Find ${target}.`, false);
      return;
    }
    correct++;
    left--;
    times.push(ctx.clock.now - last);
    last = ctx.clock.now;
    ctx.sounds.pop();
    pop(el);
    ctx.count(`${left} left`);
    if (!ctx.practice) ctx.progress((n + (total - left) / total) / rounds);
    if (left > 0) return;
    n++;
    if (n >= rounds && !ctx.practice) ctx.finish();
    else round();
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

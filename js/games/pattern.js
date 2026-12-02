import { mean, accuracy } from '../core/metrics.js';
import { h } from '../dom.js';
import { PACE } from './body.js';
import { COLOURS } from './balls.js';

const LEVEL = { easy: { pads: 3, start: 2 }, medium: { pads: 4, start: 3 }, hard: { pads: 4, start: 4 } };
const MAX_LENGTH = 12;

export function create(ctx) {
  const L = LEVEL[ctx.difficulty], keys = Object.keys(COLOURS).slice(0, L.pads), pace = PACE[ctx.options.speed] || 1;
  let seq = [], pos = 0, showing = true, queue = [], correct = 0, wrong = 0, lives = 2, best = 0, last = 0, rounds = 0;
  const times = [], log = [], pads = {};
  // Steps run on game time, so pausing also pauses the pattern.
  const later = (ms, fn) => queue.push({ at: ctx.clock.now + ms, fn });
  const pick = () => keys[Math.floor(Math.random() * keys.length)];

  function build() {
    ctx.layer.replaceChildren(h('div', { class: 'pads', style: { gridTemplateColumns: `repeat(${keys.length === 3 ? 3 : 2}, 1fr)` } }, keys.map(k => pads[k] = h('button', {
      class: 'pad', 'aria-label': COLOURS[k].name, style: { background: COLOURS[k].hex }, onclick: () => tap(k),
    }, ctx.settings.showShapes ? COLOURS[k].shape : ''))));
  }
  function flash(k, ms) {
    pads[k].classList.add('lit');
    ctx.sounds.pop();
    later(ms, () => pads[k].classList.remove('lit'));
  }
  function show() {
    showing = true;
    pos = 0;
    ctx.count(`${seq.length} steps`);
    ctx.say('Watch.');
    seq.forEach((k, i) => later(900 + i * 1000 * pace, () => flash(k, 600 * pace)));
    later(900 + seq.length * 1000 * pace, () => {
      showing = false;
      last = ctx.clock.now;
      ctx.say('Your turn.');
    });
  }
  function tap(k) {
    if (showing) return;
    times.push(ctx.clock.now - last);
    last = ctx.clock.now;
    if (k !== seq[pos]) {
      wrong++;
      log.push({ time: Math.round(ctx.clock.now / 1000), color: k, expected: seq[pos], reason: 'simon-wrong' });
      ctx.sounds.wrong();
      if (--lives <= 0 && !ctx.practice) return ctx.finish();
      ctx.say('Not quite. Watch again.');
      showing = true;
      return later(1500, show);
    }
    flash(k, 200);
    correct++;
    if (++pos < seq.length) return;
    best = Math.max(best, seq.length);
    rounds++;
    if (!ctx.practice) {
      ctx.progress(seq.length / MAX_LENGTH);
      if (seq.length >= MAX_LENGTH) return ctx.finish();
    }
    ctx.sounds.correct();
    ctx.say('Well done. One more step.');
    showing = true;
    seq.push(pick());
    later(1500, show);
  }
  return {
    begin() {
      build();
      seq = Array.from({ length: L.start }, pick);
      show();
    },
    frame(dt, now) {
      const due = queue.filter(q => q.at <= now);
      queue = queue.filter(q => q.at > now);
      due.forEach(q => q.fn());
    },
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong, wrongLog: log,
      extra: { reactionTime: times.length ? Math.round(mean(times)) : null, sequenceLength: best, roundsCompleted: rounds },
    }),
  };
}

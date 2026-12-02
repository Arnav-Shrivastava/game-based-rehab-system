import { accuracy } from '../core/metrics.js';
import { h } from '../dom.js';
import { TASKS } from '../config/tasks.js';
import { shuffle, shake } from './balls.js';

const LEVEL = { easy: 2, medium: 3, hard: 3 }; // choices shown
const picture = code => h('img', { src: new URL(`../../vendor/twemoji/${code}.svg`, import.meta.url).href, alt: '' });

export function create(ctx) {
  const task = TASKS.find(t => t.id === ctx.options.task) || TASKS[0], choices = LEVEL[ctx.difficulty];
  const showHint = ctx.difficulty !== 'hard';
  let i = 0, first = true, correct = 0, hints = 0, locked = false, queue = [];

  function step() {
    const s = task.steps[i];
    first = true;
    locked = false;
    ctx.count(`Step ${i + 1} of ${task.steps.length}`);
    ctx.say(s.prompt);
    const right = s.options.find(o => o.correct);
    const wrongs = shuffle(s.options.filter(o => !o.correct)).slice(0, choices - 1);
    ctx.layer.replaceChildren(h('div', { class: 'choices' }, shuffle([right, ...wrongs]).map(o =>
      h('button', { class: 'choice', onclick: e => pick(e.currentTarget, o) }, picture(o.pic), h('span', {}, o.text)))));
  }
  function pick(el, o) {
    if (locked) return;
    if (!o.correct) {
      hints++;
      first = false;
      ctx.sounds.wrong();
      shake(el);
      ctx.say(showHint ? o.hint : 'Not that one. Try again.');
      return;
    }
    locked = true;
    el.classList.add('right');
    ctx.sounds.correct();
    if (first) correct++;
    queue.push({ at: ctx.clock.now + 900, fn: advance });
  }
  function advance() {
    i++;
    if (!ctx.practice) ctx.progress(i / task.steps.length);
    if (i < task.steps.length) return step();
    if (!ctx.practice) return ctx.finish();
    i = 0;
    step();
  }
  return {
    begin: step,
    frame(dt, now) {
      const due = queue.filter(q => q.at <= now);
      queue = queue.filter(q => q.at > now);
      due.forEach(q => q.fn());
    },
    result() {
      const answered = i + (locked || !first ? 1 : 0);
      const missed = Math.max(0, Math.min(answered, task.steps.length) - correct);
      return {
        // Share of steps right on the first try.
        accuracy: accuracy(correct, missed), correct, wrong: missed,
        extra: { promptsNeeded: hints, taskId: task.id, taskName: task.name, stepsCorrect: correct },
      };
    },
  };
}

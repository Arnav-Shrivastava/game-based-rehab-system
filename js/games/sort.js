import { mean, accuracy } from '../core/metrics.js';
import { h } from '../dom.js';
import { COLOURS, palette, shuffle, ball, scatter, pop, shake, capital } from './balls.js';

const LEVEL = { easy: 2, medium: 3, hard: 4 };
const BASKET_SPACE = 170;

export function create(ctx) {
  const colours = palette(LEVEL[ctx.difficulty]), count = ctx.options.count || 9;
  let left = 0, correct = 0, wrong = 0, last = 0, chosen = null, dragged = false;
  const times = [], log = [];

  function build() {
    ctx.layer.replaceChildren();
    left = count;
    chosen = null;
    last = ctx.clock.now;
    const baskets = colours.map(c => h('button', {
      class: 'basket', 'data-basket': c, style: { borderColor: COLOURS[c].hex }, onclick: () => chosen && drop(chosen, c),
    }, h('span', { class: 'basket-shape', style: { color: COLOURS[c].hex } }, COLOURS[c].shape), capital(c)));
    const els = shuffle(Array.from({ length: count }, (_, i) => colours[i % colours.length])).map(c => {
      const el = ball(c, ctx, () => { if (!dragged) choose(el); });
      el.addEventListener('pointerdown', e => startDrag(e, el));
      return el;
    });
    scatter(ctx, els, BASKET_SPACE);
    ctx.layer.append(h('div', { class: 'baskets' }, baskets));
    ctx.say('Put each flower in the basket of the same colour.');
    ctx.count(`${left} left`);
  }
  function choose(el) {
    chosen?.classList.remove('chosen');
    chosen = chosen === el ? null : el;
    chosen?.classList.add('chosen');
  }
  function startDrag(e, el) {
    dragged = false;
    const x0 = e.clientX, y0 = e.clientY;
    el.setPointerCapture(e.pointerId);
    const move = ev => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!dragged && Math.hypot(dx, dy) < 10) return;
      dragged = true;
      el.classList.add('dragging');
      el.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const up = ev => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      el.style.transform = '';
      if (dragged && ev.type === 'pointerup') {
        const hit = [...ctx.layer.querySelectorAll('.basket')].find(b => {
          const r = b.getBoundingClientRect();
          return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 20;
        });
        if (hit) drop(el, hit.dataset.basket);
      }
      setTimeout(() => { dragged = false; });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function drop(el, basket) {
    const colour = el.dataset.colour;
    el.classList.remove('chosen');
    chosen = null;
    if (colour !== basket) {
      wrong++;
      log.push({ time: Math.round(ctx.clock.now / 1000), color: colour, expected: basket, reason: 'wrong-basket' });
      ctx.sounds.wrong();
      shake(el);
      ctx.say(`This flower is ${colour}. Find the ${colour} basket.`, false);
      return;
    }
    correct++;
    left--;
    times.push(ctx.clock.now - last);
    last = ctx.clock.now;
    ctx.sounds.correct();
    pop(el);
    ctx.count(`${left} left`);
    if (!ctx.practice) ctx.progress(1 - left / count);
    if (left) return;
    if (ctx.practice) build();
    else ctx.finish();
  }
  return {
    begin: build,
    resize: build,
    frame() {},
    result: () => ({
      accuracy: accuracy(correct, wrong), correct, wrong, wrongLog: log,
      extra: { reactionTime: times.length ? Math.round(mean(times)) : null },
    }),
  };
}

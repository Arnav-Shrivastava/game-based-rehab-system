/** Shared pieces for the touch games. */
import { h } from '../dom.js';
import { url, flowerSvg } from '../art.js';

/** Every colour also has its own shape, so colour is never the only clue. */
export const COLOURS = {
  red: { name: 'red', hex: '#c8352b', shape: '⬤' },
  green: { name: 'green', hex: '#1e7f4d', shape: '▲' },
  blue: { name: 'blue', hex: '#2667c9', shape: '■' },
  yellow: { name: 'yellow', hex: '#f2c230', shape: '★' },
};
export const palette = n => Object.keys(COLOURS).slice(0, n);
export const BALL = { small: 64, medium: 88, large: 116 };

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function ball(colour, ctx, onPick) {
  const c = COLOURS[colour], px = BALL[ctx.options.size || 'medium'];
  return h('button', {
    class: 'ball ball-' + colour, 'data-colour': colour, 'aria-label': c.name + ' flower',
    style: { width: px + 'px', height: px + 'px', fontSize: px * 0.4 + 'px', backgroundImage: `url("${url(flowerSvg(c.hex))}")` }, onclick: onPick,
  }, ctx.settings.showShapes ? c.shape : '');
}

/** Scatters elements without overlap by giving each a grid cell. `free` = height kept clear below. */
export function scatter(ctx, els, free = 0) {
  const { w, h: H } = ctx.size, top = 130, px = BALL[ctx.options.size || 'medium'];
  const areaH = Math.max(px, H - top - 30 - free), ratio = w / areaH;
  let cols = Math.max(1, Math.ceil(Math.sqrt(els.length * ratio)));
  cols = Math.min(cols, Math.max(1, Math.floor((w - 40) / (px + 8))));
  const rows = Math.ceil(els.length / cols), cw = (w - 40) / cols, ch = areaH / rows;
  const size = Math.min(px, cw - 8, ch - 8);
  const cells = shuffle(Array.from({ length: cols * rows }, (_, i) => i)).slice(0, els.length);
  els.forEach((el, i) => {
    const cx = cells[i] % cols, cy = Math.floor(cells[i] / cols);
    Object.assign(el.style, {
      width: size + 'px', height: size + 'px', fontSize: size * 0.4 + 'px',
      left: 20 + cx * cw + Math.random() * Math.max(0, cw - size - 8) + 'px',
      top: top + cy * ch + Math.random() * Math.max(0, ch - size - 8) + 'px',
    });
    ctx.layer.append(el);
  });
}

export function pop(el) {
  el.dispatchEvent(new CustomEvent('bloom', { bubbles: true }));
  el.disabled = true;
  el.classList.add('popping');
  setTimeout(() => el.remove(), 300);
}
export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}
export const capital = s => s[0].toUpperCase() + s.slice(1);

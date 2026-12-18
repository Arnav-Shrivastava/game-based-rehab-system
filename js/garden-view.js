/** Draws a patient's garden (see js/core/garden.js for what grows and why). */
import { h } from './dom.js';
import { url, plantSvg, PLACES, sunSvg, cloudSvg, pip } from './art.js';

const PLANT_LIMIT = 60; // the newest ones are drawn; older ones still count towards the places
const SPOT = { pond: [6, 3], bench: [64, 30], birdhouse: [88, 34], swing: [33, 34], bigtree: [76, 40] };

export function gardenScene(g, { small = false, fresh = false } = {}) {
  const plants = g.plants.slice(-PLANT_LIMIT);
  const scene = h('div', { class: 'garden-scene' + (small ? ' small' : ''), role: 'img', 'aria-label': `A garden with ${g.plants.length} plant${g.plants.length === 1 ? '' : 's'}` },
    h('img', { class: 'g-sun', src: url(sunSvg), alt: '' }),
    h('img', { class: 'g-cloud', src: url(cloudSvg), alt: '' }),
    h('div', { class: 'g-hill' }),
    g.places.map(id => h('img', { class: 'g-place g-' + id, src: url(PLACES[id]), alt: '', style: { left: SPOT[id][0] + '%', bottom: SPOT[id][1] + '%' } })),
    plants.map((p, i) => {
      // a fixed, scattered but even spot for each plant, so the garden looks the same every visit
      const n = g.plants.length - plants.length + i, across = (n * 37.7) % 92, row = (n * 7) % 3;
      return h('img', { class: 'g-plant' + (fresh && i === plants.length - 1 ? ' sprout' : ''), src: url(plantSvg(p.type)), alt: '',
        style: { left: 2 + across + '%', bottom: 4 + row * 9 + (n % 4) * 1.5 + '%', zIndex: 10 - row } });
    }),
    !g.plants.length && h('div', { class: 'g-empty' }, pip('wait'), h('p', { class: 'bubble-say' }, 'Play one game and your first plant appears here.')));
  return scene;
}

export function weekDots(g) {
  const names = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
  return h('ol', { class: 'week', 'aria-label': 'The last seven days' }, g.week.map((d, i) =>
    h('li', { class: d.count ? 'on' : '' }, h('span', { class: 'week-dot', 'aria-hidden': 'true' }, d.count ? '✿' : ''),
      h('small', {}, i === 6 ? 'Today' : names.format(d.date)), h('span', { class: 'sr' }, d.count ? `${d.count} session${d.count > 1 ? 's' : ''}` : 'rest day'))));
}

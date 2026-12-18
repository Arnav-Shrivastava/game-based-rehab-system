import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { GROUPS, GAMES } from '../games/registry.js';
import { sessionLabel, headline, counted } from '../core/progress.js';
import { setPlan } from './plan.js';
import { pip, url, gameArtSvg, tintOf } from '../art.js';
import { gameByType } from '../games/registry.js';
import { garden } from '../core/garden.js';
import { gardenScene } from '../garden-view.js';

let plan = [];

function lastResult(sessions, game) {
  const s = sessions.filter(x => x.schemaVersion >= 2 && x.gameType === game.gameType && counted(x)).pop();
  if (!s) return 'Not played yet';
  const b = headline(s), v = s[b.key];
  return v == null ? 'Last: no data' : `Last: ${v}${b.unit}`;
}

function render() {
  const p = Storage.getActivePatient();
  const mine = p ? Storage.getSessionsForPatient(p.id) : [];
  const recent = Storage.getSessions().slice(-6).reverse();
  fill($('main'),
    h('section', { class: 'hello' },
      h('div', {},
        h('h1', {}, p ? `Hello, ${UI.patientName(p)}` : 'Who is playing today?'),
        h('p', { class: 'muted' }, p ? 'Choose the games for this session, in order.' : 'Choose a patient, then choose the games.')),
      h('a', { href: 'patient.html', class: p ? 'btn' : 'btn btn-primary' }, icon('people'), p ? 'Change patient' : 'Choose a patient')),
    h('div', { class: 'callout' }, pip('think', 'callout-pip'),
      h('p', {}, h('strong', {}, 'Research preview. '), 'Movement measures have not yet been checked against clinical instruments. Do not use them alone for treatment decisions.')),
    p && h('section', { class: 'group' },
      h('div', { class: 'title-row' }, h('h2', {}, 'Your garden'), h('a', { class: 'btn', href: 'garden.html' }, 'Open my garden')),
      gardenScene(garden(mine, t => gameByType(t)?.group), { small: true })),
    GROUPS.map(g => h('section', { class: 'group' },
      h('h2', {}, g.name, h('span', { class: 'count-tag' }, GAMES.filter(x => x.group === g.id).length), h('small', {}, g.desc)),
      h('div', { class: 'cards' }, GAMES.filter(x => x.group === g.id).map(game => {
        const at = plan.indexOf(game.id);
        return h('button', {
          class: 'card' + (at >= 0 ? ' on' : ''), 'aria-pressed': at >= 0 ? 'true' : 'false',
          onclick: () => { at >= 0 ? plan.splice(at, 1) : plan.push(game.id); render(); },
        },
          h('span', { class: 'card-cover', style: { background: tintOf(game) } }, h('img', { src: url(gameArtSvg(game.id)), alt: '' }), at >= 0 && h('b', { class: 'order' }, at + 1)),
          h('span', { class: 'card-top' }, h('strong', {}, game.name)),
          h('span', { class: 'card-desc' }, game.desc),
          h('span', { class: 'card-foot' }, h('span', { class: 'tag' }, game.camera ? [icon('camera', 14), game.id === 'trace' || game.cursor ? 'Camera or touch' : 'Camera'] : [icon('hand', 14), 'Touch']),
            p && h('em', {}, lastResult(mine, game))));
      })))),
    h('section', { class: 'group' }, h('h2', {}, 'Recent sessions'),
      recent.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
          h('thead', {}, h('tr', {}, ['When', 'Patient', 'Game', 'Accuracy', 'Finished'].map(t => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, recent.map(s => h('tr', {}, h('td', {}, UI.formatDate(s.date)), h('td', {}, UI.patientName(Storage.getPatientById(s.patientId))),
            h('td', {}, sessionLabel(s)), h('td', {}, s.accuracy == null ? 'No data' : s.accuracy + '%'), h('td', {}, counted(s) ? 'Yes' : 'Stopped early'))))))
        : h('p', { class: 'muted' }, 'No sessions yet.')),
    h('div', { class: 'start-bar' },
      h('span', {}, !p ? 'Choose a patient first.' : plan.length ? `${plan.length} game${plan.length > 1 ? 's' : ''} chosen` : 'Choose at least one game.'),
      h('button', { class: 'btn btn-primary btn-big', disabled: !p || !plan.length, onclick: () => { setPlan(plan); location.href = 'play.html?game=' + plan[0]; } },
        icon('play'), 'Start session')));
}

mountShell('home.html');
render();

import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { GROUPS, GAMES } from '../games/registry.js';
import { headline, counted } from '../core/progress.js';
import { setPlan } from './plan.js';
import { INFO } from '../games/info.js';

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
  fill($('main'),
    h('section', { class: 'hello' },
      h('div', {},
        h('h1', {}, 'Choose exercises'),
        h('p', { class: 'muted' }, p ? `For ${UI.patientName(p)}. Tap the ones to do, then press Start.` : 'First choose a patient. Then tap the exercises and press Start.')),
      h('a', { href: 'patient.html', class: p ? 'btn' : 'btn btn-primary' }, icon('people'), p ? 'Change patient' : 'Choose a patient')),
    GROUPS.map(g => h('section', { class: 'group' },
      h('h2', {}, g.name, g.desc && h('small', {}, g.desc)),
      h('div', { class: 'cards' }, GAMES.filter(x => x.group === g.id).map(game => {
        const at = plan.indexOf(game.id);
        return h('button', {
          class: 'card' + (at >= 0 ? ' on' : ''), 'aria-pressed': at >= 0 ? 'true' : 'false',
          onclick: () => { at >= 0 ? plan.splice(at, 1) : plan.push(game.id); render(); },
        },
          h('span', { class: 'card-top' }, h('strong', {}, game.name), at >= 0 && h('b', { class: 'order' }, at + 1)),
          h('span', { class: 'card-desc' }, game.desc),
          h('span', { class: 'card-works' }, h('b', {}, 'Works: '), INFO[game.id].works),
          h('span', { class: 'card-works' }, h('b', {}, 'Records: '), INFO[game.id].short),
          h('span', { class: 'card-foot' }, h('span', { class: 'tag' }, game.camera ? [icon('camera', 14), game.id === 'trace' || game.cursor ? 'Camera or touch' : 'Camera'] : [icon('hand', 14), 'Touch']),
            p && h('em', {}, lastResult(mine, game))));
      })))),
    h('p', { class: 'muted small' }, 'Research preview. Movement measures have not yet been checked against clinical instruments. Do not use them alone for treatment decisions.'),
    h('div', { class: 'start-bar' },
      h('span', {}, !p ? 'Choose a patient first.' : plan.length ? `${plan.length} chosen` : 'Nothing chosen yet.'),
      h('button', { class: 'btn btn-primary btn-big', disabled: !p || !plan.length, onclick: () => { setPlan(plan); location.href = 'play.html?game=' + plan[0]; } },
        icon('play'), 'Start')));
}

mountShell('home.html');
render();

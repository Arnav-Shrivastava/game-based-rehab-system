import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { mountShell } from '../shell.js';
import { gameByType } from '../games/registry.js';
import { garden } from '../core/garden.js';
import { gardenScene, weekDots } from '../garden-view.js';

mountShell('garden.html');
const p = Storage.getActivePatient();
if (!p) {
  fill($('main'), h('div', { class: 'empty' }, h('h1', {}, 'Whose garden?'), h('a', { class: 'btn btn-primary btn-big', href: 'patient.html' }, 'Choose a patient')));
} else {
  const g = garden(Storage.getSessionsForPatient(p.id), t => gameByType(t)?.group);
  fill($('main'),
    h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, `${UI.patientName(p)}'s garden`),
      h('p', { class: 'muted' }, 'Something grows each time you take part. Nothing here ever wilts, so rest when you need to.')),
      h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, 'Play')),
    gardenScene(g),
    h('div', { class: 'garden-notes' },
      h('section', { class: 'panel-flat' }, h('h2', {}, 'This week'), weekDots(g),
        h('p', { class: 'muted' }, g.daysThisWeek ? `You played on ${g.daysThisWeek} of the last 7 days.` : 'No games in the last 7 days. Your garden is waiting, just as you left it.')),
      h('section', { class: 'panel-flat' }, h('h2', {}, `${g.plants.length} plant${g.plants.length === 1 ? '' : 's'}`),
        h('p', {}, g.next ? `${g.next.left} more and ${g.next.label} appears.` : 'Every place in the garden is open.'),
        h('p', { class: 'muted' }, 'Different kinds of games grow different plants.'))));
}

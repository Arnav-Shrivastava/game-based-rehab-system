/** Header shared by every page. */
import { Storage } from './storage.js';
import { UI } from './ui.js';
import { h, fill, $ } from './dom.js';
import { icon } from './icons.js';

const LINKS = [
  ['index.html', 'home', 'Home'], ['patient.html', 'people', 'Patients'],
  ['reports.html', 'chart', 'Progress'], ['clinic.html', 'task', 'Therapist view'], ['settings.html', 'gear', 'Settings'],
];

export function mountShell(page) {
  UI.applyPreferences();
  fill($('shell'), h('header', { class: 'top' },
    h('a', { class: 'brand', href: 'index.html' }, h('span', { class: 'brand-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), 'CogniCare'),
    h('nav', { class: 'nav', 'aria-label': 'Main' }, LINKS.map(([href, ic, text]) =>
      h('a', { href, class: 'nav-link', 'aria-current': href === page ? 'page' : null }, icon(ic), h('span', {}, text)))),
    h('div', { id: 'active-patient', class: 'active-patient' })));
  refreshPatient();
}

export function refreshPatient() {
  const p = Storage.getActivePatient();
  fill($('active-patient'), p
    ? h('a', { href: 'patient.html', class: 'chip', title: 'Change patient' }, icon('people', 18), UI.patientName(p))
    : h('a', { href: 'patient.html', class: 'chip chip-empty' }, 'Choose a patient'));
}

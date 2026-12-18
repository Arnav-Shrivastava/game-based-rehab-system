/** Header shared by every page. */
import { Storage } from './storage.js';
import { UI } from './ui.js';
import { h, fill, $ } from './dom.js';
import { icon } from './icons.js';

const LINKS = [
  ['home.html', 'home', 'Exercises'], ['patient.html', 'people', 'Patients'], ['reports.html', 'chart', 'Progress'],
  ['clinic.html', 'task', 'Therapist view'], ['settings.html', 'gear', 'Settings'],
];

export function mountShell(page) {
  UI.applyPreferences();
  document.body.classList.add('with-side');
  fill($('shell'),
    h('aside', { class: 'side' },
      h('a', { class: 'brand', href: 'index.html', title: 'About Limbloom' }, h('img', { src: 'favicon.svg', alt: '' }), 'Limbloom'),
      h('div', { id: 'active-patient', class: 'active-patient' }),
      h('nav', { class: 'nav', 'aria-label': 'Main' }, LINKS.map(([href, ic, text]) =>
        h('a', { href, class: 'nav-link', 'aria-current': href === page ? 'page' : null }, icon(ic), h('span', {}, text)))),
      h('p', { class: 'side-note' }, 'Research preview. Not a medical device.')));
  refreshPatient();
}

export function refreshPatient() {
  const p = Storage.getActivePatient();
  fill($('active-patient'), p
    ? h('a', { href: 'patient.html', class: 'chip', title: 'Change patient' }, icon('people', 18), UI.patientName(p))
    : h('a', { href: 'patient.html', class: 'chip chip-empty' }, 'Choose a patient'));
}

/** Header shared by every page. */
import { Storage } from './storage.js';
import { UI } from './ui.js';
import { h, fill, $ } from './dom.js';
import { icon } from './icons.js';
import { pip, url, pageArtSvg, sunSvg, cloudSvg, WORLDS } from './art.js';

// page, sidebar icon, label, then the drawing and cover scene at the top of that page
const LINKS = [
  ['home.html', 'home', 'Home', 'home', 'orchard'], ['patient.html', 'people', 'Patients', 'people', 'cottage'],
  ['garden.html', 'leaf', 'Garden', 'garden', 'bed'], ['reports.html', 'chart', 'Progress', 'progress', 'river'],
  ['clinic.html', 'task', 'Therapist view', 'therapist', 'orchard'], ['settings.html', 'gear', 'Settings', 'settings', 'bed'],
];

/** A sidebar, and at the top of each listed page a cover strip with the page's drawing. */
export function mountShell(page) {
  UI.applyPreferences();
  const current = LINKS.find(l => l[0] === page);
  document.body.classList.add('with-side');
  fill($('shell'),
    h('aside', { class: 'side' },
      h('a', { class: 'brand', href: 'index.html', title: 'About Limbloom' }, pip('hi', ''), 'Limbloom'),
      h('div', { id: 'active-patient', class: 'active-patient' }),
      h('nav', { class: 'nav', 'aria-label': 'Main' }, LINKS.map(([href, ic, text]) =>
        h('a', { href, class: 'nav-link', 'aria-current': href === page ? 'page' : null }, icon(ic), h('span', {}, text)))),
      h('p', { class: 'side-note' }, 'Research preview. Not a medical device.')),
    current && h('div', { class: 'page-cover', style: { background: WORLDS[current[4]].sky } },
      h('img', { class: 'cover-art', src: url(WORLDS[current[4]].ground), alt: '' }),
      h('img', { class: 'cover-sun', src: url(sunSvg), alt: '' }), h('img', { class: 'cover-cloud', src: url(cloudSvg), alt: '' })),
    current && h('div', { class: 'page-icon' }, h('img', { src: url(pageArtSvg(current[3])), alt: '' })));
  refreshPatient();
}

export function refreshPatient() {
  const p = Storage.getActivePatient();
  fill($('active-patient'), p
    ? h('a', { href: 'patient.html', class: 'chip', title: 'Change patient' }, icon('people', 18), UI.patientName(p))
    : h('a', { href: 'patient.html', class: 'chip chip-empty' }, 'Choose a patient'));
}

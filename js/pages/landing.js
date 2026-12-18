import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { GROUPS, GAMES } from '../games/registry.js';

UI.applyPreferences();
const person = (name, cls) => h('img', { class: cls, src: `img/people/${name}.svg`, alt: '' });
const step = (n, tone, who, title, text) => h('li', { class: 'l-col ' + tone }, h('b', {}, n), h('h3', {}, title), h('p', {}, text), person(who));
const list = items => h('ul', { class: 'l-list' }, items.map(t => h('li', {}, t)));

fill($('main'),
  h('header', { class: 'l-top' },
    h('span', { class: 'brand' }, h('img', { src: 'favicon.svg', alt: '' }), 'Limbloom'),
    h('a', { class: 'btn btn-primary', href: 'home.html' }, 'Start')),

  h('section', { class: 'hero' },
    h('h1', {}, 'Rehabilitation exercises with your ', h('em', {}, 'webcam.')),
    h('p', { class: 'lead' }, 'Choose an exercise, move as the screen asks, and your therapist can see how you moved.'),
    h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, icon('play'), 'Start'),
    h('p', { class: 'muted small' }, 'A research preview. Not a medical device.')),

  h('div', { class: 'l-crowd', 'aria-hidden': 'true' },
    [['rose', 'wave-1'], ['sky', 'wave-2'], ['sun', 'wave-3'], ['lilac', 'wave-4'], ['mint', 'ok']].map(([tone, who]) => h('div', { class: tone }, person(who)))),

  h('ol', { class: 'l-cols' },
    step('1', 'sky', 'point', 'Choose a patient', 'Or add a new one.'),
    step('2', 'lilac', 'thumb', 'Choose exercises', 'Tap the ones you want to do.'),
    step('3', 'mint', 'wave-3', 'Press Start and move', 'Follow the instructions on screen. Stop whenever you need to.')),

  h('section', { class: 'l-section' }, h('h2', {}, 'What you can practise'),
    h('div', { class: 'l-groups' }, GROUPS.filter(g => g.id !== 'assess').map((g, i) =>
      h('div', { class: ['rose', 'sun', 'sky'][i] }, h('h3', {}, g.name), list(GAMES.filter(x => x.group === g.id).map(x => x.name)))))),

  h('section', { class: 'l-section l-split' },
    h('div', {}, h('h2', {}, 'For therapists'),
      list(['Range of movement, speed, smoothness and body lean, repetition by repetition',
        'Fixed tests: shoulder, elbow, forward reach, finger tapping and sit-to-stand',
        'A plan per patient with your own targets, and your own scale scores',
        'Printable summaries and CSV export']),
      h('p', { class: 'muted' }, 'These measures come from a single webcam and have not yet been checked against clinical instruments. Use them alongside your own assessment, not instead of it.'),
      h('a', { class: 'btn', href: 'clinic.html' }, 'Open the therapist view')),
    h('div', {}, h('h2', {}, 'Your privacy'),
      list(['No video is saved or sent anywhere', 'No account and no server: data stays in this browser',
        'Body positions are recorded only if recording is on in Settings', 'Works without the internet once loaded']),
      h('p', { class: 'muted' }, 'Data in the browser is not encrypted. On a shared computer, use patient codes.'))),

  h('section', { class: 'l-end sun' }, person('pinch'),
    h('div', {}, h('h2', {}, 'Ready when you are.'), h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, icon('play'), 'Start')),
    person('wave-1')),

  h('footer', { class: 'l-foot' },
    h('p', {}, h('strong', {}, 'Limbloom'), ' is an undergraduate research project (UROP 2026-27) at SRM Institute of Science and Technology.'),
    h('p', {}, 'Built by ', h('strong', {}, 'Arnav'), ' and ', h('strong', {}, 'Arjya'), '. Faculty guide: ', h('strong', {}, 'Dr. P. Muthu'), ', Biomedical Engineering.'),
    h('p', { class: 'muted small' }, 'Characters: Notionists by Zoish (CC0). Pictures of food and fruit: Twemoji (CC-BY 4.0).')));

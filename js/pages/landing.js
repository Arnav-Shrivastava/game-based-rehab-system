import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { pip, url, pipSvg, plantSvg, flowerSvg, sunSvg, cloudSvg, WORLDS } from '../art.js';

UI.applyPreferences();
const img = (src, cls) => h('img', { class: cls, src, alt: '' });
const card = (art, title, text) => h('article', { class: 'l-card' }, h('div', { class: 'l-art' }, art), h('h3', {}, title), h('p', {}, text));
const world = id => h('div', { class: 'l-world l-' + id, style: { background: WORLDS[id].sky } }, img(url(WORLDS[id].ground), 'l-ground'));

fill($('main'),
  h('header', { class: 'l-top' },
    h('span', { class: 'brand' }, img(url(pipSvg('hi')), ''), 'Limbloom'),
    h('nav', { class: 'row' }, h('a', { class: 'btn btn-quiet', href: 'clinic.html' }, 'For therapists'), h('a', { class: 'btn btn-primary', href: 'home.html' }, 'Start'))),

  h('section', { class: 'hero' },
    img(url(sunSvg), 'hero-sun bob'), img(url(cloudSvg), 'hero-cloud bob'),
    h('div', { class: 'hero-text' },
      h('h1', {}, 'Small movements. ', h('em', {}, 'Growing'), ' every day.'),
      h('p', { class: 'lead' }, 'Limbloom turns rehabilitation exercises into gentle games you play with a webcam, and shows your therapist how you moved.'),
      h('div', { class: 'row' }, h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, icon('play'), 'Start playing'),
        h('a', { class: 'btn btn-big', href: '#how' }, 'How it works')),
      h('p', { class: 'muted small' }, 'A research preview. Not a medical device.')),
    h('div', { class: 'hero-pip' }, pip('cheer', 'pip-art big bob'),
      h('div', { class: 'hero-plants' }, ['daisy', 'tulip', 'sunflower', 'bluebell', 'sapling'].map((t, i) => h('img', { class: 'sprout', src: url(plantSvg(t)), alt: '', style: { animationDelay: 0.15 * i + 's' } }))))),

  h('section', { class: 'l-section' }, h('h2', {}, 'Four places to play'),
    h('div', { class: 'l-grid four' },
      card(world('orchard'), 'The Orchard', 'Reach, raise and bend. Pick fruit, pop bubbles, pinch butterflies.'),
      card(world('river'), 'The Riverside', 'Lean and stand. Catch fruit and grow a plant as you rise.'),
      card(world('bed'), 'The Flower Beds', 'Find, sort and remember, by touch or by holding your hand up.'),
      card(world('cottage'), 'The Cottage', 'Everyday tasks, one step at a time.'))),

  h('section', { class: 'l-section', id: 'how' }, h('h2', {}, 'How it works'),
    h('ol', { class: 'l-grid three' },
      card(pip('hi'), '1. Choose your games', 'A therapist can set a plan, or you can pick what you like.'),
      card(pip('cheer'), '2. Move and play', 'The camera follows your movement. Pip cheers you on. Stop whenever you need to.'),
      card(img(url(plantSvg('sunflower')), 'pip-art'), '3. Watch it grow', 'Every time you take part, something new grows in your garden.'))),

  h('section', { class: 'l-section split' },
    h('div', {}, h('h2', {}, 'For therapists'),
      h('ul', { class: 'l-list' },
        ['Range of movement, speed, smoothness and body lean, repetition by repetition',
          'Fixed tests: shoulder, elbow, forward reach, finger tapping and sit-to-stand',
          'A plan per patient with your own targets, and your own scale scores',
          'Printable summaries and CSV export'].map(t => h('li', {}, t))),
      h('p', { class: 'muted' }, 'These measures come from a single webcam and have not yet been checked against clinical instruments. Use them alongside your own assessment, not instead of it.'),
      h('a', { class: 'btn', href: 'clinic.html' }, 'Open the therapist view')),
    h('div', {}, h('h2', {}, 'Your privacy'),
      h('ul', { class: 'l-list' },
        ['No video is saved or sent anywhere', 'No account and no server: data stays in this browser',
          'Body positions are recorded only if recording is on in Settings', 'Works without the internet once loaded'].map(t => h('li', {}, t))),
      h('p', { class: 'muted' }, 'Data in the browser is not encrypted. On a shared computer, use patient codes.'))),

  h('footer', { class: 'l-foot' },
    img(url(flowerSvg('#e06a7a')), 'l-flower'),
    h('p', {}, h('strong', {}, 'Limbloom'), ' is an undergraduate research project (UROP 2026-27) at SRM Institute of Science and Technology.'),
    h('p', {}, 'Built by ', h('strong', {}, 'Arnav'), ' and ', h('strong', {}, 'Arjya'), '. Faculty guide: ', h('strong', {}, 'Dr. P. Muthu'), ', Biomedical Engineering.'),
    h('p', { class: 'muted small' }, 'Drawings are original. Food pictures: Twemoji (CC-BY 4.0).')));

import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { pip, url, plantSvg, gameArtSvg, pageArtSvg, tintOf, sunSvg, cloudSvg, WORLDS } from '../art.js';
import { GAMES } from '../games/registry.js';

UI.applyPreferences();
const img = (src, cls) => h('img', { class: cls, src, alt: '' });
const game = id => GAMES.find(g => g.id === id);
const art = id => img(url(gameArtSvg(id)), 'l-draw');

/** A small picture of the app, drawn with the app's own parts so it never goes out of date. */
const appWindow = () => h('div', { class: 'l-window', 'aria-hidden': 'true' },
  h('div', { class: 'w-bar' }, h('i', {}), h('i', {}), h('i', {})),
  h('div', { class: 'w-body' },
    h('div', { class: 'w-side' },
      h('span', { class: 'w-brand' }, pip('hi', ''), 'Limbloom'),
      [['home', 'Home'], ['garden', 'Garden'], ['progress', 'Progress'], ['therapist', 'Therapist view'], ['settings', 'Settings']]
        .map(([id, text], i) => h('span', { class: 'w-link' + (i ? '' : ' on') }, img(url(pageArtSvg(id)), ''), text))),
    h('div', { class: 'w-page' },
      h('div', { class: 'w-cover', style: { background: WORLDS.orchard.sky } }, img(url(WORLDS.orchard.ground), 'w-ground'), img(url(sunSvg), 'w-sun'), img(url(cloudSvg), 'w-cloud')),
      h('div', { class: 'w-icon' }, img(url(pageArtSvg('home')), '')),
      h('p', { class: 'w-title' }, 'Who is playing today?'),
      h('div', { class: 'w-cards' }, ['reach', 'pinch', 'balance', 'find'].map(id =>
        h('span', { class: 'w-card' }, h('span', { class: 'w-art', style: { background: tintOf(game(id)) } }, art(id)), h('b', {}, game(id).name)))))));

const column = (title, text) => h('div', { class: 'l-col' }, h('h3', {}, title), h('p', {}, text));
const place = (tone, title, text, ids) => h('article', { class: 'l-tile ' + tone }, h('h3', {}, title), h('p', {}, text),
  h('div', { class: 'l-draws' }, ids.map(art)));
const list = items => h('ul', { class: 'l-list' }, items.map(t => h('li', {}, t)));

fill($('main'),
  h('header', { class: 'l-top' },
    h('span', { class: 'brand' }, pip('hi', ''), 'Limbloom'),
    h('nav', { class: 'l-nav', 'aria-label': 'On this page' },
      h('a', { href: '#places' }, 'Games'), h('a', { href: '#how' }, 'How it works'), h('a', { href: '#therapists' }, 'For therapists'), h('a', { href: '#privacy' }, 'Privacy')),
    h('a', { class: 'btn btn-primary', href: 'home.html' }, 'Start')),

  h('section', { class: 'hero' },
    h('div', { class: 'hero-cast' }, img(url(plantSvg('tulip')), 'w-plant'), pip('hi', 'pip-art'), pip('cheer', 'pip-art mid bob'), pip('think', 'pip-art'), img(url(plantSvg('sunflower')), 'w-plant')),
    h('h1', {}, 'Small movements.', h('br'), 'Growing every day.'),
    h('p', { class: 'lead' }, 'Rehabilitation exercises as gentle webcam games, with a clear view of how you moved for your therapist.'),
    h('div', { class: 'row hero-buttons' }, h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, icon('play'), 'Start playing'),
      h('a', { class: 'btn btn-big btn-tint', href: '#how' }, 'See how it works')),
    h('p', { class: 'muted small' }, 'A research preview. Not a medical device.')),

  h('div', { class: 'l-stage' }, appWindow()),

  h('section', { class: 'l-cols', id: 'how' },
    column('Choose your games', 'A therapist can set a plan, or you can pick what you like.'),
    column('Move and play', 'The camera follows your movement. Stop whenever you need to.'),
    column('Watch it grow', 'Every time you take part, something new grows in your garden.')),

  h('section', { class: 'l-section', id: 'places' }, h('h2', {}, 'Four places to play.'),
    h('div', { class: 'l-bento' },
      place('rose', 'The Orchard', 'Reach, raise and bend. Pick fruit, pop bubbles, pinch butterflies.', ['reach', 'raise', 'pinch']),
      place('sky', 'The Riverside', 'Lean and stand. Catch fruit and grow a plant as you rise.', ['balance', 'rise']),
      place('lilac', 'The Flower Beds', 'Find, sort and remember, by touch or by holding your hand up.', ['find', 'sort']),
      place('sand', 'The Cottage', 'Everyday tasks, one step at a time.', ['tasks', 'trace', 'shelf']))),

  h('section', { class: 'l-section l-split', id: 'therapists' },
    h('div', {}, h('h2', {}, 'For therapists.'),
      list(['Range of movement, speed, smoothness and body lean, repetition by repetition',
        'Fixed tests: shoulder, elbow, forward reach, finger tapping and sit-to-stand',
        'A plan per patient with your own targets, and your own scale scores',
        'Printable summaries and CSV export']),
      h('p', { class: 'muted' }, 'These measures come from a single webcam and have not yet been checked against clinical instruments. Use them alongside your own assessment, not instead of it.'),
      h('a', { class: 'btn', href: 'clinic.html' }, 'Open the therapist view')),
    h('div', { id: 'privacy' }, h('h2', {}, 'Your privacy.'),
      list(['No video is saved or sent anywhere', 'No account and no server: data stays in this browser',
        'Body positions are recorded only if recording is on in Settings', 'Works without the internet once loaded']),
      h('p', { class: 'muted' }, 'Data in the browser is not encrypted. On a shared computer, use patient codes.'),
      h('div', { class: 'l-draws' }, art('as-sts'), art('as-reach')))),

  h('section', { class: 'l-end' }, pip('cheer', 'pip-art mid'), h('h2', {}, 'Ready when you are.'),
    h('a', { class: 'btn btn-primary btn-big', href: 'home.html' }, 'Start playing')),

  h('footer', { class: 'l-foot' },
    h('p', {}, h('strong', {}, 'Limbloom'), ' is an undergraduate research project (UROP 2026-27) at SRM Institute of Science and Technology.'),
    h('p', {}, 'Built by ', h('strong', {}, 'Arnav'), ' and ', h('strong', {}, 'Arjya'), '. Faculty guide: ', h('strong', {}, 'Dr. P. Muthu'), ', Biomedical Engineering.'),
    h('p', { class: 'muted small' }, 'Drawings are original. Food pictures: Twemoji (CC-BY 4.0).')));

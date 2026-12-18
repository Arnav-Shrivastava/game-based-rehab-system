/**
 * All of Limbloom's drawings, made here as SVG text: Pip the sprout, flowers, garden plants and the four worlds.
 * Original artwork in a hand-drawn black-line style. No downloaded pictures and no licences to track.
 * Every value passed in is a colour or a number chosen by the code, never stored or typed data.
 */
import { h } from './dom.js';

const INK = '#1f1d1a';
const svg = (w, hgt, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}">${body}</svg>`;
export const url = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const line = (d, w = 3.5, fill = 'none', stroke = INK) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, fill = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

/* ---------- Pip ---------- */

const ARMS = {
  hi: ['M38 80 C24 84 20 94 19 101', 'M92 76 C106 66 108 54 104 44'],
  cheer: ['M38 74 C22 66 18 52 22 42', 'M92 74 C108 66 112 52 108 42'],
  wait: ['M39 80 C27 86 24 96 25 104', 'M91 80 C103 86 106 96 105 104'],
  think: ['M39 80 C27 86 26 96 30 103', 'M91 84 C104 90 92 100 80 88'],
  rest: ['M39 84 C30 94 34 104 46 104', 'M91 84 C100 94 96 104 84 104'],
};
const FACE = {
  hi: dot(54, 70, 4) + dot(77, 70, 4) + line('M56 83 Q65 93 75 83'),
  cheer: line('M48 71 Q54 63 60 71') + line('M71 71 Q77 63 83 71') + line('M54 81 Q65 99 77 81 Z', 3.5, '#e98b6d'),
  wait: dot(54, 71, 4) + dot(77, 71, 4) + line('M58 84 Q65 89 72 84'),
  think: dot(56, 68, 4) + dot(79, 68, 4) + line('M59 86 Q66 83 73 86'),
  rest: line('M49 70 Q54 75 59 70') + line('M72 70 Q77 75 82 70') + line('M59 85 Q65 89 71 85'),
};

/** Pip, the sprout with limbs. mood: hi, cheer, wait, think or rest. Ink line on white, with green leaves. */
export function pipSvg(mood = 'hi') {
  const [left, right] = ARMS[mood] || ARMS.hi;
  return svg(130, 140,
    line(left, 3) + line(right, 3)
    + line('M52 106 C50 118 48 124 40 128', 3) + line('M78 106 C80 118 83 124 91 128', 3)
    + line('M65 42 C64 32 66 27 65 20', 3)
    + line('M65 24 C50 6 28 10 27 16 C34 32 54 34 65 24 Z', 2.6, '#8fcf7a')
    + line('M66 22 C76 2 102 4 104 11 C96 28 78 32 66 22 Z', 2.6, '#b4e09a')
    + line('M65 41 C90 40 100 60 96 80 C93 100 80 108 64 108 C46 108 34 99 33 80 C31 59 42 42 65 41 Z', 3, '#fff')
    + (FACE[mood] || FACE.hi)
    + dot(45, 82, 4, '#f7b9a6') + dot(86, 82, 4, '#f7b9a6'));
}
export const pip = (mood = 'hi', cls = 'pip-art') => h('img', { class: cls, src: url(pipSvg(mood)), alt: '' });

/* ---------- flowers (the pieces in the memory games) ---------- */

/** A six-petal flower head in one colour with a pale centre, so the shape symbol on top stays readable. */
export function flowerSvg(hex) {
  let petals = '';
  for (let i = 0; i < 6; i++) petals += `<ellipse cx="50" cy="23" rx="18" ry="21" fill="${hex}" stroke="${INK}" stroke-width="3" transform="rotate(${i * 60 + (i % 2 ? 3 : -2)} 50 50)"/>`;
  return svg(100, 100, petals + `<circle cx="50" cy="50" r="24" fill="${hex}" stroke="#fff" stroke-width="5"/>`);
}

/* ---------- garden plants ---------- */

const stem = (top, x = 40) => line(`M${x} 96 C${x - 3} 80 ${x + 3} 62 ${x} ${top}`, 3.5, 'none', '#3f7d4a') + line(`M${x} 80 C${x - 18} 80 ${x - 22} 66 ${x - 21} 64 C${x - 8} 62 ${x - 2} 72 ${x} 80 Z`, 2.5, '#8fcf7a');
const petalsAt = (x, y, n, rx, ry, off, fill) => Array.from({ length: n }, (_, i) => `<ellipse cx="${x}" cy="${y - off}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="2.5" transform="rotate(${i * 360 / n} ${x} ${y})"/>`).join('');

/** One picture per kind of plant. The names are used by js/core/garden.js. */
export const PLANTS = {
  daisy: () => stem(40) + petalsAt(40, 36, 8, 7, 12, 14, '#fff') + dot(40, 36, 9, '#f2c14e'),
  tulip: () => stem(46) + line('M24 28 C24 52 34 56 40 56 C50 56 58 50 56 28 L48 40 L40 24 L32 40 Z', 3, '#e06a7a'),
  sunflower: () => stem(40) + petalsAt(40, 34, 12, 6, 13, 17, '#f6c945') + `<circle cx="40" cy="34" r="12" fill="#8a5a2b" stroke="${INK}" stroke-width="2.5"/>`,
  lavender: () => stem(40) + [0, 1, 2, 3, 4].map(i => `<ellipse cx="${40 + (i % 2 ? 7 : -7)}" cy="${22 + i * 9}" rx="8" ry="6" fill="#a98fd6" stroke="${INK}" stroke-width="2.5"/>`).join('') + `<ellipse cx="40" cy="14" rx="6" ry="8" fill="#a98fd6" stroke="${INK}" stroke-width="2.5"/>`,
  bluebell: () => stem(30) + [[24, 40], [56, 34], [34, 56]].map(([x, y]) => line(`M40 ${y - 14} Q${x} ${y - 20} ${x} ${y - 8}`, 2.5, 'none', '#3f7d4a') + line(`M${x - 10} ${y + 6} C${x - 9} ${y - 12} ${x + 9} ${y - 12} ${x + 10} ${y + 6} L${x + 4} ${y + 2} L${x} ${y + 8} L${x - 4} ${y + 2} Z`, 2.5, '#7fa8e8')).join(''),
  fern: () => [-30, -12, 8, 28].map((dx, i) => line(`M40 96 C40 70 ${40 + dx} ${50 + (i % 2) * 8} ${40 + dx * 1.3} ${34 + (i % 2) * 10}`, 3, 'none', '#3f7d4a') + line(`M${40 + dx * 0.7} 62 q ${dx > 0 ? 12 : -12} -4 ${dx > 0 ? 16 : -16} 4`, 3, 'none', '#3f7d4a')).join(''),
  mushroom: () => line('M32 96 C32 76 34 68 34 62 L48 62 C48 70 50 80 50 96 Z', 3, '#f7eeda') + line('M12 64 C12 30 68 30 70 64 C52 72 30 72 12 64 Z', 3, '#e06a4f') + dot(30, 52, 5, '#fff') + dot(48, 46, 4, '#fff') + dot(58, 60, 4, '#fff'),
  sapling: () => line('M40 96 C39 80 41 66 40 54', 5, 'none', '#7a5230') + line('M40 12 C66 10 74 34 64 46 C68 62 46 66 40 58 C30 68 10 58 16 46 C6 34 16 10 40 12 Z', 3, '#7dbb6c') + dot(30, 34, 4, '#e06a4f') + dot(50, 26, 4, '#e06a4f') + dot(52, 46, 4, '#e06a4f'),
};
export const plantSvg = type => svg(80, 100, (PLANTS[type] || PLANTS.daisy)());

/** Things that appear in the garden as it fills up. */
export const PLACES = {
  pond: svg(160, 80, line('M10 44 C14 12 150 8 152 42 C150 74 20 78 10 44 Z', 3, '#a8d8ea') + line('M40 46 q10 -7 20 0 M92 34 q10 -7 20 0', 2.5) + line('M108 56 C104 44 126 44 130 52 L118 54 Z', 2.5, '#7dbb6c')),
  bench: svg(120, 80, line('M10 34 L110 34 L106 46 L14 46 Z', 3, '#d9a566') + line('M16 16 L104 16 L104 26 L16 26 Z', 3, '#d9a566') + line('M24 46 L20 74 M96 46 L100 74 M22 26 L24 34 M98 26 L96 34', 4)),
  birdhouse: svg(70, 110, line('M35 68 L35 106', 5) + line('M14 32 L56 32 L54 68 L16 68 Z', 3, '#e98b6d') + line('M6 34 L35 8 L64 34', 4) + dot(35, 48, 8) + line('M28 62 L42 62', 3)),
  swing: svg(130, 120, line('M14 114 L34 12 L98 12 L116 114', 4) + line('M52 12 L52 76 M80 12 L80 76', 2.5) + line('M44 76 L88 76', 7)),
  bigtree: svg(170, 190, line('M74 186 C78 150 76 130 70 108 L100 108 C94 132 94 156 100 186 Z', 3.5, '#a9784c') + line('M86 10 C132 4 164 40 148 70 C172 98 136 134 108 116 C88 138 50 130 46 112 C10 120 4 74 28 66 C16 30 52 6 86 10 Z', 3.5, '#8fcf7a') + dot(60, 56, 7, '#e06a4f') + dot(110, 46, 7, '#e06a4f') + dot(120, 88, 7, '#e06a4f') + dot(74, 90, 7, '#e06a4f')),
};

/* ---------- worlds ---------- */

const grass = (w, y, n) => Array.from({ length: n }, (_, i) => { const x = 18 + i * (w / n); return line(`M${x} ${y} l -6 -14 M${x} ${y} l 1 -18 M${x} ${y} l 8 -12`, 2.5, 'none', '#3f7d4a'); }).join('');
const flowerDot = (x, y, c) => [0, 72, 144, 216, 288].map(a => `<circle cx="${x}" cy="${y - 8}" r="6" fill="${c}" stroke="${INK}" stroke-width="2" transform="rotate(${a} ${x} ${y})"/>`).join('') + dot(x, y, 4, '#f2c14e');
const ground = extra => svg(1200, 150, line('M-10 80 C160 44 330 96 520 68 C720 40 880 98 1210 56 L1210 160 L-10 160 Z', 3.5, '#cbe7b4') + extra);

/** The strip along the bottom of the screen for each world. */
export const WORLDS = {
  orchard: { name: 'The Orchard', ground: ground(grass(1200, 126, 11) + flowerDot(150, 112, '#fff') + flowerDot(790, 104, '#e06a7a') + flowerDot(1060, 118, '#fff')), sky: '#dff1f7' },
  river: { name: 'The Riverside', ground: ground(line('M-10 112 C180 92 320 134 520 114 C740 94 900 138 1210 108 L1210 160 L-10 160 Z', 3, '#a8d8ea') + line('M200 132 q14 -9 28 0 M620 138 q14 -9 28 0 M930 130 q14 -9 28 0', 2.5) + grass(1200, 92, 7)), sky: '#e4f3f2' },
  bed: { name: 'The Flower Beds', ground: ground(grass(1200, 130, 14) + [90, 250, 420, 600, 760, 930, 1100].map((x, i) => flowerDot(x, 100 + (i % 3) * 12, ['#e06a7a', '#7fa8e8', '#fff', '#a98fd6'][i % 4])).join('')), sky: '#eaf6e6' },
  cottage: { name: 'The Cottage', ground: ground(line('M930 118 L930 60 L1000 26 L1072 60 L1072 118 Z', 3.5, '#f7e3b0') + line('M916 66 L1000 24 L1088 66', 5, 'none', '#b5533c') + line('M984 118 L984 82 L1012 82 L1012 118', 3, '#d9a566') + grass(900, 120, 8) + flowerDot(880, 104, '#e06a7a')), sky: '#fdf0dc' },
};
export const cloudSvg = svg(150, 70, line('M24 56 C-2 56 4 26 32 32 C34 4 84 0 90 28 C106 12 140 22 130 42 C152 46 146 62 124 58 Z', 3, '#fff'));
export const sunSvg = svg(90, 90, Array.from({ length: 8 }, (_, i) => `<line x1="45" y1="6" x2="45" y2="16" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" transform="rotate(${i * 45} 45 45)"/>`).join('') + `<circle cx="45" cy="45" r="22" fill="#f6c945" stroke="${INK}" stroke-width="3.5"/>`);

/** Which world a game lives in. Assessments are deliberately plain so nothing distracts from the measurement. */
export function worldOf(game) {
  if (game.kind === 'assessment') return null;
  return { arm: 'orchard', balance: 'river', mind: 'bed', daily: 'cottage' }[game.group] || null;
}

/* ---------- one drawing for every game and page ---------- */

const L = (d, fill = 'none', w = 2.6) => line(d, w, fill);
const C = (x, y, r, fill = '#fff', w = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>`;
const fruit = (x, y, r, fill) => C(x, y, r, fill) + L(`M${x} ${y - r} q0 -6 4 -8`) + L(`M${x + 3} ${y - r - 5} q9 -6 13 0 q-7 7 -13 0 Z`, '#b4e09a', 2);
const bloom = (x, y, r, fill) => [0, 60, 120, 180, 240, 300].map(a => `<ellipse cx="${x}" cy="${y - r * 0.68}" rx="${r * 0.42}" ry="${r * 0.52}" fill="${fill}" stroke="${INK}" stroke-width="2" transform="rotate(${a} ${x} ${y})"/>`).join('') + C(x, y, r * 0.38, '#fff', 2);
const person = (x, y) => C(x, y, 9) + L(`M${x} ${y + 9} L${x} ${y + 38} M${x} ${y + 38} L${x - 9} ${y + 58} M${x} ${y + 38} L${x + 9} ${y + 58}`);
const chair = x => L(`M${x} 34 L${x} 78 M${x} 58 L${x + 24} 58 L${x + 24} 78`);
const hand = (x, y) => L(`M${x} ${y + 22} L${x} ${y} q3 -6 6 0 L${x + 6} ${y + 11} L${x + 6} ${y - 6} q3 -6 6 0 L${x + 12} ${y + 11} L${x + 12} ${y - 3} q3 -6 6 0 L${x + 18} ${y + 13} q10 -9 11 0 L${x + 19} ${y + 28} q-12 10 -19 -6 Z`, '#fff');
const arrow = (d, head) => L(d) + L(head);
const finger = d => L(d, 'none', 11) + `<path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`;

const ART = {
  reach: () => hand(24, 40) + fruit(82, 36, 17, '#f4978e') + L('M54 40 l10 -3 M55 50 l11 0'),
  raise: () => person(44, 24) + L('M44 40 L68 22 L84 16') + L('M44 40 L32 56') + fruit(100, 20, 11, '#f4978e'),
  bilateral: () => hand(14, 46) + hand(78, 46) + C(30, 24, 13, '#a9d2f5') + C(90, 24, 13, '#a9d2f5') + L('M55 24 l10 0'),
  shelf: () => L('M14 62 L106 62 M22 62 L22 76 M98 62 L98 76', 'none', 3) + fruit(32, 50, 11, '#f4978e') + fruit(60, 50, 11, '#f6cf65') + fruit(88, 50, 11, '#b4e09a'),
  paddle: () => `<ellipse cx="50" cy="38" rx="26" ry="22" fill="#f4978e" stroke="${INK}" stroke-width="2.6" transform="rotate(-25 50 38)"/>` + L('M64 57 L78 77', 'none', 7) + C(92, 28, 9, '#f6cf65') + L('M84 46 q10 0 16 -8 M84 58 q16 0 26 -14'),
  pinch: () => L('M62 36 C40 4 26 30 56 40 C32 44 42 72 62 48 Z', '#cdb8f0') + L('M66 36 C88 4 102 30 72 40 C96 44 86 72 66 48 Z', '#cdb8f0') + L('M64 28 L64 56', 'none', 4) + L('M64 30 q-6 -14 -14 -14 M64 30 q6 -14 14 -14') + L('M18 80 q20 0 34 -12 M28 86 q22 -2 36 -14'),
  trace: () => `<path d="M16 68 C44 14 56 90 74 46 S98 30 100 24" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="3 8"/>` + C(16, 68, 7, '#f6cf65') + L('M100 24 L100 6 L114 11 L100 16', '#f4978e'),
  balance: () => L('M30 56 L90 56 L82 80 L38 80 Z', '#e9c08a') + L('M34 64 L86 64 M46 56 L44 80 M60 56 L60 80 M74 56 L76 80', 'none', 1.8) + fruit(58, 28, 12, '#f4978e') + L('M32 14 l0 10 M88 24 l0 10'),
  rise: () => chair(16) + L('M70 62 L100 62 L95 80 L75 80 Z', '#f0a98c') + L('M85 62 L85 28') + L('M85 46 q-18 2 -18 -12 q16 -2 18 12 Z', '#b4e09a') + L('M85 38 q18 2 18 -12 q-16 -2 -18 12 Z', '#b4e09a') + arrow('M54 62 L54 24', 'M47 31 L54 23 L61 31'),
  find: () => bloom(28, 52, 17, '#a9d2f5') + bloom(62, 42, 17, '#f4978e') + bloom(96, 58, 17, '#a9d2f5') + C(62, 42, 26, 'none', 2),
  alternate: () => bloom(32, 46, 19, '#f4978e') + bloom(88, 46, 19, '#b4e09a') + arrow('M46 18 q14 -10 28 0', 'M67 9 L75 19 L63 20') + arrow('M74 76 q-14 10 -28 0', 'M53 85 L45 75 L57 74'),
  sort: () => bloom(36, 24, 13, '#a9d2f5') + bloom(84, 24, 13, '#f6cf65') + L('M16 52 L56 52 L51 80 L21 80 Z', '#a9d2f5') + L('M64 52 L104 52 L99 80 L69 80 Z', '#f6cf65'),
  pattern: () => [[30, 10, '#fff'], [64, 10, '#cdb8f0'], [30, 48, '#fff'], [64, 48, '#fff']].map(([x, y, f]) => `<rect x="${x}" y="${y}" width="28" height="32" rx="6" fill="${f}" stroke="${INK}" stroke-width="2.6"/>`).join('') + L('M100 16 l8 -8 M102 28 l12 -2'),
  tasks: () => L('M34 40 L86 40 C86 70 74 80 60 80 C46 80 34 70 34 40 Z', '#fff') + L('M86 46 q18 -2 14 12 q-4 10 -18 8') + L('M48 30 q-6 -8 0 -16 M62 30 q-6 -8 0 -16 M76 30 q-6 -8 0 -16') + L('M24 84 L96 84'),
  'as-abduction': () => person(50, 22) + L('M50 38 L84 26') + L('M50 38 L38 60') + arrow('M66 66 q22 -8 22 -28', 'M83 44 L89 36 L93 46'),
  'as-flexion': () => C(40, 22, 9) + L('M49 19 l7 3 l-7 4') + L('M40 31 L40 60 L40 80 L50 80') + L('M40 38 L80 30') + arrow('M54 68 q28 -6 30 -28', 'M78 46 L84 38 L90 47'),
  'as-elbow': () => finger('M34 16 L46 62 L90 46') + C(46, 62, 7, '#f6cf65') + arrow('M80 36 q-8 -18 -30 -16', 'M57 13 L49 20 L58 26'),
  'as-reach': () => person(34, 20) + L('M34 36 L72 36') + arrow('M80 36 L106 36', 'M99 29 L107 36 L99 43') + L('M58 68 L108 68 M58 62 L58 74 M70 64 L70 72 M82 64 L82 72 M94 64 L94 72 M108 62 L108 74', 'none', 2),
  'as-tapping': () => finger('M16 80 L30 58') + finger('M30 58 C30 30 52 18 76 30') + finger('M30 58 C40 80 66 76 78 56') + L('M88 37 l10 -5 M90 44 l12 0 M88 51 l10 5'),
  'as-sts': () => chair(18) + arrow('M58 70 L58 30', 'M51 37 L58 29 L65 37') + C(90, 50, 20) + L('M90 38 L90 50 L99 55 M90 30 L90 22 M84 22 L96 22'),
};
const TINT = { arm: '#fdecea', balance: '#e3f1f8', mind: '#efe9fb', daily: '#fdf1dc', assess: '#eef3e8' };
export const gameArtSvg = id => svg(120, 90, (ART[id] || ART.reach)());
export const tintOf = game => TINT[game.group] || '#f4f3f0';

const PAGE = {
  home: () => L('M14 30 L14 56 L50 56 L50 30', '#fff') + L('M26 56 L26 40 L38 40 L38 56', '#f6cf65') + L('M6 33 L32 9 L58 33'),
  people: () => C(23, 22, 11) + L('M6 56 C6 34 40 34 40 56 Z', '#a9d2f5') + C(45, 27, 9) + L('M36 56 C36 40 60 40 58 56 Z', '#f4978e'),
  garden: () => L('M32 38 L32 60') + L('M32 54 q-16 0 -18 -10 q14 -2 18 10 Z', '#b4e09a', 2) + bloom(32, 25, 20, '#f6cf65'),
  progress: () => L('M10 8 L10 56 L58 56') + [[18, 38, '#a9d2f5'], [32, 26, '#cdb8f0'], [46, 16, '#b4e09a']].map(([x, y, f]) => `<rect x="${x}" y="${y}" width="9" height="${56 - y}" fill="${f}" stroke="${INK}" stroke-width="2.4"/>`).join(''),
  therapist: () => L('M14 12 L50 12 L50 58 L14 58 Z', '#fff') + L('M24 12 L24 6 L40 6 L40 12 Z', '#f6cf65') + L('M21 24 L43 24') + L('M19 42 L26 42 L30 33 L35 50 L39 42 L45 42'),
  settings: () => [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="28" y="6" width="8" height="12" rx="2" fill="#fff" stroke="${INK}" stroke-width="2.4" transform="rotate(${a} 32 32)"/>`).join('') + C(32, 32, 18) + C(32, 32, 7, '#cdb8f0'),
};
export const pageArtSvg = id => svg(64, 64, (PAGE[id] || PAGE.home)());

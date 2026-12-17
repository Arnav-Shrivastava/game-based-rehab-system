import test from 'node:test';
import assert from 'node:assert/strict';
import { trialsToCsv, TESTS } from '../js/core/validation.js';
import { parseCsv, prepare, buildReport, blandAltmanSvg, band } from '../tools/analyse_agreement.mjs';

function rng(seed) { let s = seed; const u = () => { s = (s * 1664525 + 1013904223) % 4294967296; return (s + 1) / 4294967297; }; return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()); }
/** Made-up volunteers: the app reads 2 degrees high with 3 degrees of noise, plus a personal offset. No real data. */
function fake(people = 12) {
  const g = rng(3), t = [];
  for (let p = 1; p <= people; p++) for (const test of Object.keys(TESTS)) for (const side of ['left', 'right']) for (const target of TESTS[test].angles) for (const repeat of [1, 2]) {
    const own = g(), reference = target + Math.round(g()), a2 = +(reference + 2 + own + 3 * g()).toFixed(1);
    t.push({ code: 'V' + String(p).padStart(2, '0'), date: '2026-12-18', test, side, target, repeat, tool: p % 2 ? 'goniometer' : 'inclinometer', reference, a2, a3: +(a2 + 1).toFixed(1), sd2: 1, sd3: 1, frames: 90, fps: 30, visiblePct: 100, brightness: 120, scalePct: 25, tilt: 1, attempts: 1 });
  }
  return t;
}

test('the CSV the page exports is read back unchanged, including quotes and missing values', () => {
  const rows = parseCsv(trialsToCsv([{ code: 'V01', test: 'elbow', side: 'left', target: 30, repeat: 1, tool: 'jig, board "A"', reference: 31, a2: null }]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].participantCode, 'V01'); assert.equal(rows[0].referenceTool, 'jig, board "A"'); assert.equal(rows[0].appAngle2d, ''); assert.equal(rows[0].view, 'side');
});

test('rows without a reference or an app angle are counted as skipped, not treated as zero', () => {
  const { rows, skipped } = prepare([{ participantCode: 'V01', referenceAngle: '60', appAngle2d: '61', test: 'elbow' }, { participantCode: 'V01', referenceAngle: '', appAngle2d: '61' }, { participantCode: 'V02', referenceAngle: '60', appAngle2d: '' }, { referenceAngle: '1', appAngle2d: '1' }]);
  assert.equal(rows.length, 1); assert.equal(skipped.length, 3);
});

test('angle bands follow the reference angle', () => {
  assert.equal(band(30), 'low (under 45)'); assert.equal(band(60), 'middle (45 to 90)'); assert.equal(band(90), 'middle (45 to 90)'); assert.equal(band(120), 'high (over 90)');
});

test('the report finds the known bias in made-up data and warns against over-claiming', () => {
  const md = buildReport(parseCsv(trialsToCsv(fake())), 'fake.csv'), all = md.split('\n').find(l => l.startsWith('| All |'));
  assert.ok(md.includes('12 participants') && md.includes('Source: fake.csv'));
  const bias = Number(all.split('|')[4].trim().split(' ')[0]);
  assert.ok(Math.abs(bias - 2) < 0.6, 'bias ' + bias); // the app was made to read 2 degrees high
  for (const h of ['By test', 'By test and angle range', 'By reference tool', 'inclinometer', 'goniometer', 'does not|nothing about patients|Do not say']) assert.ok(new RegExp(h).test(md), h);
  assert.ok(md.includes('Shoulder raised to the side'));
});

test('the Bland-Altman plot is a valid SVG with a point for every reading', () => {
  const { rows } = prepare(parseCsv(trialsToCsv(fake(3)))), sub = rows.filter(r => r.test === 'abduction'), svg = blandAltmanSvg(sub, 'app2', 'Test');
  assert.ok(svg.startsWith('<svg') && svg.trim().endsWith('</svg>'));
  assert.equal((svg.match(/<circle/g) || []).length, sub.length);
  assert.equal(blandAltmanSvg([], 'app2', 'x'), null);
});

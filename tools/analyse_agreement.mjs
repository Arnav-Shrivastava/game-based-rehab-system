/**
 * Turns the validation page's CSV into an agreement report (Markdown) and Bland-Altman plots (SVG).
 *
 *   node tools/analyse_agreement.mjs trials.csv [outFolder]
 *
 * No libraries. The maths is in js/core/agreement.js (tested). Differences are app minus reference.
 * Read METRICS.md for what each column means and for the limits of this comparison.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { summarise } from '../js/core/agreement.js';

/** Minimal CSV reader: quoted fields, doubled quotes, CRLF or LF. Returns an array of objects. */
export function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); if (row.some(x => x !== '')) rows.push(row); }
  const head = rows.shift() || [];
  return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])));
}

const num = v => v === '' || v == null ? null : Number.isFinite(Number(v)) ? Number(v) : null;
export const band = ref => ref < 45 ? 'low (under 45)' : ref <= 90 ? 'middle (45 to 90)' : 'high (over 90)';

/** Rows of the CSV as {id, test, view, tool, ref, app2, app3, band} with unusable rows counted and left out. */
export function prepare(records) {
  const rows = [], skipped = [];
  for (const r of records) {
    const ref = num(r.referenceAngle), app2 = num(r.appAngle2d);
    if (!r.participantCode || ref == null || app2 == null) { skipped.push(r); continue; }
    rows.push({ id: r.participantCode, test: r.test, view: r.view, tool: r.referenceTool, ref, app2, app3: num(r.appAngle3d), band: band(ref) });
  }
  return { rows, skipped };
}

const fmt = (v, u = '') => v == null ? '-' : v + u;
const cell = s => s.n ? [s.n, s.participants, `${s.bias} [${s.biasCI ? s.biasCI.join(', ') : '-'}]`, s.mae, `${s.within5}% / ${s.within10}%`, s.loa ? s.loa.join(' to ') : '-', fmt(s.icc)] : [0, 0, '-', '-', '-', '-', '-'];
const HEAD = ['Group', 'Readings', 'People', 'Bias, degrees [95% CI]', 'Mean absolute error', 'Within 5 / 10 degrees', '95% limits of agreement', 'ICC(2,1)'];
const table = lines => [`| ${HEAD.join(' | ')} |`, `|${HEAD.map(() => '---').join('|')}|`, ...lines.map(([g, s]) => `| ${[g, ...cell(s)].join(' | ')} |`)].join('\n');
const groupBy = (rows, f) => [...new Set(rows.map(f))].sort().map(k => [k, rows.filter(r => f(r) === k)]);
const pairs = (rows, key) => rows.filter(r => r[key] != null).map(r => ({ id: r.id, app: r[key], ref: r.ref }));

export function buildReport(records, source = 'trials.csv') {
  const { rows, skipped } = prepare(records), TEST = { abduction: 'Shoulder raised to the side (front view)', flexion: 'Shoulder raised forward (side view)', elbow: 'Elbow bend (side view)' };
  const out = [`# Angle agreement report`, '', `Source: ${source}. ${rows.length} usable readings from ${new Set(rows.map(r => r.id)).size} participants; ${skipped.length} rows skipped (missing code, reference or app angle).`, '',
    'Differences are **app minus reference**: a positive bias means the app reads higher. The limits of agreement contain about 95% of readings and account for several readings per person (Bland & Altman 1999). The confidence interval treats the participant, not the reading, as the unit. **Healthy volunteers, controlled conditions: this says nothing about patients.** The reference tool has its own error of a few degrees, which is included in these numbers.', ''];
  for (const [key, title] of [['app2', 'Angle from the picture (2D): what the app shows'], ['app3', 'Angle from MediaPipe 3D points (experimental)']]) {
    if (!rows.some(r => r[key] != null)) continue;
    out.push(`## ${title}`, '', '### All readings', '', table([['All', summarise(pairs(rows, key))]]), '', '### By test', '',
      table(groupBy(rows, r => r.test).map(([t, g]) => [TEST[t] || t, summarise(pairs(g, key))])), '', '### By test and angle range (reference angle)', '',
      table(groupBy(rows, r => r.test + ' / ' + r.band).map(([t, g]) => [t.replace(/^(\w+)/, m => TEST[m]?.replace(/ \(.*\)/, '') || m), summarise(pairs(g, key))])), '', '### By reference tool', '',
      table(groupBy(rows, r => r.tool || 'unknown').map(([t, g]) => [t, summarise(pairs(g, key))])), '');
  }
  out.push('## What can and cannot be said', '', '- Say: "in N healthy volunteers, under these camera conditions, the app\'s angle differed from the reference by X degrees on average, and 95% of readings were within Y degrees."', '- Do not say it is clinically valid, that it works on patients, or that it replaces a goniometer.', '- Check the number of people: limits of agreement from a handful of people are uncertain. A statistician should review the method before publication.', '');
  return out.join('\n');
}

/** Bland-Altman plot as SVG text: mean of the two readings on x, app minus reference on y. */
export function blandAltmanSvg(rows, key, title) {
  const p = rows.filter(r => r[key] != null).map(r => ({ x: (r[key] + r.ref) / 2, y: r[key] - r.ref })), W = 640, H = 420, L = 60, R = 20, T = 40, B = 50;
  if (!p.length) return null;
  const s = summarise(pairs(rows, key)), xs = p.map(q => q.x), lim = Math.max(10, Math.ceil(Math.max(...p.map(q => Math.abs(q.y)), Math.abs(s.loa?.[0] ?? 0), Math.abs(s.loa?.[1] ?? 0)) / 5) * 5);
  const x0 = Math.floor(Math.min(...xs) / 10) * 10 - 10, x1 = Math.ceil(Math.max(...xs) / 10) * 10 + 10;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => T + (lim - v) / (2 * lim) * (H - T - B);
  const line = (v, dash, label) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#444" stroke-dasharray="${dash}"/><text x="${W - R}" y="${Y(v) - 4}" font-size="11" text-anchor="end" fill="#444">${label}</text>`;
  const ticks = [];
  for (let v = Math.ceil(x0 / 20) * 20; v <= x1; v += 20) ticks.push(`<line x1="${X(v)}" x2="${X(v)}" y1="${H - B}" y2="${H - B + 5}" stroke="#444"/><text x="${X(v)}" y="${H - B + 18}" font-size="11" text-anchor="middle">${v}</text>`);
  for (let v = -lim; v <= lim; v += lim / 2) ticks.push(`<line x1="${L - 5}" x2="${L}" y1="${Y(v)}" y2="${Y(v)}" stroke="#444"/><text x="${L - 8}" y="${Y(v) + 4}" font-size="11" text-anchor="end">${v}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>
<text x="${W / 2}" y="22" font-size="14" text-anchor="middle" font-weight="bold">${title}</text>
<line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" stroke="#444"/><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#444"/>${ticks.join('')}
${line(0, '2 4', '0')}${s.bias != null ? line(s.bias, '', 'bias ' + s.bias) : ''}${s.loa ? line(s.loa[0], '6 4', 'lower ' + s.loa[0]) + line(s.loa[1], '6 4', 'upper ' + s.loa[1]) : ''}
${p.map(q => `<circle cx="${X(q.x).toFixed(1)}" cy="${Y(Math.max(-lim, Math.min(lim, q.y))).toFixed(1)}" r="3.5" fill="#2667c9" fill-opacity="0.55"/>`).join('')}
<text x="${W / 2}" y="${H - 8}" font-size="12" text-anchor="middle">Mean of app and reference (degrees)</text>
<text transform="translate(16 ${H / 2}) rotate(-90)" font-size="12" text-anchor="middle">App minus reference (degrees)</text></svg>`;
}

function main() {
  const [file, outDir = 'agreement-output'] = process.argv.slice(2);
  if (!file) { console.error('Usage: node tools/analyse_agreement.mjs trials.csv [outFolder]'); process.exit(1); }
  const records = parseCsv(fs.readFileSync(file, 'utf8'));
  if (!records.length) { console.error('No rows found in ' + file); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'agreement_report.md'), buildReport(records, path.basename(file)));
  const { rows } = prepare(records), titles = { abduction: 'Shoulder to the side', flexion: 'Shoulder forward', elbow: 'Elbow bend' };
  for (const t of new Set(rows.map(r => r.test))) {
    const svg = blandAltmanSvg(rows.filter(r => r.test === t), 'app2', `${titles[t] || t}: app (2D) versus reference`);
    if (svg) fs.writeFileSync(path.join(outDir, `bland_altman_${t}.svg`), svg);
  }
  console.log(`Wrote ${outDir}/agreement_report.md and the plots.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();

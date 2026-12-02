/* global Chart */
import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { FIELDS } from '../games/registry.js';
import { sessionKey, sessionLabel, headline, counted, sessionsToCsv } from '../core/progress.js';

const state = { patient: Storage.getActivePatient()?.id || '', game: '', days: 0 };
let charts = [];
const css = name => getComputedStyle(document.body).getPropertyValue(name).trim();
const ordered = list => [...list].sort((a, b) => new Date(a.date) - new Date(b.date));

function select(label, value, options, onchange) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label),
    h('select', { class: 'input', onchange: e => onchange(e.target.value) }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
}

function lineChart(canvas, sessions, key, unit, max) {
  const points = sessions.filter(s => s[key] != null);
  const color = css('--chart'), ink = css('--muted'), line = css('--line');
  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map(s => new Date(s.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })),
      datasets: [{ data: points.map(s => s[key]), borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 5, pointHoverRadius: 7, pointHitRadius: 16,
        pointBorderColor: css('--surface'), pointBorderWidth: 2, borderJoinStyle: 'round', borderCapStyle: 'round' }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: {
        title: i => UI.formatDate(points[i[0].dataIndex].date),
        label: i => `${points[i.dataIndex][key]}${unit} (${points[i.dataIndex].difficulty || 'no level'})`,
      } } },
      scales: {
        x: { grid: { display: false }, border: { color: line }, ticks: { color: ink, maxRotation: 0, autoSkip: true } },
        y: { beginAtZero: true, max, grid: { color: line }, border: { display: false }, ticks: { color: ink, maxTicksLimit: 5 } },
      },
    },
  });
}

function chartCard(title, sessions, key, unit, max) {
  const usable = sessions.filter(s => s[key] != null);
  const canvas = h('canvas', { role: 'img', 'aria-label': `${title} by session. The table below has the values.` });
  const card = h('section', { class: 'panel-flat' }, h('h2', {}, title),
    usable.length > 1 ? h('div', { class: 'chart' }, canvas)
      : h('p', { class: 'muted' }, usable.length ? 'One session so far. The trend appears after the second.' : 'No data for this measure.'));
  return { card, draw: () => { if (usable.length > 1) charts.push(lineChart(canvas, usable, key, unit, max)); } };
}

function render() {
  charts.forEach(c => c.destroy());
  charts = [];
  const patients = Storage.getPatients();
  if (!patients.some(p => p.id === state.patient)) state.patient = '';
  const all = ordered(state.patient ? Storage.getSessionsForPatient(state.patient) : []);
  const kinds = new Map(all.map(s => [sessionKey(s), sessionLabel(s)]));
  if (!kinds.has(state.game)) state.game = kinds.size ? sessionKey(all[all.length - 1]) : '';
  const cutoff = state.days ? Date.now() - state.days * 864e5 : 0;
  const rows = all.filter(s => sessionKey(s) === state.game && new Date(s.date).getTime() >= cutoff);
  const done = rows.filter(counted);
  const pick = (k, v) => { state[k] = v; render(); };
  const everyone = Storage.getSessions();

  const body = [];
  if (!state.patient) body.push(h('div', { class: 'empty' }, h('p', {}, patients.length ? 'Choose a patient to see their progress.' : 'Add a patient first.')));
  else if (!rows.length) body.push(h('div', { class: 'empty' }, h('p', {}, all.length ? 'No sessions in this period.' : 'This patient has no sessions yet.')));
  else {
    const b = headline(rows[rows.length - 1]);
    const vals = done.map(s => s[b.key]).filter(v => v != null);
    const best = vals.length ? (b.better === 'high' ? Math.max(...vals) : Math.min(...vals)) + b.unit : 'No data';
    const tile = (label, value) => h('div', { class: 'tile' }, h('span', {}, label), h('strong', {}, value));
    body.push(h('div', { class: 'tiles' }, tile('Sessions', rows.length), tile('Finished', done.length),
      tile(b.label + ', latest', vals.length ? vals[vals.length - 1] + b.unit : 'No data'), tile(b.label + ', best', best)));
    const cards = [chartCard(b.label, done, b.key, b.unit, b.unit === '%' ? 100 : undefined)];
    if (b.key !== 'accuracy') cards.push(chartCard('Accuracy', done, 'accuracy', '%', 100));
    else if (done.some(s => s.reactionTime != null)) cards.push(chartCard('Time to target', done.map(s => ({ ...s, rt: s.reactionTime == null ? null : +(s.reactionTime / 1000).toFixed(2) })), 'rt', ' s'));
    body.push(h('div', { class: 'charts' }, cards.map(c => c.card)));
    const cols = Object.entries(FIELDS).filter(([k]) => rows.some(s => s[k] != null));
    body.push(h('section', { class: 'panel-flat' }, h('h2', {}, 'Sessions'),
      rows.some(s => !(s.schemaVersion >= 2)) && h('p', { class: 'caution' }, 'Recorded by an earlier version. These measurements are not comparable with new sessions.'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Date', 'Level', 'Finished', 'Accuracy', 'Correct', 'Missed', ...cols.map(([, [t]]) => t), 'Notes'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, [...rows].reverse().map(s => h('tr', {}, h('td', {}, UI.formatDate(s.date)), h('td', {}, s.difficulty || '-'),
          h('td', {}, counted(s) ? 'Yes' : `No (${s.endReason})`), h('td', {}, s.accuracy == null ? '-' : s.accuracy + '%'), h('td', {}, s.correct ?? '-'), h('td', {}, s.wrong ?? '-'),
          cols.map(([k, [, fmt]]) => h('td', {}, s[k] == null ? '-' : fmt(s[k]))), h('td', {}, s.notes || ''))))))));
    cards.forEach(c => requestAnimationFrame(c.draw));
  }

  fill($('main'),
    h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Progress'), h('p', { class: 'muted' }, 'One patient and one game at a time, so results are comparable.')),
      h('div', { class: 'row no-print' },
        h('button', { class: 'btn', onclick: () => print() }, icon('print'), 'Print'),
        h('button', { class: 'btn', disabled: !everyone.length, onclick: () => UI.download('cognicare-sessions.csv', '﻿' + sessionsToCsv(ordered(everyone), patients), 'text/csv') }, icon('download'), 'Export all (codes only)'))),
    h('div', { class: 'filters no-print' },
      select('Patient', state.patient, [['', 'Choose'], ...patients.map(p => [p.id, Storage.getSettings().researchMode ? p.code : `${p.code} ${p.name}`])], v => pick('patient', v)),
      select('Game', state.game, kinds.size ? [...kinds] : [['', 'No sessions']], v => pick('game', v)),
      select('Period', String(state.days), [['0', 'All time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']], v => pick('days', Number(v)))),
    body);
}

mountShell('reports.html');
render();

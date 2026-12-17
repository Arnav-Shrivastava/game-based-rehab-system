/* global Chart */
/** Therapist view: movement measures per session, trends, repetitions, reach map and the recorded movement. */
import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { sessionKey, sessionLabel, counted, repsToCsv, headline } from '../core/progress.js';
import { FIELDS, gameByType } from '../games/registry.js';
import { Traces } from '../traces.js';
import { decodeFrames, traceToJson } from '../core/recorder.js';
import { viewSeries, windowsFromMarkers, HZ } from '../core/kinematics.js';

const state = { patient: Storage.getActivePatient()?.id || '', game: '', session: '', side: '' };
let charts = [];
const css = name => getComputedStyle(document.body).getPropertyValue(name).trim();
const byDate = list => [...list].sort((a, b) => new Date(a.date) - new Date(b.date));
const has = s => s.schemaVersion >= 2 && (s.reps?.length || s.quality || gameByType(s.gameType)?.camera === 'pose');
/** Descriptive fields that are not measurements, left out of the tiles. */
const PLAIN = new Set(['side', 'posture', 'inputMode', 'handUsed', 'trackingPct', 'pain', 'fatigue']);
const show = (v, unit = '') => v == null ? 'No data' : v + unit;

function select(label, value, options, onchange) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label),
    h('select', { class: 'input', onchange: e => onchange(e.target.value) }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
}
const tile = (label, value, help) => h('div', { class: 'tile', title: help || '' }, h('span', {}, label), h('strong', {}, value));

function trend(title, sessions, key, unit) {
  const pts = sessions.filter(s => s[key] != null);
  if (pts.length < 2) return null;
  const canvas = h('canvas', { role: 'img', 'aria-label': `${title} by session` });
  const color = css('--chart'), ink = css('--muted'), line = css('--line');
  requestAnimationFrame(() => charts.push(new Chart(canvas, {
    type: 'line',
    data: { labels: pts.map(s => new Date(s.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })),
      datasets: [{ data: pts.map(s => s[key]), borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 5, pointHitRadius: 16 }] },
    options: { responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { label: i => `${pts[i.dataIndex][key]}${unit}` } } },
      scales: { x: { grid: { display: false }, ticks: { color: ink, maxRotation: 0 } }, y: { grid: { color: line }, ticks: { color: ink, maxTicksLimit: 5 } } } },
  })));
  return h('section', { class: 'panel-flat' }, h('h2', {}, title), h('div', { class: 'chart' }, canvas));
}

/** Where each reach ended, relative to its shoulder: left hand on the left, right hand on the right. */
function reachMap(reps) {
  const pts = reps.filter(r => r.dir != null && r.dist != null && (r.side === 'left' || r.side === 'right'));
  if (!pts.length) return null;
  const canvas = h('canvas', { width: 640, height: 320, role: 'img', 'aria-label': 'Where each reach ended, relative to the shoulder', style: { width: '100%', maxWidth: '640px' } });
  requestAnimationFrame(() => {
    const g = canvas.getContext('2d'), W = 640, H = 320, R = 130, ink = css('--muted') || '#667', line = css('--line') || '#ccc';
    g.clearRect(0, 0, W, H);
    g.font = '13px sans-serif'; g.textAlign = 'center';
    for (const [side, cx] of [['left', 170], ['right', 470]]) {
      const cy = 175, out = side === 'right' ? 1 : -1;
      g.strokeStyle = line; g.fillStyle = ink; g.lineWidth = 1;
      for (const d of [1, 2]) { g.beginPath(); g.arc(cx, cy, R * d / 2, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(cx - R - 10, cy); g.lineTo(cx + R + 10, cy); g.moveTo(cx, cy - R - 10); g.lineTo(cx, cy + R + 10); g.stroke();
      g.fillText(side === 'left' ? 'Left hand' : 'Right hand', cx, 22);
      g.fillText('inner ring = 1 shoulder width', cx, cy + R + 24);
      g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fillStyle = ink; g.fill();
      g.fillStyle = side === 'left' ? '#2667c9' : '#1e9e5a';
      for (const r of pts.filter(p => p.side === side)) {
        const a = r.dir * Math.PI / 180;
        g.beginPath(); g.arc(cx + out * Math.cos(a) * r.dist * R / 2, cy - Math.sin(a) * r.dist * R / 2, 6, 0, 7); g.globalAlpha = 0.75; g.fill(); g.globalAlpha = 1;
      }
    }
  });
  return h('section', { class: 'panel-flat' }, h('h2', {}, 'Reach map'),
    h('p', { class: 'muted' }, 'Each dot is where one reach ended, measured from that hand\'s own shoulder (the centre). Up is above the shoulder. Empty areas are directions the person did not reach.'), canvas);
}

function repTable(reps) {
  if (!reps.length) return null;
  const cols = [['#', (r, i) => i + 1], ['Side', r => r.side], ['Range', r => show(r.rom, '°')], ['Highest', r => show(r.peakAngle, '°')], ['Time', r => show(r.moveTime, ' s')],
    ['Peak speed', r => show(r.peakSpeed)], ['Smoothness', r => show(r.sparc)], ['Speed peaks', r => show(r.velPeaks)], ['Straightness', r => show(r.pathRatio)],
    ['Body movement', r => show(r.trunkLean, '°')], ['Tracked', r => show(r.visiblePct, '%')], ['Clean', r => r.ok ? 'Yes' : 'No: ' + (r.flags || []).join(', ')]];
  return h('section', { class: 'panel-flat' }, h('h2', {}, 'Repetitions'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, cols.map(([t]) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, reps.map((r, i) => h('tr', {}, cols.map(([, f]) => h('td', {}, String(f(r, i))))))))));
}

async function viewer(host, session) {
  let trace;
  try { trace = await Traces.get(session.id); } catch { trace = null; }
  if (!trace) return fill(host, h('p', { class: 'muted' }, session.hasTrace ? 'The movement recording could not be read on this device.' : 'No movement recording for this session (it may have been played with recording turned off, or on another device).'));
  const frames = decodeFrames(trace);
  const sides = [...new Set((session.reps || []).map(r => r.side))].filter(Boolean);
  if (!state.side || !['left', 'right'].includes(state.side)) state.side = session.side === 'left' || session.side === 'right' ? session.side : (session.hitsLeft > session.hitsRight ? 'left' : sides.includes('right') || !sides.length ? 'right' : sides[0]);
  const elbow = ['as-elbow', 'paddle'].includes(gameByType(session.gameType)?.id), v = viewSeries(frames, state.side, 'front', elbow ? 'elbow' : 'shoulder');
  const wins = [['rep-start', 'rep-end'], ['target', 'hit'], ['pair', 'done']].flatMap(([a, b]) => windowsFromMarkers(trace.markers, a, b));
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Joint angle and hand speed over time' });
  const color = css('--chart') || '#2667c9', ink = css('--muted'), line = css('--line');
  const bands = { id: 'bands', beforeDatasetsDraw(c) {
    const { ctx, chartArea: a, scales: { x } } = c;
    ctx.save(); ctx.fillStyle = 'rgba(120,120,120,.12)';
    for (const w of wins) {
      const i0 = Math.round((w.t0 / 1000 - v.t[0]) * HZ), i1 = Math.round((w.t1 / 1000 - v.t[0]) * HZ);
      if (i1 < 0 || i0 > v.t.length) continue;
      const x0 = x.getPixelForValue(Math.max(0, i0)), x1 = x.getPixelForValue(Math.min(v.t.length - 1, i1));
      ctx.fillRect(x0, a.top, Math.max(1, x1 - x0), a.bottom - a.top);
    }
    ctx.restore();
  } };
  fill(host, h('div', { class: 'chart', style: { height: '300px' } }, canvas));
  charts.push(new Chart(canvas, {
    type: 'line', plugins: [bands],
    data: { labels: v.t, datasets: [
      { label: elbow ? 'Elbow bend (degrees)' : 'Shoulder angle (degrees)', data: v.angle, borderColor: color, borderWidth: 2, pointRadius: 0, spanGaps: false, yAxisID: 'y' },
      { label: 'Hand speed (shoulder widths per s)', data: v.speed, borderColor: '#c8352b', borderWidth: 1.5, pointRadius: 0, spanGaps: false, yAxisID: 'y2' }] },
    options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: ink } }, tooltip: { callbacks: { title: i => i[0].label + ' s' } } },
      scales: { x: { grid: { display: false }, ticks: { color: ink, maxTicksLimit: 10, maxRotation: 0 }, title: { display: true, text: 'Seconds of play', color: ink } },
        y: { position: 'left', grid: { color: line }, ticks: { color: ink }, title: { display: true, text: 'Degrees', color: ink } },
        y2: { position: 'right', grid: { display: false }, ticks: { color: ink }, title: { display: true, text: 'Speed', color: ink } } } },
  }));
}

function render() {
  charts.forEach(c => c.destroy());
  charts = [];
  const patients = Storage.getPatients();
  if (!patients.some(p => p.id === state.patient)) state.patient = '';
  const mine = byDate(state.patient ? Storage.getSessionsForPatient(state.patient).filter(has) : []);
  const kinds = new Map(mine.map(s => [sessionKey(s), sessionLabel(s)]));
  if (!kinds.has(state.game)) { state.game = kinds.size ? sessionKey(mine[mine.length - 1]) : ''; state.session = ''; }
  const sessions = mine.filter(s => sessionKey(s) === state.game);
  if (!sessions.some(s => s.id === state.session)) state.session = sessions.length ? sessions[sessions.length - 1].id : '';
  const cur = sessions.find(s => s.id === state.session);
  const pick = (k, v) => { state[k] = v; if (k !== 'side') state.side = ''; render(); };
  const body = [];

  if (!state.patient) body.push(h('div', { class: 'empty' }, h('p', {}, patients.length ? 'Choose a patient to see their movement measures.' : 'Add a patient first.')));
  else if (!cur) body.push(h('div', { class: 'empty' }, h('p', {}, 'No movement data yet. Play Arm Raise, Reach & Pop or Two-Hand Catch with the camera, with "Record movement" turned on in Settings.')));
  else {
    const q = cur.quality, reps = Array.isArray(cur.reps) ? cur.reps : [];
    if (q && !q.ok) body.push(h('p', { class: 'caution' }, 'Tracking was not ideal in this session: ' + q.issues.join('; ') + '. Treat its numbers with care.'));
    const g = gameByType(cur.gameType), b = headline(cur), done = sessions.filter(counted);
    const qualityTile = q && tile('Tracking quality', q.ok ? 'Good' : `${q.issues.length} issue${q.issues.length > 1 ? 's' : ''}`, `${q.fps ?? '?'} frames per second, body visible ${q.visiblePct ?? '?'}% of the time`);
    if (reps.length) {
      // arm games that mark repetitions: per-repetition movement quality
      body.push(h('div', { class: 'tiles' },
        tile('Clean repetitions', cur.repsTotal ? `${cur.repsGood} of ${cur.repsTotal}` : 'No data', 'Repetitions where the body was tracked well'),
        tile('Average range of motion', show(cur.romMean, '°'), 'Largest minus smallest shoulder angle in each repetition, averaged'),
        tile('Peak hand speed', show(cur.peakSpeedMean), 'In shoulder widths per second'),
        tile('Smoothness', show(cur.sparcMean), 'SPARC. Always negative: nearer 0 is smoother'),
        tile('Speed peaks per movement', show(cur.velPeaksMean), '1 means one smooth push. More means stop-start movement'),
        tile('Body movement during reach', show(cur.trunkDispMax, '°'), 'Largest lean of the body while reaching. A sign of compensating'),
        cur.romSymmetry != null && tile('Left/right range balance', cur.romSymmetry + '%', '100% means both sides moved equally'),
        cur.fatigueRomPct != null && tile('Range, first to last third', (cur.fatigueRomPct > 0 ? '+' : '') + cur.fatigueRomPct + '%', 'A fall suggests tiredness'),
        cur.fatigueSpeedPct != null && tile('Speed, first to last third', (cur.fatigueSpeedPct > 0 ? '+' : '') + cur.fatigueSpeedPct + '%'),
        qualityTile));
      const charts2 = [trend('Average range of motion', done, 'romMean', '°'), trend('Peak hand speed', done, 'peakSpeedMean', ' shoulder widths per s'),
        trend('Smoothness (nearer 0 is smoother)', done, 'sparcMean', ''), trend('Body movement during reach', done, 'trunkDispMax', '°')].filter(Boolean);
      if (charts2.length) body.push(h('div', { class: 'charts' }, charts2));
    } else {
      // tests, balance and the other games: the measures this session actually has
      const own = Object.entries(FIELDS).filter(([k]) => cur[k] != null && !PLAIN.has(k)).map(([k, [label, fmt]]) => tile(label, fmt(cur[k])));
      body.push(h('div', { class: 'tiles' }, cur.accuracy != null && tile('Accuracy', cur.accuracy + '%'), own, qualityTile));
      const charts2 = [b.key !== 'accuracy' && trend(b.label, done, b.key, b.unit), trend('Accuracy', done, 'accuracy', '%')].filter(Boolean);
      if (charts2.length) body.push(h('div', { class: 'charts' }, charts2));
    }
    const showGraph = !!g && ['arm', 'assess'].includes(g.group) && g.id !== 'as-sts';
    const host = h('div', {}, h('p', { class: 'muted' }, 'Loading the recording...'));
    if (showGraph) {
      body.push(h('section', { class: 'panel-flat' }, h('h2', {}, 'Recorded movement'),
        h('p', { class: 'muted' }, 'Joint angle (blue: shoulder, or elbow bend for elbow tests) and hand speed (red) through the session. Grey bands are the repetitions. Gaps mean the camera lost the body.'),
        reps.some(r => r.side) && h('div', { class: 'no-print' }, select('Arm shown', state.side || 'right', [['left', 'Left'], ['right', 'Right']], v => pick('side', v))), host));
      viewer(host, cur);
    }
    body.push(reachMap(reps), repTable(reps));
    if (cur.notes) body.push(h('section', { class: 'panel-flat' }, h('h2', {}, 'Therapist notes'), h('p', {}, cur.notes)));
    body.push(h('p', { class: 'muted' }, 'Research preview. These measures come from a single webcam, in 2D, and have not yet been checked against a goniometer or motion-capture system. Use them to follow change over time, not as a diagnosis.'));
  }

  fill($('main'),
    h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Therapist view'),
      h('p', { class: 'muted' }, 'How the movement was done, not only whether the target was hit. One patient and one game at a time.')),
      h('div', { class: 'row no-print' },
        h('button', { class: 'btn', onclick: () => print() }, icon('print'), 'Print'),
        h('button', { class: 'btn', disabled: !sessions.length, onclick: () => UI.download('cognicare-repetitions.csv', '﻿' + repsToCsv(sessions, patients), 'text/csv') }, icon('download'), 'Repetitions (CSV)'),
        h('button', { class: 'btn', disabled: !cur?.hasTrace, onclick: async () => {
          try { const t = await Traces.get(cur.id); if (!t) throw new Error('not found'); UI.download(`cognicare-movement-${state.session}.json`, JSON.stringify(traceToJson({ ...t, patientId: Storage.getPatientById(cur.patientId)?.code || 'unknown' })), 'application/json'); }
          catch (e) { UI.showToast('The recording could not be read: ' + e.message, 'error'); }
        } }, icon('download'), 'This movement (file)'))),
    h('div', { class: 'filters no-print' },
      select('Patient', state.patient, [['', 'Choose'], ...patients.map(p => [p.id, Storage.getSettings().researchMode ? p.code : `${p.code} ${p.name}`])], v => pick('patient', v)),
      select('Game', state.game, kinds.size ? [...kinds] : [['', 'No movement data']], v => pick('game', v)),
      select('Session', state.session, sessions.length ? [...sessions].reverse().map(s => [s.id, `${UI.formatDate(s.date)} (${s.difficulty || 'no level'}${counted(s) ? '' : ', stopped early'})`]) : [['', 'None']], v => pick('session', v))),
    body);
}

mountShell('clinic.html');
render();

/**
 * Angle validation (research). A volunteer holds an arm at a target angle; the app measures it from the camera while an
 * observer reads a reference tool (goniometer, phone inclinometer or jig). The app's number stays hidden until the reference
 * reading is typed in, so neither person can be nudged by it. Only angles and a participant code are stored: no video, no name.
 */
import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { mountShell } from '../shell.js';
import { Tracker } from '../games/tracker.js';
import { TESTS, TOOLS, HOLD_MS, makePlan, measureAngle, holdStats, scalePct, tiltDeg, trialsToCsv } from '../core/validation.js';
import { summarise } from '../core/agreement.js';

let data = Storage.getValidation();
const today = () => new Date().toISOString().slice(0, 10);
function save() {
  try { Storage.saveValidation(data); return true; }
  catch (e) { UI.showToast('Could not save the reading: ' + e.message, 'error'); return false; }
}
const planOf = code => { const p = data.participants[code]; return makePlan({ code, tests: p.tests, repeats: p.repeats }); };
const doneKeys = code => new Set(data.trials.filter(t => t.code === code).map(t => t.key));
const nextTrial = code => { const d = doneKeys(code); return planOf(code).find(p => !d.has(p.key)) || null; };
const nextCode = () => 'V' + String(Math.max(0, ...Object.keys(data.participants).map(c => parseInt(c.slice(1), 10) || 0)) + 1).padStart(2, '0');

/* ---------------------------------------------------------------- setup screen */

function setup() {
  mountShell('settings.html');
  if (!Storage.getSettings().researchMode) {
    return fill($('main'), h('div', { class: 'empty' }, h('h1', {}, 'Research mode is off'),
      h('p', { class: 'muted' }, 'This page is for the angle accuracy study. Turn on Research mode in Settings to use it.'),
      h('a', { class: 'btn btn-primary btn-big', href: 'settings.html' }, 'Open Settings')));
  }
  data = Storage.getValidation();
  const codes = Object.keys(data.participants);
  const s = summarise(data.trials.map(t => ({ id: t.code, app: t.a2, ref: t.reference })));
  const code = h('input', { class: 'input', value: nextCode(), maxLength: 12, 'aria-label': 'Participant code', autocomplete: 'off' });
  const tool = h('select', { class: 'input', 'aria-label': 'Reference tool' }, Object.entries(TOOLS).map(([v, t]) => h('option', { value: v }, t)));
  const checks = Object.entries(TESTS).map(([k, t]) => h('label', { class: 'switch-row' }, h('span', {}, h('strong', {}, t.label), h('small', {}, `${t.view === 'front' ? 'Facing the camera' : 'Side-on to the camera'}. ${t.reference}`)),
    h('input', { type: 'checkbox', class: 'switch', checked: true, value: k })));
  const reps = h('select', { class: 'input', 'aria-label': 'Holds per angle' }, [[2, 'Two holds at each angle (about 25 minutes for all three tests)'], [1, 'One hold at each angle (about 12 minutes)']].map(([v, t]) => h('option', { value: v }, t)));

  const create = () => {
    const c = code.value.trim();
    if (!/^[A-Za-z0-9_-]{1,12}$/.test(c)) return UI.showToast('Use a short code of letters and numbers, such as V01. Do not use a name.', 'error');
    if (data.participants[c]) return UI.showToast(`${c} already exists. Use Continue next to it, or choose another code.`, 'error');
    const tests = checks.map(l => l.querySelector('input')).filter(i => i.checked).map(i => i.value);
    if (!tests.length) return UI.showToast('Choose at least one test.', 'error');
    data.participants[c] = { tool: tool.value, tests, repeats: Number(reps.value), created: today() };
    if (save()) run(c);
  };

  fill($('main'),
    h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Angle validation'),
      h('p', { class: 'muted' }, 'Research page: compares the camera angle with a reference tool. Stores angles and a participant code only.'))),
    h('p', { class: 'caution' }, 'Research preview. Do the study only after Dr. Muthu has said whether approval is needed, and with each volunteer\'s consent. Use a code, never a name.'),
    h('section', { class: 'panel-flat' }, h('h2', {}, 'How a session works'),
      h('ol', { class: 'val-steps' },
        h('li', {}, 'Put the laptop at chest height, 1.5 to 2 metres away, lit from the front. The volunteer faces it, or stands side-on for the forward and elbow tests.'),
        h('li', {}, 'The screen shows a target angle. The observer sets the volunteer\'s arm to it using the reference tool, then presses Start hold.'),
        h('li', {}, 'After a 3-second countdown the volunteer holds still for 5 seconds. The observer reads the tool during the hold.'),
        h('li', {}, 'The observer types the reading in. The app\'s own angle is never shown during the session, so it cannot influence the reading.'))),
    s.n ? h('p', { class: 'muted' }, `So far: ${s.n} readings from ${s.participants} participant${s.participants === 1 ? '' : 's'}. Average miss ${s.mae} degrees, bias ${s.bias > 0 ? '+' : ''}${s.bias} degrees (app minus reference).`) : null,
    codes.length ? h('section', { class: 'panel-flat' }, h('h2', {}, 'Participants'), h('div', { class: 'val-list' }, codes.map(c => {
      const p = data.participants[c], total = planOf(c).length, n = doneKeys(c).size;
      return h('div', { class: 'val-row' }, h('span', {}, h('strong', {}, c), ` ${TOOLS[p.tool] || p.tool}, ${n} of ${total} readings`),
        h('span', { class: 'row' },
          n < total && h('button', { class: 'btn btn-primary', onclick: () => run(c) }, n ? 'Continue' : 'Start'),
          h('button', { class: 'btn btn-quiet', onclick: async () => {
            if (!await UI.confirmBox(`Delete ${c}?`, `All ${n} readings for ${c} are deleted from this device.`, 'Delete')) return;
            delete data.participants[c]; data.trials = data.trials.filter(t => t.code !== c); save(); setup();
          } }, 'Delete')));
    }))) : null,
    h('section', { class: 'panel-flat' }, h('h2', {}, 'New participant'),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Participant code'), code),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Reference tool'), tool),
      h('div', { class: 'val-checks' }, checks),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Length'), reps),
      h('button', { class: 'btn btn-primary btn-big', onclick: create }, 'Start with the camera')),
    h('section', { class: 'panel-flat' }, h('h2', {}, 'Data'),
      h('p', { class: 'muted' }, 'Kept only in this browser, apart from patient data, and left out of the normal backup. Export the file after each volunteer. Analyse it with tools/analyse_agreement.mjs.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', disabled: !data.trials.length, onclick: () => UI.download(`cognicare-validation-${today()}.csv`, '﻿' + trialsToCsv(data.trials), 'text/csv') }, 'Export readings (CSV)'),
        h('button', { class: 'btn btn-danger', disabled: !codes.length, onclick: async () => {
          if (!await UI.confirmBox('Delete all validation data?', 'Every participant and reading on this device is deleted. Export first if you need it.', 'Delete all')) return;
          data = { participants: {}, trials: [] }; save(); setup();
        } }, 'Delete all validation data'))));
}

/* ---------------------------------------------------------------- a session with the camera */

const BONES = [['lsh', 'rsh'], ['lsh', 'lhip'], ['rsh', 'rhip'], ['lhip', 'rhip'], ['lsh', 'lel'], ['lel', 'lwr'], ['rsh', 'rel'], ['rel', 'rwr']];

async function run(code) {
  mountShell('settings.html');
  const part = data.participants[code];
  const video = h('video', { playsinline: true, muted: true }), canvas = h('canvas'), badge = h('span', { class: 'val-badge' }, 'Starting camera...');
  const card = h('section', { class: 'panel-flat val-card' }, h('p', {}, 'Starting the camera. Allow it when the browser asks.'));
  const tracker = new Tracker(video);
  let trial = null, phase = 'loading', samples = [], holdStart = 0, raf = 0, attempts = 1, pending = null, seenNow = null, countFrom = 0;

  const onHide = () => { cancelAnimationFrame(raf); tracker.stop(); };
  const leave = () => { onHide(); tracker.onSample = null; removeEventListener('pagehide', onHide); setup(); };
  addEventListener('pagehide', onHide);

  const total = planOf(code).length;
  const header = () => h('div', {}, h('p', { class: 'muted' }, `${code}: reading ${doneKeys(code).size + 1} of ${total}`),
    h('div', { class: 'val-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': doneKeys(code).size }, h('i', { style: { width: (100 * doneKeys(code).size / total) + '%' } })));
  const stopBtn = h('button', { class: 'btn btn-quiet', onclick: leave }, 'Stop and save progress');

  function show() {
    if (phase === 'loading') return fill(card, h('p', {}, 'Starting the camera. Allow it when the browser asks.'));
    if (!trial) return fill(card, h('h2', {}, `All readings done for ${code}`), h('p', {}, 'Thank you. Export the readings from the previous screen after each volunteer.'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-big', onclick: leave }, 'Finish')));
    const t = TESTS[trial.test];
    const info = [h('h2', {}, t.label), h('p', {}, `${trial.side === 'left' ? 'Left' : 'Right'} arm. ${t.body}`), h('p', { class: 'muted' }, t.reference)];
    if (phase === 'ready') return fill(card, header(), ...info, h('div', { class: 'val-target' }, `${trial.target}°`), h('p', {}, 'Observer: set the arm to this angle with your reference tool, then press the button. The volunteer then holds still.'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-big', onclick: begin }, 'Start hold'), stopBtn));
    if (phase === 'count') return fill(card, header(), h('h2', {}, 'Get ready'), h('div', { class: 'val-count', role: 'status', id: 'val-count' }, '3'));
    if (phase === 'hold') return fill(card, header(), h('h2', {}, 'Hold still'), h('p', {}, 'Observer: read the reference tool now.'),
      h('div', { class: 'val-count', role: 'status', id: 'val-count' }, '5'), h('div', { class: 'val-bar' }, h('i', { id: 'val-fill' })));
    if (phase === 'retry') return fill(card, header(), h('h2', {}, 'That hold was not used'), h('p', { class: 'caution' }, pending.reasons.join('; ') + '.'),
      h('p', {}, 'Nothing was saved. Check the camera view, then try the same angle again.'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-big', onclick: () => { phase = 'ready'; show(); } }, 'Try again'), stopBtn));
    const input = h('input', { class: 'input', type: 'number', min: 0, max: 180, step: 0.5, inputmode: 'decimal', 'aria-label': 'Reference reading in degrees', onkeydown: e => { if (e.key === 'Enter') accept(input); } });
    fill(card, header(), h('h2', {}, 'Type the reference reading'), h('p', {}, `${t.label}, ${trial.side} arm, target ${trial.target}°. Enter what the ${TOOLS[part.tool].toLowerCase()} showed, in degrees.`),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Reading (degrees)'), input),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-primary btn-big', onclick: () => accept(input) }, 'Save reading'),
        h('button', { class: 'btn', onclick: () => { attempts++; phase = 'ready'; show(); } }, 'Discard and redo this angle')));
    setTimeout(() => input.focus(), 0);
  }

  function next() {
    trial = nextTrial(code); attempts = 1; phase = 'ready'; pending = null; show();
  }

  function begin() {
    samples = []; phase = 'count'; countFrom = performance.now(); show();
    const tick = () => {
      const now = performance.now();
      if (phase === 'count') {
        const left = 3 - (now - countFrom) / 1000;
        if (left <= 0) { phase = 'hold'; holdStart = now; show(); } else { const el = $('val-count'); if (el) el.textContent = String(Math.ceil(left)); }
      } else if (phase === 'hold') {
        const el = (now - holdStart) / HOLD_MS, c = $('val-count'), f = $('val-fill');
        if (c) c.textContent = String(Math.max(0, Math.ceil((HOLD_MS - (now - holdStart)) / 1000)));
        if (f) f.style.width = Math.min(100, el * 100) + '%';
        if (el >= 1) return finishHold();
      } else return;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function finishHold() {
    const stats = holdStats(samples, holdStart);
    pending = stats;
    phase = stats.ok ? 'enter' : 'retry';
    if (!stats.ok) attempts++;
    show();
  }

  function accept(input) {
    const v = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(v) || v < 0 || v > 180) return UI.showToast('Type a reading between 0 and 180 degrees.', 'error');
    const p = pending;
    data.trials.push({ id: Storage.generateId(), key: trial.key, code, date: new Date().toISOString(), test: trial.test, side: trial.side, target: trial.target, repeat: trial.repeat,
      tool: part.tool, reference: v, a2: p.a2, a3: p.a3, sd2: p.sd2, sd3: p.sd3, frames: p.frames, fps: p.fps, visiblePct: p.visiblePct, brightness: p.brightness,
      scalePct: p.scalePct, tilt: p.tilt, attempts });
    if (!save()) { data.trials.pop(); return; }
    next();
  }

  function onSample(s) {
    const view = trial ? TESTS[trial.test].view : 'front';
    const m = trial ? measureAngle(trial.test, s.pose, s.world, trial.side) : { a2: null, a3: null };
    if (phase === 'hold' || phase === 'count') {
      if (phase === 'hold') samples.push({ t: s.t, a2: m.a2, a3: m.a3, brightness: tracker.brightness, scalePct: s.pose ? scalePct(view, s.pose, s.w, s.h) : null, tilt: s.pose ? tiltDeg(s.pose) : null });
    }
    const ok = m.a2 != null;
    if (ok !== seenNow) { seenNow = ok; badge.className = 'val-badge ' + (ok ? 'good' : 'bad'); badge.textContent = ok ? 'Arm seen' : 'Arm not seen'; }
    draw(s);
  }

  function draw(s) {
    if (canvas.width !== s.w) { canvas.width = s.w; canvas.height = s.h; }
    const g = canvas.getContext('2d'); g.clearRect(0, 0, s.w, s.h);
    if (!s.pose) return;
    const c = trial ? (trial.side === 'left' ? 'l' : 'r') : null, use = []; // the tested arm is drawn in yellow
    g.lineCap = 'round';
    for (const [a, b] of BONES) {
      const A = s.pose[a], B = s.pose[b];
      if (!A || !B || A.v < 0.5 || B.v < 0.5) continue;
      const mine = !!c && a.startsWith(c) && b.startsWith(c);
      g.strokeStyle = mine ? '#ffd166' : 'rgba(255,255,255,.75)'; g.lineWidth = mine ? 7 : 4;
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); use.push(A, B);
    }
    g.fillStyle = '#fff';
    for (const p of use) { g.beginPath(); g.arc(p.x, p.y, 5, 0, 7); g.fill(); }
  }

  fill($('main'),
    h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Angle validation'), h('p', { class: 'muted' }, 'The app\'s angle is hidden until you have typed the reference reading.'))),
    h('div', { class: 'val-grid' }, h('div', { class: 'val-cam' }, h('div', { class: 'mirror' }, video, canvas), badge), card));

  tracker.onSample = onSample;
  try {
    await tracker.start('pose');
  } catch (e) {
    return fill(card, h('h2', {}, 'The camera did not start'), h('p', { class: 'caution' }, e.message), h('button', { class: 'btn', onclick: leave }, 'Back'));
  }
  next();
}

setup();

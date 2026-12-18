/**
 * End-to-end check in headless Chrome, with a simulated person (see fake-tracker.js).
 * Usage: node tests/browser/run-e2e.mjs [models|raise|reach|clinical|assess|elbow|shelf|paddle|sts|rise|reachfwd|tapping|pinch|dual|plan|cursor|validate|tour] [more...]
 * Needs Chrome and Node 22. Starts its own tiny web server. Exits with 1 if anything fails.
 * Optional: CHROME=path to chrome.exe, E2E_TMP=folder for Chrome's temporary profile.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' };
const scenarios = process.argv.slice(2).length ? process.argv.slice(2) : ['raise'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (ok, text) => { console.log((ok ? '  ok   ' : '  FAIL ') + text); if (!ok) failed++; };

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.E2E_BASE || `http://127.0.0.1:${server.address().port}`; // E2E_BASE: test a published copy instead

const tmp = fs.mkdtempSync(path.join(process.env.E2E_TMP || os.tmpdir(), 'cc-e2e-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}`, '--window-size=1280,720', '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });

async function tabs() {
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}
const tab = await tabs();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => { ws.onopen = r; });
let id = 0;
const pending = new Map(), problems = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') problems.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  else if (m.method === 'Network.loadingFailed' && !m.params.canceled) problems.push('network failed: ' + m.params.errorText);
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'evaluate failed');
  return r.result.result.value;
};
const go = async url => { await send('Page.navigate', { url }); await sleep(900); };
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');

// new games and tests: which game each scenario plays, which simulated movement it uses, and its options
const NEW = {
  assess: { game: 'as-abduction', fake: 'raise', opts: { side: 'right' } },
  elbow: { game: 'as-elbow', fake: 'elbow', opts: { side: 'right' } },
  shelf: { game: 'shelf', fake: 'raise', opts: { side: 'right', reps: 4, level: 'easy' } },
  paddle: { game: 'paddle', fake: 'paddle', opts: { side: 'right', speed: 'normal', minutes: 1 } },
  sts: { game: 'as-sts', fake: 'sts', opts: {} },
  rise: { game: 'rise', fake: 'sts', opts: { reps: 3 } },
  reachfwd: { game: 'as-reach', fake: 'reachfwd', opts: { side: 'right' } },
  tapping: { game: 'as-tapping', fake: 'raise', opts: { side: 'right' }, hand: true },
  pinch: { game: 'pinch', fake: 'raise', opts: { size: 'large', speed: 'slow', minutes: 1, level: 'easy' }, hand: true },
  dual: { game: 'reach', fake: 'reach', opts: { side: 'right', minutes: 1, size: 'large', speed: 'normal', level: 'easy', think: 'colour' } },
};
/** A hand in the page: opens and closes as asked in calibration, then taps, or finds the butterfly by its wing colour and pinches it. */
const HANDS = `(() => {
  const t0 = performance.now();
  window.__handScreen = { x: 300, y: 300 };
  window.__hands = setInterval(() => {
    const overlay = document.getElementById('overlay'), cue = overlay.hidden ? '' : overlay.innerText, beat = Math.floor((performance.now() - t0) / 250) % 2;
    if (/as wide as/.test(cue)) window.__gap = 1.2;
    else if (/as close as/.test(cue)) window.__gap = 0.1;
    else window.__gap = beat ? 0.1 : 1.2;
    const c = document.getElementById('view'), st = document.getElementById('stage').getBoundingClientRect();
    if (!overlay.hidden || !c.width) return;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, wings = [[224,106,122],[127,168,232],[246,201,69],[169,143,214]];
    let x = 0, y = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 7) {
      if (d[i + 3] === 255 && wings.some(w => Math.abs(d[i] - w[0]) < 4 && Math.abs(d[i + 1] - w[1]) < 4 && Math.abs(d[i + 2] - w[2]) < 4)) { x += (i / 4) % c.width; y += Math.floor(i / 4 / c.width); n++; }
    }
    if (n > 20 && (performance.now() - t0) % 2000 < 1900) window.__handScreen = { x: x / n * st.width / c.width, y: y / n * st.height / c.height };
  }, 80);
  return true;
})()`;
const SETUP = (scenario, extra = {}) => `(() => {
  localStorage.clear();
  const opts = { raise: { side: 'right', reps: 4, level: 'easy' }, reach: { side: 'right', minutes: 1, size: 'large', speed: 'normal', level: 'easy' } };
  localStorage.setItem('cognicare_patients', JSON.stringify([{ id: 'T1', name: 'Test Person', code: 'P01', createdAt: new Date().toISOString(), gameOptions: ${JSON.stringify({})} }]));
  const p = JSON.parse(localStorage.getItem('cognicare_patients')); p[0].gameOptions = { ['${scenario}']: { ...opts['${scenario}'], ...${JSON.stringify(extra)} } };
  localStorage.setItem('cognicare_patients', JSON.stringify(p));
  localStorage.setItem('cognicare_active_patient', JSON.stringify('T1'));
  localStorage.setItem('cognicare_settings', JSON.stringify({ askComfort: false, enableSound: false, enableVoice: false, recordMovement: true }));
  window.name = '';
})()`;


/** The angle validation page: a simulated volunteer holds set angles, the "observer" types the true value, the app reads 2 degrees high. */
async function planScenario() {
  const waitFor = async (expr, ms, what) => { for (let t = 0; t < ms; t += 250) { if (await run(expr)) return true; await sleep(250); } console.log('  (timed out waiting for ' + what + ')'); return false; };
  const click = text => run(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(text)} && !x.disabled); if (b) b.click(); return !!b; })()`);
  const set = (label, value) => run(`(() => { const e = document.querySelector('[aria-label=${JSON.stringify(label)}]'); if (!e) return false; e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await go(`${base}/index.html`);
  await run(`localStorage.clear(); localStorage.setItem('cognicare_settings', JSON.stringify({ enableSound: false, enableVoice: false })); localStorage.setItem('cognicare_patients', JSON.stringify([{ id: 'p1', code: 'P01', name: 'Test Person', affectedSide: 'right', createdAt: new Date().toISOString() }])); true`);
  await go(`${base}/clinic.html`);
  await run(`(() => { const sel = document.querySelector('select[aria-label="Patient"]') || document.querySelector('.filters select'); sel.value = 'p1'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  check(await waitFor(`document.body.innerText.includes('Plan for this patient')`, 6000, 'the plan panel'), 'the plan panel shows for a chosen patient');
  check(await waitFor(`document.body.innerText.includes('Nothing prescribed yet')`, 2000, 'empty plan'), 'a new plan is empty');
  check(await click('Start the plan') === false, 'Start the plan is disabled when the plan is empty');
  await set('Target', '90');
  await run(`(() => { const e = [...document.querySelectorAll('.filters')].at(-2); return true; })()`);
  check(await click('Add to plan'), 'an item is added to the plan');
  check(await waitFor(`document.body.innerText.includes('Target 90') && document.body.innerText.includes('Not played yet')`, 3000, 'item row'), 'the item shows its target and "Not played yet"');
  const saved = JSON.parse(await run(`localStorage.getItem('cognicare_patients')`))[0];
  check(saved.prescription?.length === 1 && saved.prescription[0].target === 90 && saved.prescription[0].side === 'right', `the plan is saved on the patient, arm defaulting to the affected side (${JSON.stringify(saved.prescription)})`);
  // a finished session at 95 degrees makes the target "reached"
  await run(`(() => { const s = JSON.parse(localStorage.getItem('cognicare_sessions') || '[]'); s.push({ id: 's1', patientId: 'p1', schemaVersion: 2, gameType: 'movement-arm-raise', difficulty: 'medium', completed: true, side: ${JSON.stringify(saved.prescription[0].side)}, peakAngle: 95, date: new Date().toISOString() }); localStorage.setItem('cognicare_sessions', JSON.stringify(s)); return true; })()`);
  await go(`${base}/clinic.html`);
  await run(`(() => { const sel = document.querySelector('.filters select'); sel.value = 'p1'; sel.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  check(await waitFor(`document.body.innerText.includes('target reached')`, 6000, 'target reached'), 'a session past the target shows "target reached"');
  // clinician score
  await set('Scale', 'Berg Balance Scale'); await set('Value', '41');
  check(await click('Add score'), 'a clinical score is added');
  check(await waitFor(`document.body.innerText.includes('Berg Balance Scale') && document.body.innerText.includes('41')`, 3000, 'score row'), 'the score is listed');
  if (process.env.E2E_SHOTS) { await send('Emulation.setDeviceMetricsOverride', { width: 1250, height: 2200, deviceScaleFactor: 1, mobile: false }); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(process.env.E2E_SHOTS, 'clinic-plan.png'), Buffer.from(r.result.data, 'base64')); }
  await set('Scale', 'Berg Balance Scale'); await set('Value', 'abc');
  await click('Add score');
  check(JSON.parse(await run(`localStorage.getItem('cognicare_patients')`))[0].clinicalScores.length === 1, 'a score with a non-number value is refused');
  // the plan and scores survive a backup round trip
  const back = await run(`(async () => { const m = await import('./js/storage.js'); const t = m.Storage.exportAll(); return JSON.stringify({ rx: JSON.parse(JSON.stringify(t)).patients?.[0]?.prescription?.length, cs: t.patients?.[0]?.clinicalScores?.length }); })()`);
  check(back === JSON.stringify({ rx: 1, cs: 1 }), `plan and scores are in the backup file (${back})`);
  // start the plan: opens the first game with the plan in place
  check(await click('Start the plan'), 'Start the plan is pressed');
  await sleep(1500);
  const url = await run('location.href');
  check(/play\.html\?game=raise/.test(url), `it opens the first prescribed game (${url.split('/').pop()})`);
  check(JSON.parse(await run(`sessionStorage.getItem('cognicare_plan') || sessionStorage.getItem(Object.keys(sessionStorage)[0])`) || '[]')[0] === 'raise', 'the plan is queued for the session');
  check(problems.length === 0, 'no errors in the browser console' + (problems.length ? ': ' + problems.slice(0, 3).join(' / ') : ''));
}
async function cursorScenario() {
  const waitFor = async (expr, ms, what) => { for (let t = 0; t < ms; t += 200) { if (await run(expr)) return true; await sleep(200); } console.log('  (timed out waiting for ' + what + ')'); return false; };
  await go(`${base}/index.html`);
  await run(SETUP('find', { input: 'camera', dwell: 0.8, count: 6, rounds: 1, size: 'large' }));
  await go(`${base}/tests/browser/play-fake.html?game=find`);
  for (let i = 0; i < 40 && !(await run(`!!document.getElementById('btn-start')`)); i++) await sleep(500);
  await run(`document.querySelector('input[type=checkbox]').checked = false; document.getElementById('btn-start').click(); true`);
  // a person who holds the hand over the balls of the named colour, one after another, and also rests briefly over a wrong one
  let wrongTried = false, session = null;
  for (let step = 0; step < 400 && !session; step++) {
    const r = JSON.parse(await run(`(() => {
      const btn = [...document.querySelectorAll('#camera-ok,.btn')].find(b => /Continue anyway/.test(b.textContent)); if (btn && !document.getElementById('overlay').hidden && /Camera check/.test(document.getElementById('overlay').innerText)) { /* camera check passes by itself when the hand is seen */ }
      const say = document.getElementById('say').textContent, f = /(?:Touch every|Find) ([a-z]+)/.exec(say), m = f ? [0, f[1]] : window.__target ? [0, window.__target] : null; if (f) window.__target = f[1];
      const balls = [...document.querySelectorAll('#layer .ball')].filter(b => !b.disabled && b.isConnected);
      const want = m && balls.find(b => b.dataset.colour === m[1]), other = m && balls.find(b => b.dataset.colour !== m[1]);
      const pick = (!${wrongTried} && other) ? other : want, st = document.getElementById('stage').getBoundingClientRect();
      if (pick) { const q = pick.getBoundingClientRect(); window.__handScreen = { x: q.left + q.width / 2 - st.left, y: q.top + q.height / 2 - st.top }; } else window.__handScreen = { x: 5, y: 5 };
      return JSON.stringify({ over: !!other && pick === other, n: balls.length, hand: window.__handScreen, text: document.getElementById('overlay').innerText.slice(0, 60) });
    })()`));
    if (step === 24 && process.env.E2E_SHOTS) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.E2E_SHOTS, 'play-find.png'), Buffer.from(shot.result.data, 'base64'));
    }
    if (step % 8 === 0 && process.env.E2E_DEBUG) console.log('  ..', step, JSON.stringify(r), await run('document.getElementById("say").textContent'));
    if (r.over) { wrongTried = true; await sleep(1500); } // long enough to press the wrong ball by holding
    await sleep(250);
    session = JSON.parse(await run(`localStorage.getItem('cognicare_sessions')`) || 'null')?.[0] || null;
  }
  check(!!session, 'a session was saved from playing with the hand only');
  if (session) {
    console.log('  summary:', JSON.stringify({ accuracy: session.accuracy, correct: session.correct, wrong: session.wrong, handInput: session.handInput, handPresses: session.handPresses, handHoldSec: session.handHoldSec, cameraCheck: session.cameraCheck, trackingPct: session.trackingPct }));
    check(session.handInput === true, 'the session is marked as hand-over-camera');
    check(session.correct >= 3 && session.handPresses >= session.correct, `balls were chosen by holding the hand over them (${session.correct} right, ${session.wrong} wrong, ${session.handPresses} presses)`);
    check(session.wrong >= 1, 'a wrong ball held over is counted as wrong, like a wrong touch');
    check(session.handHoldSec === 0.8, 'the hold time was saved');
    check(session.trackingPct >= 80, `the hand was tracked (${session.trackingPct}%)`);
    const key = await run(`(async () => { const m = await import('./js/core/progress.js'); return m.sessionKey(JSON.parse(localStorage.getItem('cognicare_sessions'))[0]); })()`);
    check(key.endsWith(':camera'), `camera sessions are compared only with camera sessions (${key})`);
  }
  check(problems.length === 0, 'no errors in the browser console' + (problems.length ? ': ' + problems.slice(0, 3).join(' / ') : ''));
}
async function tourScenario() {
  const out = process.env.E2E_SHOTS;
  const shot = async (name, h = 1000) => { await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.E2E_WIDTH) || 1280, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(400); const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); fs.writeFileSync(path.join(out, name), Buffer.from(r.result.data, 'base64')); };
  await go(`${base}/index.html`);
  await run(`localStorage.clear(); localStorage.setItem('cognicare_settings', JSON.stringify({ enableSound: false, enableVoice: false, researchMode: true, darkMode: ${!!process.env.E2E_DARK} }));
    localStorage.setItem('cognicare_patients', JSON.stringify([{ id: 'p1', code: 'P01', name: 'Demo Patient', affectedSide: 'right', createdAt: new Date().toISOString() }])); localStorage.setItem('cognicare_active_patient', JSON.stringify('p1')); true`);
  await run(`localStorage.setItem('cognicare_sessions', JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, patientId: 'p1', schemaVersion: 2, completed: true, completionTime: 60, accuracy: 80, gameType: ['movement-arm-raise', 'cognitive-find', 'balance-weight-shift', 'cognitive-task-sequence'][i % 4], date: new Date(Date.now() - i * 43200000).toISOString() })))); true`);
  for (const [file, name] of [['index.html', 'landing'], ['home.html', 'home'], ['garden.html', 'garden'], ['patient.html', 'patients'], ['reports.html', 'progress'], ['settings.html', 'settings'], ['clinic.html', 'clinic'], ['validate.html', 'validate'], ['play.html?game=as-sts', 'play-sts'], ['play.html?game=find', 'play-find']]) {
    await go(`${base}/${file}`); await sleep(1200); await shot(`tour-${name}.png`);
    const wide = await run(`[...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !e.closest('.table-wrap, .side-scroll, .l-window, .garden-scene, .page-cover')).map(e => e.tagName + '.' + e.className).slice(0, 4).join(', ')`);
    check(!wide, `${name}: nothing runs off the side` + (wide ? ': ' + wide : ''));
  }
}
async function validateScenario() {
  const waitFor = async (expr, ms, what) => { for (let t = 0; t < ms; t += 250) { if (await run(expr)) return true; await sleep(250); } console.log('  (timed out waiting for ' + what + ')'); return false; };
  const shot = async name => { if (process.env.E2E_SHOTS) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(process.env.E2E_SHOTS, name), Buffer.from(r.result.data, 'base64')); } };
  const click = text => run(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(text)} && !x.disabled); if (b) b.click(); return !!b; })()`);
  await go(`${base}/index.html`);
  await run(`localStorage.clear(); localStorage.setItem('cognicare_settings', JSON.stringify({ researchMode: true, enableSound: false, enableVoice: false })); true`);
  await go(`${base}/tests/browser/validate-fake.html`);
  await run(`window.__scenario = 'validate'; true`);
  check(await waitFor(`document.body.innerText.includes('New participant')`, 8000, 'the setup screen'), 'the validation page opens with Research mode on');
  await shot('validate-setup.png');
  await run(`document.querySelectorAll('.val-checks input').forEach(i => { i.checked = i.value !== 'flexion'; }); document.querySelector('select[aria-label="Holds per angle"]').value = '1'; true`);
  check(await click('Start with the camera'), 'a participant is created and the camera starts');
  check(await waitFor(`!!document.querySelector('.val-target')`, 8000, 'the first target'), 'the first target angle is shown');
  await sleep(800); await shot('validate-ready.png');
  const feed = () => run(`(() => { const t = document.querySelector('.val-target'); const txt = document.querySelector('.val-card').innerText;
    window.__fakeSide = /Left arm/.test(txt) ? 'left' : 'right'; const target = parseInt(t.textContent, 10), elbow = /Elbow bend/.test(txt);
    window.__fakeArm = elbow ? 0 : target + 2; window.__fakeFlex = elbow ? target + 2 : 0; return { target, elbow, txt }; })()`);

  // a wobbling arm must be refused and nothing saved
  await feed(); await run(`window.__fakeWobble = true; true`);
  await click('Start hold');
  await sleep(5000); await shot('validate-hold.png');
  check(await waitFor(`document.body.innerText.includes('That hold was not used')`, 14000, 'the refusal'), 'a hold with a shaking arm is refused');
  check(JSON.parse(await run(`localStorage.getItem('cognicare_validation')`) || '{"trials":[]}').trials.length === 0, 'a refused hold saves nothing');
  await run(`window.__fakeWobble = false; true`); await click('Try again');

  let blind = true, ok = 0;
  for (let i = 0; i < 16; i++) {
    if (!await waitFor(`!!document.querySelector('.val-target')`, 8000, 'a target')) break;
    const { target } = await feed();
    await click('Start hold');
    if (!await waitFor(`!!document.querySelector('input[type=number]')`, 16000, 'the reading box')) break;
    const text = await run(`document.body.innerText`);
    if (new RegExp(`(^|[^0-9.])${target + 2}([^0-9]|$)`).test(text)) blind = false;
    await run(`(() => { const i = document.querySelector('input[type=number]'); i.value = ${target}; return true; })()`);
    await click('Save reading'); ok++;
  }
  check(ok === 16, `all 16 readings were collected (${ok})`);
  check(blind, "the app's own angle was never shown while collecting");
  check(await waitFor(`document.body.innerText.includes('All readings done')`, 6000, 'the finish screen'), 'the finish screen appears');
  const store = JSON.parse(await run(`localStorage.getItem('cognicare_validation')`));
  check(store.trials.length === 16, `16 readings stored (${store.trials.length})`);
  const diffs = store.trials.map(t => t.a2 - t.reference);
  check(diffs.every(Number.isFinite) && Math.abs(diffs.reduce((a, b) => a + b, 0) / diffs.length - 2) < 0.4, `the app read 2 degrees high, as simulated (mean difference ${(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(2)})`);
  check(store.trials.every(t => t.fps >= 10 && t.visiblePct === 100 && t.code === 'V01' && t.sd2 < 1), 'each reading has frame rate, visibility and steadiness recorded');
  check(new Set(store.trials.map(t => t.test)).size === 2, 'both tests were run (shoulder sideways and elbow bend)');

  // page -> CSV -> analysis
  const { trialsToCsv } = await import(pathToFileURL(path.join(ROOT, 'js/core/validation.js')).href);
  const { parseCsv, buildReport } = await import(pathToFileURL(path.join(ROOT, 'tools/analyse_agreement.mjs')).href);
  const md = buildReport(parseCsv(trialsToCsv(store.trials)), 'e2e.csv'), all = md.split('\n').find(l => l.startsWith('| All |'));
  check(!!all && Math.abs(Number(all.split('|')[4].trim().split(' ')[0]) - 2) < 0.4, 'the exported CSV goes through the analysis script and shows the 2 degree bias');
  await click('Finish');
  check(await waitFor(`document.body.innerText.includes('So far: 16 readings')`, 4000, 'the summary'), 'the setup screen shows the running summary');
  check(problems.length === 0, 'no errors in the browser console' + (problems.length ? ': ' + problems.slice(0, 3).join(' / ') : ''));
}

for (const scenario of scenarios) {
  console.log(`\nScenario: ${scenario}`);
  problems.length = 0;
  if (scenario === 'models') { // the real MediaPipe pose and hand models must load under the page's security policy
    await go(`${base}/index.html`);
    const r = await run(`(async () => {
      const B = new URL('vendor/mediapipe/', location.href).href, out = {};
      try {
        const v = await import(B + 'vision_bundle.mjs');
        const files = { wasmLoaderPath: B + 'wasm/vision_wasm_internal.js', wasmBinaryPath: B + 'wasm/vision_wasm_internal.wasm' };
        const pose = await v.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: B + 'models/pose_landmarker_full.task', delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
        out.pose = true; pose.close();
        const hand = await v.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: B + 'models/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1 });
        out.hand = true; hand.close();
      } catch (e) { out.error = String(e && e.message || e); }
      return out;
    })()`);
    check(r.pose === true, 'pose model loads' + (r.error ? ' (' + r.error + ')' : ''));
    check(r.hand === true, 'hand model loads');
    continue;
  }
  if (scenario === 'validate') { await validateScenario(); continue; }
  if (scenario === 'tour') { await tourScenario(); continue; }
  if (scenario === 'plan') { await planScenario(); continue; }
  if (scenario === 'cursor') { await cursorScenario(); continue; }
  const clinical = scenario === 'clinical', nw = NEW[scenario], game = clinical ? 'reach' : nw ? nw.game : scenario, fake = nw ? nw.fake : clinical ? 'reach' : scenario; // 'clinical' = Reach & Pop in clinical mode
  await go(`${base}/index.html`);
  await run(SETUP(game, clinical ? { mode: 'clinical' } : nw ? nw.opts : {}));
  await go(`${base}/tests/browser/play-fake.html?game=${game}`);
  for (let i = 0; i < 40 && !(await run(`!!document.getElementById('btn-start')`)); i++) await sleep(500); // slower on a real network
  await run(`window.__scenario = '${fake}'; document.querySelector('input[type=checkbox]').checked = false; document.getElementById('btn-start').click(); true`);
  if (nw?.hand) await run(HANDS);
  let session = null;
  const seen = new Set();
  for (let s = 0; s < 150 && !session; s++) {
    await sleep(1000);
    const say = await run(`(document.getElementById('say')?.textContent || '') + ' | ' + (document.getElementById('overlay')?.hidden ? '' : document.getElementById('overlay').innerText.replace(/\\s+/g, ' ').slice(0, 70))`);
    if (!seen.has(say)) { seen.add(say); console.log(`  ${String(s).padStart(3)}s  ${say}`); }
    if (process.env.E2E_SHOTS && s === 14) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.E2E_SHOTS, `play-${scenario}.png`), Buffer.from(shot.result.data, 'base64'));
    }
    if (fake === 'sts' && /Stand up and sit down/.test(say)) await run(`window.__stsGo ??= performance.now(); true`);
    session = JSON.parse(await run(`localStorage.getItem('cognicare_sessions')`) || 'null')?.[0] || null;
  }
  check(!!session, 'a session was saved');
  if (session) {
    console.log('  summary:', JSON.stringify({ accuracy: session.accuracy, correct: session.correct, wrong: session.wrong, repsGood: session.repsGood, repsTotal: session.repsTotal,
      romMean: session.romMean, sparcMean: session.sparcMean, velPeaksMean: session.velPeaksMean, trunkDispMax: session.trunkDispMax, peakSpeedMean: session.peakSpeedMean, comfortMax: session.comfortMax, cycleTime: session.cycleTime, quality: session.quality }));
    if (!nw) check(Array.isArray(session.reps) && session.reps.length > 0, `repetitions were cut out (${session.reps?.length ?? 0})`);
    if (!nw?.hand) check(session.quality && typeof session.quality.ok === 'boolean', 'a data-quality record was saved');
    if (nw) {
      check(session.completed === true, `the ${nw.game} session finished (${session.endReason})`);
      if (scenario === 'assess' || scenario === 'elbow') {
        check(session.assessHolds === 3, `three holds were captured (${session.assessHolds})`);
        check(Math.abs(session.romMax - 100) <= 6, `best angle is about 100 degrees (${session.romMax})`);
        check(session.holdSd != null && session.holdSd < 3, `holds were steady (${session.holdSd})`);
        check(session.accuracy == null, 'an assessment has no accuracy score');
      }
      if (scenario === 'reachfwd') {
        check(session.assessHolds === 3, `three reaches were captured (${session.assessHolds})`);
        check(Math.abs(session.reachFwdMax - 0.3) <= 0.03, `the reach is about 0.3 trunk lengths (${session.reachFwdMax})`);
      }
      if (scenario === 'tapping') {
        check(session.tapCount >= 16 && session.tapCount <= 22, `about 20 taps in 10 seconds (${session.tapCount})`);
        check(Math.abs(session.tapRate - 2) <= 0.2, `about 2 taps a second (${session.tapRate})`);
        check(Math.abs(session.tapAmp - 1.2) <= 0.1 && session.tapRhythmCv <= 15, `size and rhythm (${session.tapAmp}, ${session.tapRhythmCv}%)`);
      }
      if (scenario === 'pinch') check(session.correct >= 3 && session.pinches >= session.correct, `butterflies were caught by pinching (${session.correct} of ${session.pinches} pinches)`);
      if (scenario === 'dual') check(session.thinkTask === 'colour' && session.correct > 0 && session.thinkErrors >= 0, `the thinking task was recorded (${session.correct} right, ${session.thinkErrors} wrong colour)`);
      if (scenario === 'shelf') { check(session.correct >= 3, `fruit was picked (${session.correct} of 4)`); check(session.peakAngle >= 85, `highest raise recorded (${session.peakAngle})`); }
      if (scenario === 'paddle') { check(session.accuracy != null && session.correct > 0, `beats were hit (${session.correct} hit, ${session.wrong} missed)`); }
      if (scenario === 'sts' || scenario === 'rise') {
        const want = scenario === 'sts' ? 5 : 3;
        check(session.correct === want, `${want} stands were counted (${session.correct})`);
        check(session.stsTime >= want * 3.5 - 4 && session.stsTime <= want * 3.5 + 1, `time for the stands is plausible (${session.stsTime} s)`);
        check(session.stsRepMean >= 2 && session.stsRepMean <= 4.5, `average time per stand is plausible, the first stand is quicker (${session.stsRepMean} s)`);
      }
    } else if (scenario === 'raise') {
      check(session.repsGood >= 3, `at least 3 clean repetitions (${session.repsGood})`);
      check(Math.abs(session.romMean - 100) < 8, `range of motion is about 100 degrees (${session.romMean})`);
      check(session.velPeaksMean >= 1 && session.velPeaksMean <= 1.5, `a smooth raise has about 1 speed peak (${session.velPeaksMean})`);
      check(session.trunkDispMax != null && session.trunkDispMax < 2, `no body movement (${session.trunkDispMax})`);
    } else {
      if (clinical) {
        check(session.mode === 'clinical' && session.difficulty === 'medium', `clinical mode was saved with fixed difficulty (${session.mode}, ${session.difficulty})`);
        check(session.completionTime >= 115 && session.completionTime <= 125, `clinical mode fixed the length at 2 minutes (${session.completionTime} s)`);
      }
      check(session.correct > 0, `bubbles were popped (${session.correct})`);
      check(session.reps?.some(r => r.dir != null && r.dist != null), 'reach direction and distance were recorded');
    }
    await sleep(500);
    const trace = nw?.hand ? null : await run(`new Promise(res => { const r = indexedDB.open('cognicare_traces', 1); r.onsuccess = () => { const q = r.result.transaction('traces').objectStore('traces').get(${JSON.stringify(session.id)}); q.onsuccess = () => res(q.result ? { n: q.result.n, markers: q.result.markers.length, bytes: q.result.XY.byteLength, patient: q.result.patientId } : null); }; r.onerror = () => res(null); })`);
    if (!nw?.hand) check(!!trace && trace.n > 100, `movement recording saved in IndexedDB (${trace ? trace.n + ' frames, ' + trace.markers + ' markers' : 'missing'})`);
    if (!nw?.hand) check(JSON.parse(await run(`localStorage.getItem('cognicare_sessions')`))[0].hasTrace === true, 'session is flagged as having a recording');
    const garden = await run(`(document.querySelector('.panel-result .garden-scene')?.querySelectorAll('.g-plant').length) || 0`);
    check(garden === 1, `the result screen shows the new plant (${garden})`);
  }
  if (session && scenario === 'dual') { // a plain session to compare with
    await run(`(() => { const s = JSON.parse(localStorage.getItem('cognicare_sessions')); s.unshift({ ...s[0], id: 'plain', thinkTask: undefined, thinkErrors: undefined, reactionTime: 900, date: new Date(Date.now() - 86400000).toISOString() }); localStorage.setItem('cognicare_sessions', JSON.stringify(s)); return true; })()`);
  }
  if (session) {
    await go(`${base}/clinic.html`);
    await sleep(1500);
    const page = await run(`({ tiles: document.querySelectorAll('.tile').length, rows: document.querySelectorAll('table tbody tr').length,
      canvases: document.querySelectorAll('canvas').length, loading: document.body.innerText.includes('Loading the recording'), nodata: document.body.innerText.includes('No movement data yet') })`);
    check(page.tiles >= (nw ? 2 : 5) && !page.nodata, `therapist view shows the session (${page.tiles} tiles)`);
    if (scenario === 'dual') check(await run(`document.body.innerText.includes('Reaching with and without a thinking task') && document.body.innerText.includes('Time to target')`), 'the therapist view compares with and without the task');
    else check(page.rows === (session.reps?.length ?? 0), `therapist view lists every repetition (${page.rows})`);
    if (nw?.hand) { check(page.canvases === 0, 'no arm graph for a hand game'); }
    const sitting = scenario === 'sts' || scenario === 'rise'; // no arm-angle graph for a sit-to-stand
    if (!nw?.hand) check((sitting ? page.canvases === 0 : page.canvases >= 1) && !page.loading, `the recorded movement is ${sitting ? 'not drawn as an arm graph' : 'drawn'} (${page.canvases} charts)`);
    if (process.env.E2E_SHOTS) {
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(process.env.E2E_SHOTS, `clinic-${scenario}.png`), Buffer.from(shot.result.data, 'base64'));
    }
  }
  check(problems.length === 0, 'no errors in the browser console' + (problems.length ? ': ' + problems.slice(0, 3).join(' / ') : ''));
}

ws.close(); chrome.kill(); server.close();
await sleep(300);
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
process.exit(failed ? 1 : 0);

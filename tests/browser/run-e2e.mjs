/**
 * End-to-end check in headless Chrome, with a simulated person (see fake-tracker.js).
 * Usage: node tests/browser/run-e2e.mjs [raise|reach] [more...]
 * Needs Chrome and Node 22. Starts its own tiny web server. Exits with 1 if anything fails.
 * Optional: CHROME=path to chrome.exe, E2E_TMP=folder for Chrome's temporary profile.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

const SETUP = (scenario) => `(() => {
  localStorage.clear();
  const opts = { raise: { side: 'right', reps: 4, level: 'easy' }, reach: { side: 'right', minutes: 1, size: 'large', speed: 'normal', level: 'easy' } };
  localStorage.setItem('cognicare_patients', JSON.stringify([{ id: 'T1', name: 'Test Person', code: 'P01', createdAt: new Date().toISOString(), gameOptions: ${JSON.stringify({})} }]));
  const p = JSON.parse(localStorage.getItem('cognicare_patients')); p[0].gameOptions = { ['${scenario}']: opts['${scenario}'] };
  localStorage.setItem('cognicare_patients', JSON.stringify(p));
  localStorage.setItem('cognicare_active_patient', JSON.stringify('T1'));
  localStorage.setItem('cognicare_settings', JSON.stringify({ askComfort: false, enableSound: false, enableVoice: false, recordMovement: true }));
  window.name = '';
})()`;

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
  await go(`${base}/index.html`);
  await run(SETUP(scenario));
  await go(`${base}/tests/browser/play-fake.html?game=${scenario}`);
  for (let i = 0; i < 40 && !(await run(`!!document.getElementById('btn-start')`)); i++) await sleep(500); // slower on a real network
  await run(`window.__scenario = '${scenario}'; document.querySelector('input[type=checkbox]').checked = false; document.getElementById('btn-start').click(); true`);
  let session = null;
  const seen = new Set();
  for (let s = 0; s < 150 && !session; s++) {
    await sleep(1000);
    const say = await run(`(document.getElementById('say')?.textContent || '') + ' | ' + (document.getElementById('overlay')?.hidden ? '' : document.getElementById('overlay').innerText.replace(/\\s+/g, ' ').slice(0, 70))`);
    if (!seen.has(say)) { seen.add(say); console.log(`  ${String(s).padStart(3)}s  ${say}`); }
    session = JSON.parse(await run(`localStorage.getItem('cognicare_sessions')`) || 'null')?.[0] || null;
  }
  check(!!session, 'a session was saved');
  if (session) {
    console.log('  summary:', JSON.stringify({ accuracy: session.accuracy, correct: session.correct, wrong: session.wrong, repsGood: session.repsGood, repsTotal: session.repsTotal,
      romMean: session.romMean, sparcMean: session.sparcMean, velPeaksMean: session.velPeaksMean, trunkDispMax: session.trunkDispMax, peakSpeedMean: session.peakSpeedMean, quality: session.quality }));
    check(Array.isArray(session.reps) && session.reps.length > 0, `repetitions were cut out (${session.reps?.length ?? 0})`);
    check(session.quality && typeof session.quality.ok === 'boolean', 'a data-quality record was saved');
    if (scenario === 'raise') {
      check(session.repsGood >= 3, `at least 3 clean repetitions (${session.repsGood})`);
      check(Math.abs(session.romMean - 100) < 8, `range of motion is about 100 degrees (${session.romMean})`);
      check(session.velPeaksMean >= 1 && session.velPeaksMean <= 1.5, `a smooth raise has about 1 speed peak (${session.velPeaksMean})`);
      check(session.trunkDispMax != null && session.trunkDispMax < 2, `no body movement (${session.trunkDispMax})`);
    } else {
      check(session.correct > 0, `bubbles were popped (${session.correct})`);
      check(session.reps?.some(r => r.dir != null && r.dist != null), 'reach direction and distance were recorded');
    }
    await sleep(500);
    const trace = await run(`new Promise(res => { const r = indexedDB.open('cognicare_traces', 1); r.onsuccess = () => { const q = r.result.transaction('traces').objectStore('traces').get(${JSON.stringify(session.id)}); q.onsuccess = () => res(q.result ? { n: q.result.n, markers: q.result.markers.length, bytes: q.result.XY.byteLength, patient: q.result.patientId } : null); }; r.onerror = () => res(null); })`);
    check(!!trace && trace.n > 100, `movement recording saved in IndexedDB (${trace ? trace.n + ' frames, ' + trace.markers + ' markers' : 'missing'})`);
    check(JSON.parse(await run(`localStorage.getItem('cognicare_sessions')`))[0].hasTrace === true, 'session is flagged as having a recording');
  }
  if (session) {
    await go(`${base}/clinic.html`);
    await sleep(1500);
    const page = await run(`({ tiles: document.querySelectorAll('.tile').length, rows: document.querySelectorAll('table tbody tr').length,
      canvases: document.querySelectorAll('canvas').length, loading: document.body.innerText.includes('Loading the recording'), nodata: document.body.innerText.includes('No movement data yet') })`);
    check(page.tiles >= 5 && !page.nodata, `therapist view shows the session (${page.tiles} tiles)`);
    check(page.rows === (session.reps?.length ?? 0), `therapist view lists every repetition (${page.rows})`);
    check(page.canvases >= 1 && !page.loading, `the recorded movement is drawn (${page.canvases} charts)`);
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

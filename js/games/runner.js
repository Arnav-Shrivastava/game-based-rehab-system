/**
 * Runs one game from camera check to saved result.
 * A game module exports create(ctx) -> { visible?, calibrate?, begin, frame, result, resize?, end? }.
 */
import { Storage, SCHEMA_VERSION } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { GameClock, coverView } from '../core/metrics.js';
import { HandCursor } from './cursor.js';
import { Fx } from './fx.js';
import { worldOf, pip, PLANTS } from '../art.js';
import { garden, takesPart } from '../core/garden.js';
import { gardenScene } from '../garden-view.js';
import { personalBest, headline } from '../core/progress.js';
import { Tracker, seen } from './tracker.js';
import { FIELDS, gameByType } from './registry.js';
import { Recorder } from '../core/recorder.js';
import { analyse, compact } from '../core/analyse.js';
import { Traces } from '../traces.js';
import { seeded } from '../core/random.js';

const PRACTICE_SECONDS = 20;
const SAFETY_LIMIT_SECONDS = 600;
class Aborted extends Error {}

const NEED_TEXT = {
  hand: 'Hold one hand up to the camera',
  lsh: 'Move so both shoulders are visible', rsh: 'Move so both shoulders are visible',
  lel: 'Move back so both elbows are visible', rel: 'Move back so both elbows are visible',
  lhip: 'Move back so your hips are visible', rhip: 'Move back so your hips are visible',
};

export class Runner {
  constructor({ game, patient, difficulty, options, practice, settings, next, onExit }) {
    Object.assign(this, { game, patient, difficulty, options, practice, settings, next, onExit });
    this.usesCamera = game.camera && options.input !== 'touch';
    this.clock = new GameClock();
    this.rand = this.makeRand();
    this.phase = 'idle';
    this.waiters = new Set();
  }

  /** Clinical mode: the same targets in the same order every session (a fixed seed per game and side). Play mode: ordinary random. */
  makeRand() {
    return this.options.mode === 'clinical' ? seeded(`clinical:${this.game.id}:${this.options.side ?? ''}`) : Math.random;
  }

  static async open(opts) {
    const r = new Runner(opts);
    r.module = await opts.game.load();
    r.run();
    return r;
  }

  async run() {
    $('stage').hidden = false;
    document.body.classList.add('playing');
    document.documentElement.requestFullscreen?.().catch(() => {});
    $('hud-name').textContent = this.game.name;
    $('btn-pause').onclick = () => this.pause();
    $('btn-stop').onclick = () => this.askStop();
    this.onHide = () => { if (document.hidden) this.pause(); };
    this.onResize = () => this.resize();
    document.addEventListener('visibilitychange', this.onHide);
    addEventListener('resize', this.onResize);
    this.resize();
    const world = worldOf(this.game);
    this.fx = world ? new Fx($('stage'), world, { camera: this.usesCamera, still: UI.stillness() }) : null;
    // flowers that are picked, and buttons pressed by touch or by the hand cursor, say where the petals should go
    this.onBloom = e => {
      const s = $('stage').getBoundingClientRect(), b = e.target.getBoundingClientRect();
      this.fx?.burst(b.left + b.width / 2 - s.left, b.top + b.height / 2 - s.top);
    };
    $('layer').addEventListener('bloom', this.onBloom);
    try {
      if (this.usesCamera) await this.cameraCheck();
      this.cal = {};
      const probe = this.makeGame(false);
      if (probe.calibrate) await probe.calibrate(this.calHelper());
      if (this.practice) {
        await this.countdown('Practice first');
        await this.play(true);
      }
      await this.countdown('Ready');
      await this.play(false);
    } catch (e) {
      if (e instanceof Aborted) return;
      console.error(e);
      this.showError(e.message);
    }
  }

  /* ---------- view ---------- */
  resize() {
    const c = $('view'), r = $('stage').getBoundingClientRect(), k = devicePixelRatio || 1;
    c.width = r.width * k;
    c.height = r.height * k;
    this.g = c.getContext('2d');
    this.g.setTransform(k, 0, 0, k, 0, 0);
    this.size = { w: r.width, h: r.height };
    this.current?.resize?.();
  }
  get sample() { return this.tracker?.latest || null; }
  get view() {
    const s = this.sample;
    return s ? coverView(s.w, s.h, this.size.w, this.size.h) : null;
  }
  say(text, speak = true) {
    $('say').textContent = text;
    $('say').hidden = !text;
    if (speak && text) UI.speak(text);
  }
  overlay(...children) {
    const o = $('overlay');
    o.hidden = !children.length;
    $('layer').inert = !o.hidden; // nothing behind a message can be pressed
    fill(o, children);
  }

  /* ---------- waiting that can be cancelled ---------- */
  wait(register) {
    return new Promise((resolve, reject) => {
      const w = { reject };
      this.waiters.add(w);
      register(v => { this.waiters.delete(w); resolve(v); });
    });
  }
  abortAll() {
    for (const w of this.waiters) w.reject(new Aborted());
    this.waiters.clear();
  }

  /* ---------- camera ---------- */
  async cameraCheck() {
    this.phase = 'camera';
    this.overlay(h('div', { class: 'panel' }, h('h2', {}, 'Starting the camera'),
      h('p', {}, 'Loading movement tracking. This can take a few seconds.')));
    this.tracker = new Tracker($('cam'));
    this.tracker.onSample = s => this.record(s);
    await this.tracker.start(this.game.camera);
    if (this.phase === 'closed') { this.tracker.stop(); throw new Aborted(); }
    $('cam').hidden = false;
    const list = h('ul', { class: 'checks' });
    const skip = h('button', { class: 'btn btn-quiet' }, 'Continue anyway');
    this.overlay(h('div', { class: 'panel panel-low' }, h('h2', {}, 'Camera check'), list, skip));
    this.cameraOk = await this.wait(done => {
      let since = null;
      const timer = setInterval(() => {
        if (this.phase === 'closed') return clearInterval(timer);
        const issues = this.cameraIssues();
        fill(list, issues.length
          ? issues.map(t => h('li', { class: 'check-bad' }, t))
          : h('li', { class: 'check-good' }, 'Good. Stay there.'));
        since = issues.length ? null : since ?? Date.now();
        if (since && Date.now() - since > 1200) { clearInterval(timer); done(true); }
      }, 200);
      skip.onclick = () => { clearInterval(timer); done(false); };
    });
    this.overlay();
  }
  cameraIssues() {
    const s = this.sample, out = [];
    if (this.tracker.brightness != null && this.tracker.brightness < 50) out.push('More light is needed');
    if (!s || (!s.pose && !s.hand)) {
      out.push(this.game.camera === 'hand' ? NEED_TEXT.hand : 'Step into view of the camera');
      return out;
    }
    if (s.pose) {
      // Facing the camera, the shoulders give the distance. Side-on they overlap, so the shoulder-to-hip length is used instead.
      const side = this.game.view === 'side', p = s.pose;
      const size = side ? (seen(p, 'lsh', 'rsh', 'lhip', 'rhip') ? Math.hypot((p.lsh.x + p.rsh.x - p.lhip.x - p.rhip.x) / 2, (p.lsh.y + p.rsh.y - p.lhip.y - p.rhip.y) / 2) / s.h : null)
        : Math.hypot(p.lsh.x - p.rsh.x, p.lsh.y - p.rsh.y) / s.w;
      const [near, far] = side ? [0.12, 0.6] : [0.08, 0.4];
      if (size != null && size > far) out.push('Move back a little');
      if (size != null && size < near) out.push('Move closer');
      for (const k of this.game.needs) {
        if (!seen(s.pose, k) && !out.includes(NEED_TEXT[k])) out.push(NEED_TEXT[k]);
      }
    }
    return out;
  }

  calHelper() {
    return {
      /** Collects read(sample) until `seconds` of valid samples exist. */
      hold: (text, seconds, read) => {
        this.phase = 'calibrate';
        this.say('', false);
        UI.speak(text);
        const bar = h('i');
        this.overlay(h('div', { class: 'panel panel-low' }, h('p', { class: 'cue' }, text), h('div', { class: 'bar' }, bar)));
        return this.wait(done => {
          const values = [];
          let got = 0, last = null, lastT = null;
          const tick = () => {
            if (this.phase === 'closed') return;
            const now = performance.now(), s = this.sample;
            if (this.paused) last = now;
            else if (s && s.t !== lastT && now - s.t < 400) {
              const v = read(s);
              if (v != null) {
                values.push(v);
                got += Math.min(now - (last ?? now), 300);
              }
              lastT = s.t;
              last = now;
            }
            bar.style.width = Math.min(100, got / seconds / 10) + '%';
            if (got >= seconds * 1000) { this.overlay(); done(values); } else requestAnimationFrame(tick);
          };
          setTimeout(tick, 1500); // time to hear the cue and move
        });
      },
    };
  }

  /** Called for every tracker frame. Records only real play: not practice, not while paused. */
  record(s) {
    if (!this.rec || this.phase !== 'play' || this.paused) return;
    this.rec.add(this.clock.now, s);
    const b = this.tracker?.brightness;
    if (b != null) this.brightMin = Math.min(this.brightMin ?? 255, b);
  }

  /* ---------- playing ---------- */
  makeGame(practice) {
    const self = this;
    $('layer').replaceChildren();
    this.ctx = {
      practice, difficulty: this.difficulty, options: this.options, settings: this.settings, patient: this.patient,
      cal: this.cal, layer: $('layer'), clock: this.clock, rand: this.rand,
      sounds: {
        ...UI.Sounds,
        correct: () => { UI.Sounds.correct(); this.fx?.cheer(); },
        wrong: () => { UI.Sounds.wrong(); this.fx?.soft(); },
      },
      /** Petals at a point on the canvas. Does nothing in assessments. */
      burst: (x, y) => this.fx?.burst(x, y),
      get g() { return self.g; }, get size() { return self.size; },
      get sample() { return self.sample; }, get view() { return self.view; },
      say: (t, speak) => this.say(t, speak),
      count: t => { $('hud-count').textContent = t; },
      progress: f => { $('hud-fill').style.width = Math.round(100 * Math.min(1, Math.max(0, f))) + '%'; },
      finish: () => this.endPlay?.('done'),
      /** A game calls this at the start and end of each repetition so the recording can be cut up. */
      mark: (type, data) => this.rec?.mark(this.clock.now, type, data),
    };
    const game = this.module.create(this.ctx);
    // thinking games played by hand over the camera: the hand cursor presses their buttons, and the game is "seen" while a hand is
    if (this.usesCamera && this.game.cursor) {
      game.visible ??= s => !!s.hand;
      this.cursor = new HandCursor({ stage: $('stage'), dwellMs: (Number(this.options.dwell) || 1.2) * 1000 });
    } else this.cursor = null;
    return game;
  }

  countdown(title) {
    this.phase = 'countdown';
    this.say('', false);
    const num = h('div', { class: 'count-num' }, '3');
    this.overlay(h('div', { class: 'count' }, this.fx && pip('hi'), h('h2', {}, title), num));
    return this.wait(done => {
      let n = 3;
      const timer = setInterval(() => {
        if (this.phase === 'closed') return clearInterval(timer);
        if (this.paused) return;
        n--;
        if (n === 0) { clearInterval(timer); this.overlay(); done(); } else num.textContent = n;
      }, 900);
    });
  }

  play(practice) {
    this.phase = practice ? 'practice' : 'play';
    this.clock = new GameClock();
    this.rand = this.makeRand(); // practice never uses up the fixed sequence of the real round
    this.rec = !practice && this.usesCamera && this.game.camera === 'pose' && this.settings.recordMovement !== false ? new Recorder() : null;
    this.brightMin = null;
    const game = this.current = this.makeGame(practice);
    const timed = practice || !!this.options.minutes;
    const limit = practice ? PRACTICE_SECONDS : this.options.minutes ? this.options.minutes * 60 : SAFETY_LIMIT_SECONDS;
    $('hud-tag').hidden = !practice;
    $('hud-count').textContent = '';
    $('hud-fill').style.width = '0%';
    this.seenMs = 0;
    this.totalMs = 0;
    let lastSeen = performance.now(), lastFrame = null, lastT = null;
    return this.wait(done => {
      this.endPlay = reason => {
        this.endPlay = null;
        cancelAnimationFrame(this.raf);
        this.clock.pause();
        this.say('', false);
        this.g.clearRect(0, 0, this.size.w, this.size.h);
        if (practice) { game.end?.(); this.current = null; } else this.save(game, reason);
        done();
      };
      const tick = () => {
        if (this.phase === 'closed' || !this.endPlay) return;
        this.raf = requestAnimationFrame(tick);
        const now = this.clock.now;
        if (this.paused) { lastFrame = now; lastSeen = performance.now(); return; }
        const dt = Math.min(0.1, (now - (lastFrame ?? now)) / 1000);
        lastFrame = now;
        try {
          const s = this.sample, fresh = !!s && s.t !== lastT;
          if (s) lastT = s.t;
          if (this.usesCamera) {
            const ok = !!s && performance.now() - s.t < 500 && game.visible(s);
            this.totalMs += dt * 1000;
            if (ok) { this.seenMs += dt * 1000; lastSeen = performance.now(); }
            $('lost').hidden = performance.now() - lastSeen < 1500;
          }
          this.g.clearRect(0, 0, this.size.w, this.size.h);
          game.frame(dt, now, fresh);
          if (this.cursor && $('overlay').hidden) this.cursor.frame(dt, s && performance.now() - s.t < 500 ? s.hand : null, this.view, this.g);
          this.fx?.frame(dt, this.g);
          if (timed) $('hud-fill').style.width = Math.min(100, now / limit / 10) + '%';
          if (now >= limit * 1000) this.endPlay?.(timed ? 'done' : 'time-limit');
        } catch (e) {
          console.error(e);
          this.showError(e.message);
        }
      };
      game.begin();
      this.clock.start();
      this.raf = requestAnimationFrame(tick);
    });
  }

  /* ---------- pause and stop ---------- */
  pause() {
    if (this.paused || !['play', 'practice', 'countdown', 'calibrate'].includes(this.phase)) return;
    this.paused = true;
    this.clock.pause();
    this.saved = [...$('overlay').childNodes];
    this.overlay(h('div', { class: 'panel' }, h('h2', {}, 'Paused'), h('p', {}, 'Rest for as long as you need.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-primary btn-big', onclick: () => this.resume() }, 'Continue'),
        h('button', { class: 'btn btn-quiet btn-big', onclick: () => this.askStop() }, 'Stop'))));
  }
  resume() {
    this.paused = false;
    this.overlay(...(this.saved || []));
    if (['play', 'practice'].includes(this.phase)) this.clock.start();
  }
  askStop() {
    if (this.phase === 'camera') return this.exit();
    if (!['calibrate', 'countdown', 'practice', 'play'].includes(this.phase)) return;
    this.pause();
    const stop = reason => {
      const playing = this.phase === 'play';
      this.paused = false;
      this.overlay();
      if (playing) this.endPlay?.(reason);
      else this.exit();
    };
    const choice = (reason, text) => h('button', { class: 'btn btn-big', onclick: () => stop(reason) }, text);
    this.overlay(h('div', { class: 'panel' }, h('h2', {}, 'Stop the game?'),
      h('div', { class: 'stack' },
        choice('too-hard', 'It is too hard'),
        choice('pain', 'Pain, dizziness or discomfort'),
        choice('tired', 'Tired'),
        choice('other', 'Another reason'),
        h('button', { class: 'btn btn-primary btn-big', onclick: () => this.resume() }, 'Keep playing'))));
  }

  /* ---------- result ---------- */
  async save(game, reason) {
    this.phase = 'result';
    const seconds = this.clock.now / 1000;
    const r = game.result();
    game.end?.();
    // Movement measures. A failure here must never lose the session, so it is caught.
    let trace = null, moved = {};
    if (this.rec && this.rec.length >= 8) {
      try {
        trace = this.rec.finish({ game: this.game.id, gameType: this.game.gameType, side: this.options.side ?? null, trackerFps: this.tracker?.fps ? Math.round(this.tracker.fps) : null });
        const a = analyse(trace, this.game.id, { needs: this.game.needs, brightnessMin: this.brightMin, view: this.game.view });
        moved = { ...a.summary, reps: a.reps.map(compact), quality: a.quality };
        if (!a.reps.length) delete moved.reps;
      } catch (e) {
        console.error('Movement analysis failed', e);
        trace = null;
      }
    }
    this.rec = null;
    $('layer').replaceChildren();
    this.current = null;
    this.tracker?.stop();
    $('cam').hidden = true;
    $('lost').hidden = true;
    UI.Sounds.complete();
    let comfort = {};
    try { if (this.settings.askComfort) comfort = await this.askComfort(); }
    catch { return; }
    const o = this.options;
    const extra = {
      schemaVersion: SCHEMA_VERSION, patientName: this.patient.name, levelName: this.game.name,
      difficulty: this.difficulty, completed: reason === 'done', endReason: reason,
      completionTime: Math.round(seconds), practised: !!this.practice,
      trackingPct: this.usesCamera && this.totalMs ? Math.round(100 * this.seenMs / this.totalMs) : undefined,
      cameraCheck: this.usesCamera ? (this.cameraOk ? 'passed' : 'skipped') : undefined,
      targetSize: o.size, speed: o.speed, count: o.count, rounds: o.rounds, posture: o.posture, side: o.side,
      inputMode: this.game.id === 'trace' ? o.input : undefined,
      handInput: this.usesCamera && this.game.cursor ? true : undefined,
      handPresses: this.cursor ? this.cursor.presses : undefined,
      handHoldSec: this.cursor ? Number(o.dwell) || 1.2 : undefined,
      mode: o.mode === 'clinical' ? 'clinical' : undefined,
      ...comfort, ...r.extra, ...moved,
    };
    const earlier = Storage.getSessionsForPatient(this.patient.id);
    let session;
    try {
      session = Storage.endSession({
        patientId: this.patient.id, gameType: this.game.gameType, level: this.game.level,
        accuracy: r.accuracy, correct: r.correct, wrong: r.wrong, wrongLog: r.wrongLog, extra,
      });
    } catch (e) {
      return this.showError('The result could not be saved (' + e.message + '). Make a backup in Settings and free some space.');
    }
    if (trace) {
      Traces.put({ ...trace, sessionId: session.id, patientId: this.patient.id })
        .then(() => Storage.updateSession(session.id, { hasTrace: true }))
        .catch(e => UI.showToast('The movement recording could not be saved (' + e.message + '). The session result is saved.', 'error', 6000));
    }
    this.showResult(session, personalBest(session, earlier), reason);
  }

  async askComfort() {
    const ask = (title, low, high) => this.wait(done => {
      this.overlay(h('div', { class: 'panel' }, h('h2', {}, title),
        h('div', { class: 'scale' }, Array.from({ length: 11 }, (_, i) =>
          h('button', { class: 'btn scale-btn', onclick: () => done(i), 'aria-label': `${i} out of 10` }, i))),
        h('div', { class: 'scale-ends' }, h('span', {}, low), h('span', {}, high)),
        h('button', { class: 'btn btn-quiet', onclick: () => done(null) }, 'Skip')));
    });
    const pain = await ask('Do you have any pain right now?', 'None', 'Worst');
    const fatigue = await ask('How tired are you?', 'Not tired', 'Very tired');
    return { pain, fatigue };
  }

  showResult(s, pb, reason) {
    const b = headline(s), value = s[b.key];
    let line = 'Your session is saved.';
    if (pb?.isBest) line = `New personal best. Last best: ${pb.previous}${pb.unit}.`;
    else if (pb && !pb.first) line = `Your best is ${pb.previous}${pb.unit}. Keep going.`;
    else if (pb?.first) line = 'This is your first result at this level.';
    if (reason === 'pain') line = 'Please rest and tell your therapist how you feel.';
    const rows = [
      ['Accuracy', s.accuracy == null ? 'No data' : s.accuracy + '%'],
      ['Correct / missed', `${s.correct} / ${s.wrong}`],
      ['Time', `${Math.floor(s.completionTime / 60)} min ${s.completionTime % 60} s`],
      ['Difficulty', s.difficulty],
      ...Object.entries(FIELDS).filter(([k]) => s[k] != null).map(([k, [label, fmt]]) => [label, fmt(s[k])]),
    ];
    // what this session added to the garden
    const mine = Storage.getSessionsForPatient(this.patient.id);
    const grown = takesPart(s) ? garden(mine, t => gameByType(t)?.group) : null;
    const planted = grown?.plants[grown.plants.length - 1];
    const notes = h('textarea', { class: 'input', rows: 3, placeholder: 'Therapist notes', 'aria-label': 'Therapist notes' });
    const leave = to => {
      if (notes.value.trim()) Storage.updateSession(s.id, { notes: notes.value.trim() });
      this.exit(to);
    };
    this.overlay(h('div', { class: 'panel panel-result' },
      h('div', { class: 'pip-say' }, pip(reason === 'done' ? 'cheer' : 'rest'), h('h2', {}, reason === 'done' ? 'Well done!' : 'Session ended')),
      value != null && h('div', { class: 'big-result' }, h('strong', {}, `${value}${b.unit}`), h('span', {}, b.label)),
      h('p', { class: pb?.isBest ? 'good-line' : '' }, line),
      planted && PLANTS[planted.type] && [h('p', {}, `Something new is growing in your garden: a ${planted.type}.`), gardenScene(grown, { small: true, fresh: true })],
      s.quality && !s.quality.ok && h('p', { class: 'caution' }, 'Tracking was not ideal: ' + s.quality.issues.join('; ') + '. Movement numbers for this session may be less reliable.'),
      h('details', {}, h('summary', {}, 'Details for the therapist'),
        h('table', { class: 'table' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v))))),
        notes),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => leave('again') }, 'Play again'),
        h('button', { class: this.next ? 'btn' : 'btn btn-primary btn-big', onclick: () => leave('home') }, 'Finish'),
        this.next && h('button', { class: 'btn btn-primary btn-big', onclick: () => leave('next') }, 'Next: ' + this.next.name))));
  }

  showError(message) {
    cancelAnimationFrame(this.raf);
    this.phase = 'error';
    this.endPlay = null;
    this.tracker?.stop();
    $('cam').hidden = true;
    this.say('', false);
    this.overlay(h('div', { class: 'panel' }, h('h2', {}, 'Something went wrong'), h('p', {}, message),
      h('button', { class: 'btn btn-primary btn-big', onclick: () => this.exit('setup') }, 'Back')));
  }

  exit(to = 'setup') {
    this.phase = 'closed';
    cancelAnimationFrame(this.raf);
    this.endPlay = null;
    this.current?.end?.();
    this.tracker?.stop();
    this.abortAll();
    window.speechSynthesis?.cancel();
    this.fx?.remove();
    $('layer').removeEventListener('bloom', this.onBloom);
    document.removeEventListener('visibilitychange', this.onHide);
    removeEventListener('resize', this.onResize);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.body.classList.remove('playing');
    for (const id of ['stage', 'cam', 'lost']) $(id).hidden = true;
    $('layer').replaceChildren();
    this.say('', false);
    this.overlay();
    this.onExit(to);
  }
}

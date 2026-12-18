import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { gameById, CLINICAL, childPreset } from '../games/registry.js';
import { Runner } from '../games/runner.js';
import { autoDifficulty, DIFFICULTIES } from '../core/progress.js';
import { nextInPlan, clearPlan } from './plan.js';
import { pip, url, worldOf, WORLDS } from '../art.js';

const game = gameById(new URLSearchParams(location.search).get('game'));
const cap = s => s[0].toUpperCase() + s.slice(1);

function choiceRow(label, choices, value, onpick) {
  const box = h('div', { class: 'choice-row', role: 'group', 'aria-label': label });
  const draw = v => fill(box, choices.map(([val, text]) =>
    h('button', { class: 'pick' + (val === v ? ' on' : ''), 'aria-pressed': String(val === v), onclick: () => { draw(val); onpick(val); } }, text)));
  draw(value);
  return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), box);
}

function setup() {
  const patient = Storage.getActivePatient();
  if (!game || !patient) {
    fill($('main'), h('div', { class: 'empty' }, h('h1', {}, game ? 'Choose a patient first' : 'Game not found'),
      h('a', { class: 'btn btn-primary btn-big', href: game ? 'patient.html' : 'home.html' }, game ? 'Choose a patient' : 'Home')));
    return;
  }
  const mine = Storage.getSessionsForPatient(patient.id).filter(s => s.gameType === game.gameType);
  const auto = autoDifficulty(mine);
  const saved = patient.gameOptions?.[game.id] || {};
  const options = {};
  for (const o of game.options) {
    const weak = o.key === 'side' && ['left', 'right'].includes(patient.affectedSide) ? patient.affectedSide : o.value;
    options[o.key] = o.choices.some(([v]) => v === saved[o.key]) ? saved[o.key] : weak;
  }
  let level = saved.level || 'auto';
  const child = !!patient.child && game.kind !== 'assessment';
  if (child) { Object.assign(options, childPreset(game)); level = 'easy'; }
  const firstTime = !mine.some(s => s.schemaVersion >= 2 && s.completed !== false);
  const practice = h('input', { type: 'checkbox', checked: firstTime });
  const next = gameById(nextInPlan(game.id));
  const note = h('p', { class: 'caution', hidden: true }, 'Standing: a therapist must stay beside the patient.');
  const clinicalNote = h('p', { class: 'muted', hidden: true }, 'Clinical mode: the same targets, difficulty, length and speed every time, so sessions can be compared. Kept apart from play sessions.');
  const showNote = () => { note.hidden = options.posture !== 'standing'; clinicalNote.hidden = options.mode !== 'clinical'; };
  showNote();

  async function start() {
    const btn = $('btn-start');
    btn.disabled = true;
    const clinical = options.mode === 'clinical';
    const gameOptions = { ...(patient.gameOptions || {}), [game.id]: { ...options, level } };
    Storage.updatePatient(patient.id, { gameOptions });
    try {
      await Runner.open({
        game, patient, options: clinical ? { ...options, ...CLINICAL[game.id] } : { ...options }, difficulty: clinical ? 'medium' : level === 'auto' ? auto : level,
        practice: practice.checked, settings: Storage.getSettings(), next,
        onExit: to => {
          if (to === 'next' && next) location.href = 'play.html?game=' + next.id;
          else if (to === 'home') { clearPlan(); location.href = 'home.html'; }
          else setup();
        },
      });
    } catch (e) {
      console.error(e);
      btn.disabled = false;
      UI.showToast('The game could not be opened: ' + e.message, 'error');
    }
  }

  fill($('main'),
    h('a', { class: 'back', href: 'home.html' }, 'Back to games'),
    h('div', { class: 'setup' },
      h('section', { class: 'panel-flat' },
        worldOf(game) && h('img', { class: 'world-banner', src: url(WORLDS[worldOf(game)].ground), alt: '' }),
        h('h1', {}, game.name), h('p', { class: 'lead' }, game.desc),
        worldOf(game) && h('div', { class: 'pip-say' }, pip('hi'), h('p', { class: 'bubble-say' }, `Welcome to ${WORLDS[worldOf(game)].name}. Ready when you are, and we can stop any time.`)),
        h('ol', { class: 'steps' }, game.steps.map(s => h('li', {}, s))),
        h('button', { class: 'btn btn-quiet', onclick: () => UI.speak(game.steps.join(' ')) }, 'Read aloud')),
      h('section', { class: 'panel-flat' },
        h('h2', {}, `Settings for ${UI.patientName(patient)}`),
        choiceRow('Difficulty', [['auto', `Automatic (${cap(auto)})`], ...DIFFICULTIES.map(d => [d, cap(d)])], level, v => { level = v; }),
        game.options.map(o => choiceRow(o.label, o.choices, options[o.key], v => { options[o.key] = v; showNote(); })),
        note, clinicalNote, game.caution && h('p', { class: 'caution' }, game.caution),
        child && h('p', { class: 'muted' }, 'Child-friendly preset is on for this patient: easy, with bigger targets and shorter, slower rounds where the game offers them. An adult should stay with the child. Not tested with children.'),
        h('label', { class: 'check' }, practice, 'Practise for 20 seconds first (not scored)'),
        h('button', { id: 'btn-start', class: 'btn btn-primary btn-big wide', onclick: start }, icon('play'), 'Start'),
        next && h('p', { class: 'muted' }, 'Next: ' + next.name))));
}

mountShell('play.html');
setup();

import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell } from '../shell.js';
import { Traces } from '../traces.js';

const today = () => new Date().toISOString().slice(0, 10);
function set(key, value) {
  Storage.saveSettings({ ...Storage.getSettings(), [key]: value });
  UI.applyPreferences();
}
const toggle = (s, key, label, help) => h('label', { class: 'switch-row' },
  h('span', {}, h('strong', {}, label), help && h('small', {}, help)),
  h('input', { type: 'checkbox', class: 'switch', checked: !!s[key], onchange: e => { set(key, e.target.checked); if (key === 'researchMode') render(); } }));
const range = (s, key, label, min, max, step, unit) => {
  const out = h('output', {}, s[key] + unit);
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label, ' ', out),
    h('input', { type: 'range', min, max, step, value: s[key], oninput: e => { out.textContent = e.target.value + unit; set(key, Number(e.target.value)); } }));
};

async function restore(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return UI.showToast('This file could not be read.', 'error'); }
  const n = Storage.getPatients().length, m = Storage.getSessions().length;
  if (!await UI.confirmBox('Replace all data?', `The ${n} patients and ${m} sessions on this device will be replaced by the backup.`, 'Replace')) return;
  try {
    Storage.importAll(data);
    UI.showToast('Backup restored.');
    render();
  } catch (e) { UI.showToast(e.message, 'error'); }
}

async function saveRecordings() {
  try {
    const data = await Traces.exportAll();
    if (!data.traces.length) return UI.showToast('There are no movement recordings yet.', 'error');
    UI.download(`limbloom-movement-${today()}.json`, JSON.stringify(data), 'application/json');
  } catch (e) { UI.showToast('The recordings could not be read: ' + e.message, 'error'); }
}
async function restoreRecordings(file) {
  if (!file) return;
  try {
    const n = await Traces.importAll(JSON.parse(await file.text()));
    UI.showToast(`${n} movement recording${n === 1 ? '' : 's'} restored.`);
  } catch (e) { UI.showToast(e.message, 'error'); }
}

function render() {
  mountShell('settings.html');
  const s = Storage.getSettings();
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { restore(e.target.files[0]); e.target.value = ''; } });
  const recFile = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { restoreRecordings(e.target.files[0]); e.target.value = ''; } });
  fill($('main'), h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Settings'),
    h('p', { class: 'muted' }, 'Changes save as you make them. Game settings are chosen on each game\'s own page.'))),
  h('div', { class: 'settings' },
    h('section', { class: 'panel-flat' }, h('h2', {}, 'Display'),
      toggle(s, 'darkMode', 'Dark mode'),
      toggle(s, 'highContrast', 'High contrast', 'Stronger lines and colours'),
      toggle(s, 'animations', 'Animations', 'A short ring when you get something right. Turn off if movement on screen is distracting.'),
      toggle(s, 'showShapes', 'Shapes on circles', 'Helps colour-blind patients. Turn off only to test colour recognition alone.'),
      range(s, 'fontSize', 'Text size', 14, 24, 1, 'px')),
    h('section', { class: 'panel-flat' }, h('h2', {}, 'Sound'),
      toggle(s, 'enableSound', 'Sounds'),
      toggle(s, 'enableVoice', 'Spoken instructions'),
      range(s, 'volume', 'Volume', 0, 100, 5, '%')),
    h('section', { class: 'panel-flat' }, h('h2', {}, 'Sessions and research'),
      toggle(s, 'askComfort', 'Ask about pain and tiredness after each game'),
      toggle(s, 'recordMovement', 'Record movement for the therapist', 'Saves body positions (never video) so range, speed and smoothness can be reviewed. Stays on this device.'),
      toggle(s, 'researchMode', 'Research mode', 'Shows patient codes instead of names on screen'),
      s.researchMode && h('a', { class: 'btn', href: 'validate.html' }, 'Open the angle validation page'),
      h('button', { class: 'btn', onclick: async () => {
        if (!await UI.confirmBox('Reset settings?', 'Display, sound and session settings go back to their defaults.', 'Reset', false)) return;
        Storage.resetSettings();
        render();
      } }, 'Reset settings')),
    h('section', { class: 'panel-flat' }, h('h2', {}, 'Data on this device'),
      h('p', { class: 'muted' }, 'Data stays in this browser and is not encrypted. Clearing browser data deletes it, so make regular backups.'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn', onclick: () => UI.download(`limbloom-backup-${today()}.json`, JSON.stringify(Storage.exportAll(), null, 1), 'application/json') }, icon('download'), 'Save a backup (contains names)'),
        h('button', { class: 'btn', onclick: () => file.click() }, 'Restore a backup'), file,
        h('button', { class: 'btn', onclick: saveRecordings }, icon('download'), 'Save movement recordings (a separate file)'),
        h('button', { class: 'btn', onclick: () => recFile.click() }, 'Restore movement recordings'), recFile,
        h('button', { class: 'btn btn-danger', onclick: async () => {
          if (!await UI.confirmBox('Delete all sessions?', 'Patients are kept. Every session result and movement recording is deleted and cannot be recovered without a backup.', 'Delete sessions')) return;
          Storage.clearSessions();
          UI.showToast('All sessions deleted.');
        } }, 'Delete all sessions'),
        h('button', { class: 'btn btn-danger', onclick: async () => {
          if (!await UI.confirmBox('Delete everything?', 'All patients, sessions and settings are deleted and cannot be recovered without a backup.', 'Delete everything')) return;
          Storage.clearAll();
          location.href = 'home.html';
        } }, 'Delete everything')))));
}
render();

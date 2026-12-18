/** Shared UI: display preferences, toasts, sounds, speech, confirm dialog. */
import { Storage } from './storage.js';
import { h } from './dom.js';

export const UI = (() => {
  function applyPreferences(s = Storage.getSettings()) {
    document.documentElement.style.fontSize = s.fontSize + 'px';
    document.body.classList.toggle('dark', !!s.darkMode);
    document.body.classList.toggle('contrast', !!s.highContrast);
    document.body.classList.toggle('still', s.animations === false);
  }

  /** True when movement on screen should be kept still (the app's setting or the device's own). */
  const stillness = () => Storage.getSettings().animations === false || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function showToast(msg, type = 'success', duration = 3500) {
    let box = document.getElementById('toasts');
    if (!box) document.body.append(box = h('div', { id: 'toasts', role: 'status' }));
    const el = h('div', { class: 'toast toast-' + type }, msg);
    box.append(el);
    setTimeout(() => el.remove(), duration);
  }

  /** Resolves true only when the person confirms. */
  function confirmBox(title, text, action, danger = true) {
    return new Promise(resolve => {
      const d = h('dialog', { class: 'dialog' }, h('h2', {}, title), h('p', {}, text),
        h('div', { class: 'row end' },
          h('button', { class: 'btn', onclick: () => d.close('no') }, 'Cancel'),
          h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), onclick: () => d.close('yes') }, action)));
      d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove(); });
      document.body.append(d);
      d.showModal();
    });
  }

  let audio = null;
  function tone(freq, type, duration, gain, delay = 0) {
    const s = Storage.getSettings();
    if (!s.enableSound || !s.volume) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + delay, osc = audio.createOscillator(), g = audio.createGain();
      g.gain.setValueAtTime(gain * s.volume / 100, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(g).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration);
    } catch { /* sound is optional */ }
  }
  const Sounds = {
    pop: () => tone(520, 'sine', 0.12, 0.3),
    correct: () => { tone(660, 'sine', 0.15, 0.3); tone(880, 'sine', 0.2, 0.3, 0.1); },
    wrong: () => tone(220, 'sine', 0.25, 0.25),
    complete: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 'sine', 0.25, 0.3, i * 0.12)),
  };

  function speak(text) {
    if (!Storage.getSettings().enableVoice || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.9;
    u.volume = Storage.getSettings().volume / 100;
    speechSynthesis.speak(u);
  }

  const formatDate = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  /** Research mode shows codes instead of names everywhere on screen. */
  const patientName = p => !p ? 'Unknown' : Storage.getSettings().researchMode ? p.code : p.name;

  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { applyPreferences, stillness, showToast, confirmBox, Sounds, speak, formatDate, patientName, download };
})();

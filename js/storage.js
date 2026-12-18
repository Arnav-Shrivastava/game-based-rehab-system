/**
 * Limbloom - storage.js
 * All localStorage reads and writes.
 */

import { Traces } from './traces.js';

export const SCHEMA_VERSION = 2;
/** Backups made before the rename say 'CogniCare'; they still restore. The stored key names also keep the old prefix on purpose. */
const APP_NAMES = ['Limbloom', 'CogniCare'];

export const Storage = (() => {
  const KEYS = {
    patients: 'cognicare_patients',
    sessions: 'cognicare_sessions',
    settings: 'cognicare_settings',
    theme: 'cognicare_theme',
    active: 'cognicare_active_patient',
    nextCode: 'cognicare_next_code',
    validation: 'cognicare_validation',
  };

  function read(key, fallback) {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    try { return JSON.parse(raw) ?? fallback; }
    catch {
      // Keep damaged data aside instead of letting the next save overwrite it.
      localStorage.setItem(key + '_damaged_' + Date.now(), raw);
      localStorage.removeItem(key);
      return fallback;
    }
  }
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

  /* ---- Patients ---- */
  function nextCode() {
    const list = read(KEYS.patients, []);
    const highest = Math.max(0, ...list.map(p => parseInt((p.code || '').slice(1), 10) || 0));
    const n = Math.max(read(KEYS.nextCode, 1), highest + 1);
    write(KEYS.nextCode, n + 1);
    return 'P' + String(n).padStart(2, '0');
  }
  function getPatients() {
    const list = read(KEYS.patients, []);
    if (list.some(p => !p.code)) {
      for (const p of list) {
        if (!p.code) { p.code = nextCode(); write(KEYS.patients, list); }
      }
    }
    return list;
  }
  const savePatients = list => write(KEYS.patients, list);
  function addPatient(patient) {
    const list = getPatients();
    patient.id = patient.id || generateId();
    patient.code = nextCode();
    patient.createdAt = new Date().toISOString();
    list.push(patient);
    savePatients(list);
    return patient;
  }
  function updatePatient(id, updates) {
    savePatients(getPatients().map(p => p.id === id ? { ...p, ...updates, id, code: p.code } : p));
  }
  function deletePatient(id) {
    savePatients(getPatients().filter(p => p.id !== id));
    saveSessions(getSessions().filter(s => s.patientId !== id));
    Traces.removeForPatient(id).catch(() => {}); // their movement recordings go too
    if (read(KEYS.active, null) === id) localStorage.removeItem(KEYS.active);
  }
  const getPatientById = id => getPatients().find(p => p.id === id) || null;

  const getActivePatient = () => getPatientById(read(KEYS.active, null));
  const setActivePatient = id => id ? write(KEYS.active, id) : localStorage.removeItem(KEYS.active);

  /* ---- Sessions ---- */
  const getSessions = () => read(KEYS.sessions, []);
  const saveSessions = list => write(KEYS.sessions, list);
  function addSession(session) {
    const list = getSessions();
    session.id = generateId();
    session.date = new Date().toISOString();
    list.push(session);
    saveSessions(list);
    return session;
  }
  function updateSession(id, updates) {
    saveSessions(getSessions().map(s => s.id === id ? { ...s, ...updates, id } : s));
  }
  function clearSessions() {
    saveSessions([]);
    Traces.clear().catch(() => {});
  }
  const getSessionsForPatient = id => getSessions().filter(s => s.patientId === id);

  function endSession(d) {
    return addSession({
      patientId: d.patientId,
      gameType: d.gameType || 'therapy',
      level: d.level,
      accuracy: d.accuracy,
      correct: d.correct,
      wrong: d.wrong,
      wrongLog: d.wrongLog || [],
      ...(d.extra || {}),
    });
  }

  /* ---- Settings ---- */
  const DEFAULTS = {
    enableSound: true,
    enableVoice: true,
    volume: 70,
    darkMode: false,
    highContrast: false,
    fontSize: 16,
    showShapes: true,
    askComfort: true,
    recordMovement: true,
    researchMode: false,
    animations: true,
  };
  const getSettings = () => ({ ...DEFAULTS, ...read(KEYS.settings, {}) });
  const saveSettings = s => write(KEYS.settings, s);
  function resetSettings() { write(KEYS.settings, DEFAULTS); return { ...DEFAULTS }; }

  /* ---- Backup ---- */
  function exportAll() {
    return {
      app: 'Limbloom', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
      patients: getPatients(), sessions: getSessions(), settings: getSettings(),
    };
  }
  /** Replaces all data. Throws, changing nothing, if the file is not a valid backup. */
  function importAll(data) {
    const ok = data && APP_NAMES.includes(data.app) && Array.isArray(data.patients) && Array.isArray(data.sessions)
      && data.patients.every(p => p && typeof p.id === 'string' && typeof p.name === 'string')
      && data.sessions.every(s => s && typeof s.patientId === 'string');
    if (!ok) throw new Error('This is not a Limbloom backup file.');
    const before = [KEYS.patients, KEYS.sessions, KEYS.settings].map(k => [k, localStorage.getItem(k)]);
    try {
      savePatients(data.patients);
      saveSessions(data.sessions);
      if (data.settings) saveSettings({ ...DEFAULTS, ...data.settings });
    } catch (e) {
      before.forEach(([k, v]) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
      throw e;
    }
    localStorage.removeItem(KEYS.active);
  }

  /* ---- Validation readings (research only): kept apart from patient sessions, never in the backup file ---- */
  const getValidation = () => { const v = read(KEYS.validation, null); return { participants: v?.participants || {}, trials: v?.trials || [] }; };
  const saveValidation = v => write(KEYS.validation, v);

  function generateId() {
    return 'CC' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  function clearAll() {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
    Traces.clear().catch(() => {});
  }

  return {
    getPatients, savePatients, addPatient, updatePatient, deletePatient, getPatientById,
    getActivePatient, setActivePatient,
    getSessions, addSession, updateSession, endSession, clearSessions, getSessionsForPatient,
    getSettings, saveSettings, resetSettings,
    getValidation, saveValidation,
    exportAll, importAll, clearAll, generateId,
  };
})();

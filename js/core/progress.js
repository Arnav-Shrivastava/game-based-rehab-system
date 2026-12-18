/** Session history logic: labels, automatic difficulty, personal best. No DOM. */
import { gameByType } from '../games/registry.js';

export const DIFFICULTIES = ['easy', 'medium', 'hard'];
const LEGACY = {
  'cognitive-level': 'Colour levels', therapy: 'Colour levels',
  'movement-reach-pop': 'Touch the circles', 'movement-trace-path': 'Follow the line',
  'movement-bilateral-catch': 'Bilateral Bubble Catch', 'balance-weight-shift': 'Weight-Shift Catcher',
  'cognitive-level-8': 'Repeat the pattern', 'cognitive-task-sequence': 'Everyday steps',
};
const isOld = s => !(s.schemaVersion >= 2);

/**
 * Groups sessions that may be compared. Sessions saved before version 2 used
 * different measurements, and mouse and camera tracing differ, so each is kept apart.
 */
export function sessionKey(s) {
  const type = s.gameType || 'therapy';
  if (isOld(s)) return 'old:' + type + (type === 'therapy' || type === 'cognitive-level' ? ':' + s.level : '');
  return type + (s.inputMode === 'touch' ? ':touch' : '') + (s.handInput ? ':camera' : '') + (s.thinkTask ? ':dual' : '') + (s.posture ? ':' + s.posture : '') + (s.taskId ? ':' + s.taskId : '')
    + (s.side && s.side !== 'both' ? ':' + s.side : '') + (s.mode === 'clinical' ? ':clinical' : '');
}
export function sessionLabel(s) {
  const type = s.gameType || 'therapy';
  if (isOld(s)) {
    const name = LEGACY[type] || type;
    return name + (name === 'Colour levels' ? ` ${s.level ?? ''}` : '') + ' (old version)';
  }
  const g = gameByType(type);
  const note = [s.inputMode === 'touch' ? 'touch' : s.handInput ? 'hand over camera' : s.posture || s.taskName || (s.side && s.side !== 'both' ? s.side : ''), s.thinkTask ? 'with thinking task' : '', s.mode === 'clinical' ? 'clinical' : ''].filter(Boolean).join(', ');
  return (g ? g.name : type) + (note ? ` (${note})` : '');
}
export function headline(s) {
  const g = !isOld(s) && gameByType(s.gameType);
  return g ? g.best : { key: 'accuracy', label: 'Accuracy', unit: '%', better: 'high' };
}
export const counted = s => s.completed !== false;

/** Next difficulty for one game from that patient's own sessions (oldest first). */
export function autoDifficulty(sessions) {
  const rec = sessions.filter(s => !isOld(s) && DIFFICULTIES.includes(s.difficulty) && s.mode !== 'clinical'); // fixed-difficulty sessions never steer the automatic level
  if (!rec.length) return 'easy';
  const last = rec[rec.length - 1], i = DIFFICULTIES.indexOf(last.difficulty);
  if (last.endReason === 'too-hard' || last.endReason === 'pain') return DIFFICULTIES[Math.max(0, i - 1)];
  const same = rec.filter(s => counted(s) && s.accuracy != null);
  const recent = same.slice(-2);
  if (counted(last) && last.accuracy != null && last.accuracy < 50) return DIFFICULTIES[Math.max(0, i - 1)];
  if (recent.length === 2 && recent.every(s => s.difficulty === last.difficulty && s.accuracy >= 85)) {
    return DIFFICULTIES[Math.min(2, i + 1)];
  }
  return last.difficulty;
}

/** Compares a finished session with earlier ones of the same kind and difficulty. */
export function personalBest(session, earlier) {
  const b = headline(session), v = session[b.key];
  if (!counted(session) || v == null) return null;
  const past = earlier
    .filter(s => s.id !== session.id && counted(s) && sessionKey(s) === sessionKey(session)
      && s.difficulty === session.difficulty && (s.side ?? null) === (session.side ?? null))
    .map(s => s[b.key]).filter(x => x != null);
  if (!past.length) return { first: true, label: b.label, value: v, unit: b.unit };
  const best = b.better === 'high' ? Math.max(...past) : Math.min(...past);
  return { first: false, isBest: b.better === 'high' ? v > best : v < best, previous: best, label: b.label, value: v, unit: b.unit };
}

export const csvCell = v => {
  if (v == null) return '';
  let t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

/** De-identified CSV: patient code only. No name, notes or diagnosis. */
export function sessionsToCsv(sessions, patients) {
  const code = new Map(patients.map(p => [p.id, p.code]));
  const skip = new Set(['id', 'patientId', 'patientName', 'notes', 'wrongLog', 'date', 'schemaVersion']);
  const rest = [...new Set(sessions.flatMap(s => Object.keys(s)))].filter(k => !skip.has(k));
  const head = ['patientCode', 'date', 'schemaVersion', ...rest];
  const rows = sessions.map(s => [code.get(s.patientId) || 'unknown', s.date, s.schemaVersion ?? 1, ...rest.map(k => s[k])]);
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/** One row per repetition, with the patient code only. */
export function repsToCsv(sessions, patients) {
  const code = new Map(patients.map(p => [p.id, p.code]));
  const rows = sessions.flatMap(s => (Array.isArray(s.reps) ? s.reps : []).map((r, i) => ({ patientCode: code.get(s.patientId) || 'unknown', date: s.date, game: sessionLabel(s), difficulty: s.difficulty, rep: i + 1, ...r })));
  const head = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return [head, ...rows.map(r => head.map(k => r[k]))].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/** Measures compared between reaching with and without a thinking task. */
export const DUAL_MEASURES = [
  ['reactionTime', 'Time to target', ' ms'], ['reachMax', 'Furthest reach', ' shoulder widths'], ['peakSpeedMean', 'Peak hand speed', ' shoulder widths per s'],
  ['sparcMean', 'Smoothness (nearer 0 is smoother)', ''], ['pathRatioMean', 'Path straightness (1 is straight)', ''], ['trunkDispMax', 'Body movement during reach', '\u00B0'], ['accuracy', 'Accuracy', '%'],
];
/**
 * The latest finished touch-the-circles session without the thinking task against the latest one with it, for the same hand and mode.
 * changePct is how much the value changed with the task (positive = larger). Purely descriptive: no judgement, no norms.
 */
export function dualCompare(sessions) {
  const done = sessions.filter(s => s.schemaVersion >= 2 && s.gameType === 'movement-reach-pop' && counted(s));
  const withTask = done.filter(s => s.thinkTask).pop();
  if (!withTask) return null;
  const single = done.filter(s => !s.thinkTask && (s.side ?? null) === (withTask.side ?? null) && (s.mode ?? null) === (withTask.mode ?? null)).pop();
  if (!single) return { single: null, dual: withTask, rows: [] };
  const rows = DUAL_MEASURES.filter(([k]) => single[k] != null && withTask[k] != null).map(([key, label, unit]) => ({
    key, label, unit, single: single[key], dual: withTask[key],
    changePct: single[key] ? Math.round(100 * (withTask[key] - single[key]) / Math.abs(single[key])) : null,
  }));
  return { single, dual: withTask, rows };
}

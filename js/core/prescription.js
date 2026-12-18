/**
 * A therapist's plan for one patient, and the therapist's own clinical scores. Pure functions, no page and no storage.
 * A prescription item is { id, game (registry id), side ('left'|'right'|null), mode ('play'|'clinical'), target (number|null), note }.
 * The target is in the unit of the game's headline measure (for example degrees for an arm raise). Nothing here invents a normal
 * range or a cut-off: a target is whatever the therapist sets, and without one no judgement is made.
 */
import { GAMES, gameById } from '../games/registry.js';
import { counted } from './progress.js';

/** Suggestions only. The therapist may type any scale name. The app never interprets the values. */
export const SCALES = ['Fugl-Meyer (upper limb)', 'Berg Balance Scale', 'Timed Up and Go', 'Action Research Arm Test', 'Barthel Index', 'Goniometer reading', 'Other'];
const clean = (s, n) => String(s ?? '').trim().slice(0, n);

/** Which of a game's options a prescription can fix. */
export function optionsFor(game) {
  const has = k => game.options.find(o => o.key === k);
  return { side: has('side') && has('side').choices.map(([v, t]) => [v, t]).filter(([v]) => v !== 'both' || game.kind === 'assessment' || game.id === 'reach'), clinical: !!has('mode') };
}

/** Validates one item from the form. Returns { ok, item } or { ok: false, error }. */
export function makeItem({ game, side = null, mode = 'play', target = null, note = '' }, id) {
  const g = gameById(game);
  if (!g) return { ok: false, error: 'Choose a game.' };
  const opt = optionsFor(g);
  const t = target === '' || target == null ? null : Number(target);
  if (t != null && (!Number.isFinite(t) || t < 0 || t > 100000)) return { ok: false, error: 'The target must be a number.' };
  return { ok: true, item: { id: id || Math.random().toString(36).slice(2, 10), game, side: opt.side && opt.side.some(([v]) => v === side) ? side : null,
    mode: opt.clinical && mode === 'clinical' ? 'clinical' : 'play', target: t, note: clean(note, 200) } };
}

/** The headline measure for an item, with its label and direction. */
export const headlineOf = item => gameById(item.game)?.best || null;

/**
 * Compares the patient's latest matching session with the target. Matching: same game, same arm (if one is set), same mode.
 * Returns { status: 'none' | 'no-sessions' | 'met' | 'not-yet', last, date }.
 * 'none' = the therapist set no target, so nothing is judged. 'met' = at or past the target in the direction that is better.
 */
export function checkTarget(item, sessions) {
  const g = gameById(item.game);
  if (!g) return { status: 'none' };
  const match = sessions.filter(s => s.schemaVersion >= 2 && s.gameType === g.gameType && counted(s) && s[g.best.key] != null
    && (!item.side || s.side === item.side || s.side === 'both') && ((s.mode === 'clinical') === (item.mode === 'clinical')));
  const last = match[match.length - 1];
  if (!last) return { status: item.target == null ? 'none' : 'no-sessions' };
  if (item.target == null) return { status: 'none', last: last[g.best.key], date: last.date };
  const met = g.best.better === 'low' ? last[g.best.key] <= item.target : last[g.best.key] >= item.target;
  return { status: met ? 'met' : 'not-yet', last: last[g.best.key], date: last.date };
}

/** Writes the prescription's choices into the patient's saved game options, so each game opens as prescribed. */
export function applyToOptions(gameOptions, items) {
  const out = { ...(gameOptions || {}) };
  for (const it of items) {
    const prev = out[it.game] || {};
    out[it.game] = { ...prev, ...(it.side ? { side: it.side } : {}), mode: it.mode };
  }
  return out;
}

/** A clinician score from the form. Returns { ok, score } or { ok: false, error }. */
export function makeScore({ date, scale, value, note = '' }, id) {
  const sc = clean(scale, 60), v = Number(value), d = new Date(date);
  if (!sc) return { ok: false, error: 'Name the scale.' };
  if (value === '' || value == null || !Number.isFinite(v)) return { ok: false, error: 'The value must be a number.' };
  if (Number.isNaN(d.getTime())) return { ok: false, error: 'Choose a date.' };
  return { ok: true, score: { id: id || Math.random().toString(36).slice(2, 10), date: d.toISOString().slice(0, 10), scale: sc, value: v, note: clean(note, 300) } };
}

/** All scores of one scale, oldest first. */
export const scoresOf = (scores, scale) => [...(scores || [])].filter(s => s.scale === scale).sort((a, b) => a.date.localeCompare(b.date));
/** Scale names in use, in the order first recorded. */
export const scaleNames = scores => [...new Set([...(scores || [])].sort((a, b) => a.date.localeCompare(b.date)).map(s => s.scale))];

export { GAMES };

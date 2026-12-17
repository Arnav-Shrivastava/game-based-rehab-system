/**
 * Movement recordings live in IndexedDB (browser storage with room for large data),
 * keyed by session id. The small per-session summary stays in localStorage as before.
 * Every call quietly does nothing where IndexedDB does not exist (for example in tests).
 */
import { traceToJson, traceFromJson } from './core/recorder.js';

const DB = 'cognicare_traces', STORE = 'traces';
const has = () => typeof indexedDB !== 'undefined';
let opened = null;

function open() {
  return opened ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'sessionId' }).createIndex('patientId', 'patientId');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { opened = null; reject(r.error); };
  });
}

/** Runs fn(store) in one transaction; resolves with the request's result when it finishes. */
async function run(mode, fn) {
  if (!has()) return null;
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req && 'result' in req ? req.result : null);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export const Traces = {
  put: trace => run('readwrite', s => s.put(trace)),
  get: id => run('readonly', s => s.get(id)).then(r => r || null),
  remove: id => run('readwrite', s => s.delete(id)),
  clear: () => run('readwrite', s => s.clear()),
  count: () => run('readonly', s => s.count()).then(n => n ?? 0),
  removeForPatient: pid => run('readwrite', s => {
    const keys = s.index('patientId').getAllKeys(IDBKeyRange.only(pid));
    keys.onsuccess = () => keys.result.forEach(k => s.delete(k));
    return keys;
  }),
  /** All recordings as plain JSON, for a file the therapist can keep. */
  async exportAll() {
    const all = await run('readonly', s => s.getAll());
    return { app: 'CogniCare', kind: 'movement-recordings', exportedAt: new Date().toISOString(), traces: (all || []).map(traceToJson) };
  },
  /** Adds recordings from a file (same session id replaces). Returns how many were read. */
  async importAll(data) {
    if (!data || data.kind !== 'movement-recordings' || !Array.isArray(data.traces)) throw new Error('This is not a CogniCare movement recordings file.');
    const list = data.traces.map(traceFromJson);
    for (const t of list) await Traces.put(t);
    return list.length;
  },
};

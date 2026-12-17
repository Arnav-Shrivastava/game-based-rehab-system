/**
 * Records body positions (never video) while a game is played, in a compact form.
 * One frame = game-clock time + 15 body points. Positions are stored as 16-bit integers of
 * the picture size, which is far smaller than a pixel. Pure code: no DOM, no storage.
 */
export const JOINTS = ['nose', 'lsh', 'rsh', 'lel', 'rel', 'lwr', 'rwr', 'lidx', 'ridx', 'lhip', 'rhip', 'lkn', 'rkn', 'lan', 'ran'];
const LO = -0.25, SPAN = 1.5;                       // points may sit a little outside the picture
const enc = u => Math.max(0, Math.min(65535, Math.round((u - LO) / SPAN * 65535)));
const dec = q => q / 65535 * SPAN + LO;
const MAX_FRAMES = 60000;                           // about 30 minutes at 30 frames per second

export class Recorder {
  constructor() { this.t = []; this.xy = []; this.v = []; this.w = []; this.markers = []; this.size = null; this.last = null; this.world = true; }

  /** t: game-clock ms. sample: the tracker's sample. Repeats of the same sample are ignored. */
  add(t, sample) {
    if (!sample?.pose || sample.t === this.last || this.t.length >= MAX_FRAMES) return;
    this.last = sample.t;
    this.size ||= { w: sample.w, h: sample.h };
    this.t.push(t);
    for (const k of JOINTS) {
      const p = sample.pose[k];
      this.xy.push(enc(p.x / this.size.w), enc(p.y / this.size.h));
      this.v.push(Math.round(Math.max(0, Math.min(1, p.v)) * 255));
      const q = sample.world?.[k];
      if (!q) this.world = false;
      this.w.push(q ? Math.round(q.x * 1e4) : 0, q ? Math.round(q.y * 1e4) : 0, q ? Math.round(q.z * 1e4) : 0);
    }
  }
  mark(t, type, data) { this.markers.push({ t: Math.round(t), type, data: data ?? null }); }
  get length() { return this.t.length; }

  finish(meta = {}) {
    return {
      version: 1, meta: { ...meta, w: this.size?.w ?? null, h: this.size?.h ?? null, joints: JOINTS, hasWorld: this.world && this.t.length > 0 },
      markers: this.markers, n: this.t.length,
      T: Float32Array.from(this.t), XY: Uint16Array.from(this.xy), V: Uint8Array.from(this.v),
      W: this.world ? Int16Array.from(this.w) : null,
    };
  }
}

/** Frames in the shape the measurement code uses: { t, pose: { lsh: {x, y, v}, ... } }, pixels. */
export function decodeFrames(trace, { world = false } = {}) {
  const { w, h, joints } = trace.meta, J = joints.length, out = [];
  for (let i = 0; i < trace.n; i++) {
    const pose = {};
    joints.forEach((k, j) => { pose[k] = { x: dec(trace.XY[(i * J + j) * 2]) * w, y: dec(trace.XY[(i * J + j) * 2 + 1]) * h, v: trace.V[i * J + j] / 255 }; });
    const f = { t: trace.T[i], pose };
    if (world && trace.W) {
      f.world = {};
      joints.forEach((k, j) => { f.world[k] = { x: trace.W[(i * J + j) * 3] / 1e4, y: trace.W[(i * J + j) * 3 + 1] / 1e4, z: trace.W[(i * J + j) * 3 + 2] / 1e4 }; });
    }
    out.push(f);
  }
  return out;
}

/* ---- Plain-JSON form, for files ---- */
const toB64 = arr => {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (text, Type) => {
  const s = atob(text), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Type(b.buffer);
};
export function traceToJson(trace) {
  return { ...trace, T: toB64(trace.T), XY: toB64(trace.XY), V: toB64(trace.V), W: trace.W ? toB64(trace.W) : null };
}
export function traceFromJson(o) {
  if (!o || o.version !== 1 || typeof o.sessionId !== 'string' || !o.meta || !Number.isInteger(o.n) || o.n < 0) throw new Error('This is not a movement recording.');
  const J = o.meta.joints?.length;
  const t = { ...o, T: fromB64(o.T, Float32Array), XY: fromB64(o.XY, Uint16Array), V: fromB64(o.V, Uint8Array), W: o.W ? fromB64(o.W, Int16Array) : null };
  if (!J || t.T.length !== o.n || t.XY.length !== o.n * J * 2 || t.V.length !== o.n * J) throw new Error('This movement recording is damaged.');
  return t;
}

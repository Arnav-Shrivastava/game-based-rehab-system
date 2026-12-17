/**
 * Camera + MediaPipe Tasks Vision (hand or body). Everything loads from /vendor.
 * Left/right are the person's own sides: the camera image is passed in unmirrored.
 */
const BASE = new URL('../../vendor/mediapipe/', import.meta.url).href;
const FILES = { wasmLoaderPath: BASE + 'wasm/vision_wasm_internal.js', wasmBinaryPath: BASE + 'wasm/vision_wasm_internal.wasm' };
export const POSE = { nose: 0, lsh: 11, rsh: 12, lel: 13, rel: 14, lwr: 15, rwr: 16, lidx: 19, ridx: 20, lhip: 23, rhip: 24, lkn: 25, rkn: 26, lan: 27, ran: 28 };

/** Maps MediaPipe landmarks (0-1) to our named points in camera pixels. `world` (metres, hip-centred) is optional. */
export function poseFromLandmarks(marks, w, h, world) {
  const out = { pose: {}, world: null };
  for (const k in POSE) {
    const l = marks[POSE[k]];
    out.pose[k] = { x: l.x * w, y: l.y * h, v: l.visibility ?? 1 };
  }
  if (world) {
    out.world = {};
    for (const k in POSE) { const l = world[POSE[k]]; out.world[k] = { x: l.x, y: l.y, z: l.z, v: l.visibility ?? 1 }; }
  }
  return out;
}

export class TrackerError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const CAMERA_ERRORS = {
  NotAllowedError: ['denied', 'Camera permission was refused. Allow the camera in the browser, then try again.'],
  NotFoundError: ['nocamera', 'No camera was found. Connect a webcam, then try again.'],
  NotReadableError: ['busy', 'The camera is being used by another app. Close it, then try again.'],
};

export class Tracker {
  constructor(video) { this.video = video; this.latest = null; this.brightness = null; this.onSample = null; this.fps = null; }

  async start(mode) {
    this.mode = mode;
    this.stopped = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new TrackerError('insecure', 'The camera only works on https:// or localhost.');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
      });
    } catch (e) {
      throw new TrackerError(...(CAMERA_ERRORS[e.name] || ['camera', 'The camera could not be started: ' + e.message]));
    }
    this.video.srcObject = this.stream;
    this.video.muted = true;
    this.video.playsInline = true;
    try {
      await this.video.play();
      this.task = await this.#createTask(mode);
    } catch (e) {
      this.stop();
      throw new TrackerError('model', 'Movement tracking could not be loaded: ' + e.message);
    }
    if (this.stopped) { this.task.close(); return; }
    this.#loop();
  }

  async #createTask(mode) {
    const v = await import(BASE + 'vision_bundle.mjs');
    const make = delegate => {
      const baseOptions = { modelAssetPath: BASE + 'models/' + (mode === 'hand' ? 'hand_landmarker.task' : 'pose_landmarker_full.task'), delegate };
      return mode === 'hand'
        ? v.HandLandmarker.createFromOptions(FILES, { baseOptions, runningMode: 'VIDEO', numHands: 1 })
        : v.PoseLandmarker.createFromOptions(FILES, { baseOptions, runningMode: 'VIDEO', numPoses: 1 });
    };
    try { return await make('GPU'); } catch { return make('CPU'); }
  }

  #loop = () => {
    if (this.stopped) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastTime) {
      this.lastTime = v.currentTime;
      const t = performance.now();
      if (this.lastDetect != null && t > this.lastDetect) {
        const f = 1000 / (t - this.lastDetect);
        this.fps = this.fps == null ? f : this.fps * 0.9 + f * 0.1; // smoothed frames per second the tracker really delivers
      }
      this.lastDetect = t;
      try {
        this.latest = this.#read(this.task.detectForVideo(v, t), t);
        this.onSample?.(this.latest);
      } catch (e) { console.warn('Tracking frame skipped', e); }
      if (t - (this.lastBright || 0) > 500) { this.lastBright = t; this.#measureBrightness(); }
    }
    this.raf = requestAnimationFrame(this.#loop);
  };

  #read(result, t) {
    const w = this.video.videoWidth, h = this.video.videoHeight;
    const px = l => ({ x: l.x * w, y: l.y * h, v: l.visibility ?? 1 });
    const s = { t, w, h, pose: null, hand: null };
    const marks = result.landmarks?.[0];
    if (!marks) return s;
    if (this.mode === 'hand') {
      const p = marks.map(px);
      s.hand = {
        side: result.handedness?.[0]?.[0]?.categoryName === 'Left' ? 'left' : 'right',
        tip: p[8], thumb: p[4], palm: Math.hypot(p[0].x - p[9].x, p[0].y - p[9].y),
      };
    } else {
      const m = poseFromLandmarks(marks, w, h, result.worldLandmarks?.[0]);
      s.pose = m.pose;
      s.world = m.world;
    }
    return s;
  }

  #measureBrightness() {
    const c = this.sampleCanvas ||= Object.assign(document.createElement('canvas'), { width: 32, height: 24 });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(this.video, 0, 0, 32, 24);
    const d = g.getImageData(0, 0, 32, 24).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    this.brightness = sum / (d.length / 4);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
    this.task?.close();
    this.task = null;
    this.latest = null;
    this.lastDetect = null;
  }
}

/** Points below this confidence are treated as not visible. */
export const VISIBLE = 0.5;
export const seen = (pose, ...keys) => !!pose && keys.every(k => pose[k].v >= VISIBLE);

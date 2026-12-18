/**
 * Test helper, not part of the app. Replaces the camera tracker with a simulated person so the real
 * game flow (camera check, calibration, play, save) can be run in a browser without a webcam.
 * The scenario is chosen with window.__scenario: 'raise' (right arm raised sideways, 5 s cycles), 'reach' (right hand sweeping) or 'validate' (an arm held at a set angle), 'elbow', 'paddle' (elbow bending) or 'sts' (sit-to-stand, started by setting window.__stsGo). In hand mode the fingertip is at window.__handScreen.
 */
import { Tracker, POSE } from '../../js/games/tracker.js';

const W = 640, H = 480;
const P = (x, y) => ({ x, y, v: 1 });
const paddle = { flex: 0, want: 0, t: 0 }, ahead = { u: 0, t: 0 };
const mj = t => { t = Math.min(1, Math.max(0, t)); return 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5; };

/** Arm angle (degrees from the trunk) at time t seconds, in a 5 s cycle: up, hold, down, rest. */
export function raiseAngle(t) {
  const c = t % 5;
  if (c < 1.5) return 100 * mj(c / 1.5);
  if (c < 3) return 100;
  if (c < 4.5) return 100 * (1 - mj((c - 3) / 1.5));
  return 0;
}

export function skeleton(t, scenario = window.__scenario || 'raise') {
  const sh = { l: P(400, 200), r: P(240, 200) }, hip = { l: P(400, 400), r: P(240, 400) };
  const pose = { nose: P(320, 120), lsh: sh.l, rsh: sh.r, lhip: hip.l, rhip: hip.r,
    lel: P(400, 310), lwr: P(400, 410), lidx: P(400, 425), lkn: P(400, 520), rkn: P(240, 520), lan: P(400, 600), ran: P(240, 600) };
  let wrist;
  if (scenario === 'reachfwd') {
    // side-on, right arm straight out in front; reaches 60 px (0.3 trunk lengths) further while the screen says "Reach forward as far"
    const want = /Reach forward as far/.test(document.getElementById('say')?.textContent || '') && document.getElementById('overlay')?.hidden ? 1 : 0;
    ahead.u += (want - ahead.u) * (1 - Math.exp(-Math.max(0, t - ahead.t) / 0.25)); ahead.t = t;
    const x = 280, y = 200, wx = x + 200 + 60 * ahead.u;
    for (const k of ['lsh', 'rsh']) pose[k] = P(x, y);
    for (const k of ['lhip', 'rhip']) pose[k] = P(x, y + 200);
    pose.rel = P((x + wx) / 2, y); pose.rwr = P(wx, y); pose.ridx = P(wx + 12, y);
    return pose;
  } else if (scenario === 'reach') {
    const a = (-20 + 55 * Math.sin(1.1 * t)) * Math.PI / 180, R = 140 + 50 * Math.sin(0.7 * t);
    wrist = P(sh.r.x - R * Math.cos(a), sh.r.y + R * Math.sin(a));
    pose.rel = P((sh.r.x + wrist.x) / 2, (sh.r.y + wrist.y) / 2 + 10);
  } else if (scenario === 'elbow' || scenario === 'paddle') {
    // elbow bend of the right arm, upper arm by the side. 'elbow': up, hold, down, rest (like 'raise').
    // 'paddle': the simulated person follows the cue on the screen (Bend / Straighten) with a short delay.
    let flex;
    if (scenario === 'elbow') flex = raiseAngle(t);
    else {
      const txt = (document.getElementById('say')?.textContent || '') + ' ' + (document.getElementById('overlay')?.innerText || '');
      const want = /Straighten|hang straight/.test(txt) ? 0 : /Bend/.test(txt) ? 100 : paddle.want;
      paddle.flex += (want - paddle.flex) * (1 - Math.exp(-Math.max(0, t - paddle.t) / 0.25)); paddle.want = want; paddle.t = t; flex = paddle.flex;
    }
    const d = -flex * Math.PI / 180;
    pose.rel = P(sh.r.x, sh.r.y + 110);
    wrist = P(pose.rel.x - 100 * Math.sin(d), pose.rel.y + 100 * Math.cos(d));
  } else if (scenario === 'validate') {
    // the validation page: one arm held at window.__fakeArm degrees (plus window.__fakeFlex of elbow bend); window.__fakeWobble shakes it
    const arm = (window.__fakeArm ?? 0) + (window.__fakeWobble ? 15 * Math.sin(t * 8) : 0), flex = window.__fakeFlex ?? 0, mine = window.__fakeSide || 'right', RAD = Math.PI / 180;
    for (const [c, sgn] of [['l', 1], ['r', -1]]) {
      const th = (c === mine[0] ? arm : 0) * RAD, d = th - (c === mine[0] ? flex : 0) * RAD, s = sh[c];
      const el = P(s.x + sgn * 110 * Math.sin(th), s.y + 110 * Math.cos(th)), wr = P(el.x + sgn * 100 * Math.sin(d), el.y + 100 * Math.cos(d));
      Object.assign(pose, { [c + 'el']: el, [c + 'wr']: wr, [c + 'idx']: P(wr.x + sgn * 8, wr.y) });
    }
    return pose;
  } else {
    const th = raiseAngle(t) * Math.PI / 180;
    pose.rel = P(sh.r.x - 110 * Math.sin(th), sh.r.y + 110 * Math.cos(th));
    wrist = P(pose.rel.x - 100 * Math.sin(th), pose.rel.y + 100 * Math.cos(th));
  }
  pose.rwr = wrist;
  pose.ridx = P(wrist.x - 8, wrist.y);
  if (scenario === 'sts') {
    // sit-to-stand: seated until window.__stsGo (a performance.now time) is set, then a stand every 3.5 s. The whole body rises 0.9 trunk lengths (trunk = 200).
    const go = window.__stsGo, c = go == null ? 0 : ((performance.now() - go) / 1000) % 3.5;
    const u = c < 1 ? 0 : c < 1.8 ? mj((c - 1) / 0.8) : c < 2.5 ? 1 : c < 3.3 ? 1 - mj((c - 2.5) / 0.8) : 0;
    for (const k of Object.keys(pose)) pose[k] = { ...pose[k], y: pose[k].y - 180 * u };
  }
  return pose;
}

Tracker.prototype.start = async function start(mode) {
  this.mode = mode;
  this.stopped = false;
  this.brightness = 120;
  this.fps = 30;
  const t0 = performance.now();
  this.timer = setInterval(() => {
    const now = performance.now();
    if (mode === 'hand') {
      // a hand whose fingertip is wherever the test puts it on the screen (window.__handScreen = {x, y}, relative to the stage)
      const at = window.__handScreen, r = document.getElementById('stage').getBoundingClientRect();
      const k = Math.max(r.width / W, r.height / H), ox = (r.width - W * k) / 2, oy = (r.height - H * k) / 2;
      const tip = at ? { x: (r.width - at.x - ox) / k, y: (at.y - oy) / k, v: 1 } : null;
      const gap = window.__gap ?? 20 / 90; // thumb to finger, in palm lengths
      this.latest = { t: now, w: W, h: H, pose: null, world: null, hand: tip ? { side: 'right', tip, thumb: { ...tip, x: tip.x + gap * 90 }, palm: 90 } : null };
    } else this.latest = { t: now, w: W, h: H, pose: skeleton((now - t0) / 1000), world: null, hand: null };
    this.onSample?.(this.latest);
  }, 1000 / 30);
};
const realStop = Tracker.prototype.stop;
Tracker.prototype.stop = function stop() { clearInterval(this.timer); this.stopped = true; this.latest = null; if (this.video) this.video.srcObject = null; };
void realStop; void POSE;

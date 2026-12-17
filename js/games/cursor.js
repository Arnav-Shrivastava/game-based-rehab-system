/**
 * Hand cursor for the thinking games: the tracked fingertip moves a ring on the screen, and holding it over a button for a
 * moment presses that button. Lets the same games be played by reaching toward the camera, so the reach is recorded too.
 * The games themselves are unchanged: they only ever see an ordinary click.
 */
import { DwellSelector } from '../core/holds.js';

const SMOOTH = 0.45; // share of the new position taken each frame; steadies tracker jitter

export class HandCursor {
  constructor({ stage, dwellMs = 1200 }) {
    this.stage = stage;
    this.sel = new DwellSelector(dwellMs);
    this.pos = null;
    this.presses = 0;
    this.reachTimes = [];
  }

  /** One frame. `hand` is the tracker's hand sample (or null), `view` the camera-to-screen mapping, `g` the canvas context. */
  frame(dt, hand, view, g) {
    if (hand && view) {
      const p = view.map(hand.tip);
      this.pos = this.pos ? { x: this.pos.x + (p.x - this.pos.x) * SMOOTH, y: this.pos.y + (p.y - this.pos.y) * SMOOTH } : p;
    } else this.pos = null;
    let target = null;
    if (this.pos) {
      const r = this.stage.getBoundingClientRect();
      target = document.elementFromPoint(r.left + this.pos.x, r.top + this.pos.y)?.closest('#layer button:not([disabled])') || null;
    }
    if (this.sel.step(target, dt) && this.sel.blocked?.isConnected) {
      this.presses++;
      this.sel.blocked.click();
    }
    if (this.pos) this.draw(g, !!target);
  }

  draw(g, over) {
    const { x, y } = this.pos, p = this.sel.progress;
    g.save();
    g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.95)'; g.fillStyle = over ? 'rgba(20,120,110,.35)' : 'rgba(20,120,110,.18)';
    g.beginPath(); g.arc(x, y, 26, 0, Math.PI * 2); g.fill(); g.stroke();
    if (p > 0) { g.lineWidth = 8; g.strokeStyle = '#0d9488'; g.beginPath(); g.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); g.stroke(); }
    g.restore();
  }
}

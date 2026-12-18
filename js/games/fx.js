/**
 * A short green ring where something went right.
 * Decoration only: it never changes where targets are, how big they are or how long they last, and it takes no input.
 * Assessments get none, and neither does a screen with animations off (or reduced motion).
 */
export class Fx {
  constructor({ still = false } = {}) { this.still = still; this.rings = []; }

  burst(x, y) { if (!this.still) this.rings.push({ x, y, age: 0 }); }

  frame(dt, g) {
    this.rings = this.rings.filter(r => (r.age += dt) < 0.45);
    for (const r of this.rings) {
      g.save();
      g.globalAlpha = 1 - r.age / 0.45;
      g.beginPath(); g.arc(r.x, r.y, 30 + r.age * 160, 0, 7);
      g.lineWidth = 7; g.strokeStyle = '#3fbf7f'; g.stroke();
      g.restore();
    }
  }
}

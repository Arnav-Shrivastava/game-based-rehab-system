/**
 * The look of the play screen: the world behind the game, Pip reacting in the corner, and petals where something went right.
 * Decoration only. It never changes where targets are, how big they are or how long they last, and it takes no input.
 * Assessments get none of it. With animations off (or reduced motion) the scenery stays still and there are no petals.
 */
import { h } from '../dom.js';
import { url, pipSvg, WORLDS, cloudSvg, sunSvg } from '../art.js';

const PETALS = ['#f6c945', '#e06a7a', '#8fcf7a', '#7fa8e8', '#fff'];
const WORDS = ['Lovely!', 'Nice!', 'Yes!', 'Well done!'];

export class Fx {
  constructor(stage, worldId, { camera = false, still = false } = {}) {
    this.still = still;
    this.world = WORLDS[worldId];
    this.parts = [];
    this.words = 0;
    this.pip = h('img', { class: 'fx-pip', src: url(pipSvg('hi')), alt: '' });
    this.el = h('div', { class: 'scenery' + (camera ? ' over-camera' : ''), 'aria-hidden': 'true', style: camera ? {} : { background: this.world.sky } },
      camera ? null : [h('img', { class: 'fx-sun', src: url(sunSvg), alt: '' }), h('img', { class: 'fx-cloud', src: url(cloudSvg), alt: '' })],
      h('img', { class: 'fx-ground', src: url(this.world.ground), alt: '' }),
      this.pip);
    stage.insertBefore(this.el, stage.querySelector('canvas'));
  }

  mood(name, ms = 900) {
    clearTimeout(this.timer);
    this.pip.src = url(pipSvg(name));
    this.pip.classList.toggle('hop', name === 'cheer' && !this.still);
    if (name !== 'hi') this.timer = setTimeout(() => this.mood('hi'), ms);
  }
  cheer() { this.mood('cheer'); }
  /** A miss is never shown as failure: Pip just waits with you. */
  soft() { this.mood('wait'); }

  /** Petals at a point on the game canvas, with a kind word now and then. */
  burst(x, y) {
    this.cheer();
    if (this.still) return;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, v = 90 + (i * 53) % 110;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, age: 0, color: PETALS[i % PETALS.length], spin: a });
    }
    if (this.words++ % 3 === 0) this.parts.push({ x, y: y - 30, vx: 0, vy: -45, age: 0, text: WORDS[(this.words / 3 | 0) % WORDS.length] });
  }

  frame(dt, g) {
    this.parts = this.parts.filter(p => (p.age += dt) < (p.text ? 1 : 0.7));
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      g.save();
      g.globalAlpha = 1 - p.age / (p.text ? 1 : 0.7);
      g.translate(p.x, p.y);
      if (p.text) {
        g.font = '800 30px Inter, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.lineJoin = 'round';
        g.strokeStyle = '#1f1d1a'; g.strokeText(p.text, 0, 0); g.fillStyle = '#fff'; g.fillText(p.text, 0, 0);
      } else {
        p.vy += 220 * dt; p.spin += 5 * dt;
        g.rotate(p.spin);
        g.beginPath(); g.ellipse(0, 0, 9, 5, 0, 0, 7); g.fillStyle = p.color; g.fill();
        g.lineWidth = 2; g.strokeStyle = '#1f1d1a'; g.stroke();
      }
      g.restore();
    }
  }

  remove() { clearTimeout(this.timer); this.el.remove(); }
}

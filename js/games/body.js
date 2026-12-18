/** Shared helpers for the body-tracking games. */
import { dist } from '../core/metrics.js';
import { seen } from './tracker.js';

export const RADIUS = { small: 0.05, medium: 0.07, large: 0.095 }; // of screen height
export const PACE = { slow: 1.4, normal: 1, fast: 0.75 };
export const SIDES = { left: 'l', right: 'r' };

/** Best visible point for a hand, in camera pixels. */
export function handPoint(pose, side) {
  const c = SIDES[side];
  if (seen(pose, c + 'idx')) return pose[c + 'idx'];
  return seen(pose, c + 'wr') ? pose[c + 'wr'] : null;
}

/**
 * A target within reach of one shoulder, in screen coordinates.
 * maxReach is in shoulder widths; the person's left is on the left of the mirrored screen.
 */
export function reachableSpot(ctx, side, maxReach, r) {
  const rand = ctx.rand || Math.random, { w, h } = ctx.size, p = ctx.sample?.pose, v = ctx.view, m = r + 12, top = r + 140; // below the instruction banner
  const inside = q => ({ x: Math.min(w - m, Math.max(m, q.x)), y: Math.min(h - m, Math.max(top, q.y)) });
  const out = side === 'left' ? -1 : 1;
  if (!seen(p, 'lsh', 'rsh')) {
    return inside({ x: w / 2 + out * w * (0.1 + rand() * 0.3), y: h * (0.2 + rand() * 0.5) });
  }
  const sh = v.map(p[SIDES[side] + 'sh']), sw = dist(p.lsh, p.rsh) * v.scale;
  const a = (-75 + rand() * 110) * Math.PI / 180; // above the shoulder down to just below it
  const d = sw * (0.6 + rand() * (maxReach - 0.6));
  return inside({ x: sh.x + out * Math.cos(a) * d, y: sh.y + Math.sin(a) * d });
}

/** A round fruit with a stalk and leaf, in the target's colour. The circle is exactly radius r, which is what counts as a touch. */
export function drawBubble(g, x, y, r, color, life = 1) {
  g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#1f1d1a'; g.stroke();
  g.beginPath(); g.arc(x, y, r * 0.72, Math.PI * 1.08, Math.PI * 1.42); g.lineWidth = Math.max(3, r * 0.14); g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
  g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x - r * 0.04, y - r * 1.2, x + r * 0.08, y - r * 1.32); g.lineWidth = 4; g.strokeStyle = '#1f1d1a'; g.stroke();
  g.beginPath(); g.ellipse(x + r * 0.34, y - r * 1.16, r * 0.27, r * 0.14, -0.5, 0, 7); g.fillStyle = '#8fcf7a'; g.fill(); g.lineWidth = 3; g.stroke();
  if (life < 1) {
    g.beginPath();
    g.arc(x, y, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.max(0, life) * 2 * Math.PI);
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.stroke();
  }
}

export function drawHand(g, p, color = '#ffd166') {
  g.beginPath();
  g.arc(p.x, p.y, 18, 0, 7);
  g.lineWidth = 6;
  g.strokeStyle = '#10302f';
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = color;
  g.stroke();
  g.beginPath();
  g.arc(p.x, p.y, 5, 0, 7);
  g.fillStyle = color;
  g.fill();
}

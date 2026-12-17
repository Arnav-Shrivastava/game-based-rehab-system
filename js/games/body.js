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

export function drawBubble(g, x, y, r, color, life = 1) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = color;
  g.globalAlpha = 0.9;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 4;
  g.strokeStyle = '#fff';
  g.stroke();
  g.beginPath();
  g.arc(x - r * 0.3, y - r * 0.35, r * 0.22, 0, 7);
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.fill();
  if (life < 1) {
    g.beginPath();
    g.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.max(0, life) * 2 * Math.PI);
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(255,255,255,.9)';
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

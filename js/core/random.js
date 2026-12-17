/** Seeded random numbers, so a clinical-mode session shows the same targets every time. */

/** A number from a text, the same every time. */
export const hashSeed = s => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7);

/** A function returning numbers in [0, 1), the same sequence for the same seed (mulberry32). */
export function seeded(seed) {
  let a = typeof seed === 'number' ? seed : hashSeed(seed);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

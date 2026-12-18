import test from 'node:test';
import assert from 'node:assert/strict';
import { gapOf, thresholds, Pinch, tapSummary } from '../js/core/hand-measures.js';

const hand = g => ({ tip: { x: 100 + g * 80, y: 100 }, thumb: { x: 100, y: 100 }, palm: 80 });

test('the gap is measured in palm lengths, so distance from the camera does not matter', () => {
  assert.equal(gapOf(hand(0.5)), 0.5);
  const near = { tip: { x: 200, y: 0 }, thumb: { x: 0, y: 0 }, palm: 200 };
  assert.equal(gapOf(near), 1);
  assert.equal(gapOf(null), null);
});

test('one close and open is one pinch, and jitter at the edge does not add more', () => {
  const p = new Pinch(thresholds(0.1, 1.1)); // on at 0.4, off at 0.65
  const events = [1, 0.8, 0.45, 0.39, 0.42, 0.38, 0.41, 0.6, 0.7, 0.3].map(g => p.add(g)).filter(Boolean);
  assert.deepEqual(events, ['pinch', 'release', 'pinch']);
});

test('a hand that appears already closed does not count, and losing the hand changes nothing', () => {
  const p = new Pinch(thresholds(0.1, 1.1));
  assert.equal(p.add(0.1), null);
  assert.equal(p.add(1), null);
  assert.equal(p.add(null), null);
  assert.equal(p.add(0.1), 'pinch');
});

test('a hand that cannot close fully gets its own thresholds', () => {
  const t = thresholds(0.5, 1.1);
  assert.ok(t.on > 0.5 && t.off > t.on && t.off < 1.1);
});

test('tapping: rate, size, rhythm and the change in size from start to end', () => {
  const taps = [], samples = [];
  for (let i = 0; i <= 12; i++) {
    const t = i * 500;
    taps.push(t);
    const open = i < 6 ? 1.2 : 0.6; // openings shrink half way
    samples.push({ t: t + 250, gap: open }, { t: t + 500, gap: 0.1 });
  }
  const s = tapSummary(samples, taps);
  assert.equal(s.tapCount, 13);
  assert.equal(s.tapRate, 2);
  assert.equal(s.tapRhythmCv, 0);
  assert.equal(s.tapAmp, 0.9);
  assert.equal(s.tapAmpChangePct, -50);
});

test('tapping: too few taps give no numbers rather than zeros', () => {
  assert.deepEqual(tapSummary([], [0, 500]), { tapCount: 2, tapRate: null, tapAmp: null, tapRhythmCv: null, tapAmpChangePct: null });
});

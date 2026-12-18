/**
 * What each exercise works and what it records, written for the therapist.
 * `records` lists only values the game really saves (keys of FIELDS in registry.js, or accuracy), each with how to read it.
 * No normal values and no clinical interpretation: the measures are not yet checked against a reference instrument.
 */

/** Measured from the movement recording, for the three games that mark repetitions. */
const MOVEMENT = [
  ['romMean', 'Average shoulder movement in each repetition, in degrees.'],
  ['moveTimeMean', 'Average time one movement takes.'],
  ['peakSpeedMean', 'Fastest hand speed in a movement, averaged.'],
  ['sparcMean', 'How smooth the movement was. Nearer 0 is smoother.'],
  ['velPeaksMean', 'Speed bursts in one movement. 1 is one smooth motion; more means stop-and-go.'],
  ['pathRatioMean', 'Path the hand took against a straight line. 1 is straight.'],
  ['trunkDispMax', 'Most the body moved while reaching: a sign of leaning to help the arm.'],
  ['fatigueRomPct', 'Change in range from the first to the last third. A minus sign means it shrank.'],
  ['fatigueSpeedPct', 'Change in speed from the first to the last third.'],
  ['romSymmetry', 'Left range against right, when both arms were used.'],
];

const ACCURACY = 'Share of targets done correctly.';
const HOLDS = [
  ['romMax', 'Largest angle held still.'],
  ['romMean', 'Average of the held angles.'],
  ['holdSd', 'Wobble while holding. Smaller is steadier.'],
  ['romSymmetry', 'Left against right, when both arms are tested.'],
];
const STS = [
  ['stsTime', 'Time for all the stands asked, from first leaving the seat.'],
  ['stsRepMean', 'Average time for one stand.'],
  ['stsSlowingPct', 'Last stand against the first. A plus sign means slowing down.'],
];
const CHOICE = [['accuracy', 'Share of correct touches.'], ['reactionTime', 'Average time for each correct touch.']];

export const INFO = {
  reach: {
    short: 'reach distance, time to touch, elbow angle, body lean, smoothness',
    works: 'Shoulder and elbow', setup: 'Facing the camera, head to hips in view.',
    records: [['accuracy', ACCURACY], ['reachMax', 'Furthest the hand got from its shoulder, in shoulder widths.'], ['reachMaxLeft', 'The same, left hand.'], ['reachMaxRight', 'The same, right hand.'],
      ['reactionTime', 'Time from a circle appearing to touching it.'], ['elbowAtTouch', 'Elbow angle when touching: higher means a straighter arm.'], ['trunkLeanMax', 'Body lean used while reaching.'],
      ['hitsLeft', 'Circles touched with the left hand.'], ['hitsRight', 'Circles touched with the right hand.'], ['thinkErrors', 'With the thinking task on: wrong colour touched.']],
    movement: true,
  },
  raise: {
    short: 'how high, time per raise, body lean, smoothness',
    works: 'Shoulder, raising to the side', setup: 'Facing the camera, arms and hips in view.',
    records: [['accuracy', 'Share of raises that reached the circle and held.'], ['peakAngle', 'Highest raise in the session, in degrees.'], ['meanPeakAngle', 'Average top of each raise.'],
      ['repTime', 'Average time for one raise.'], ['trunkLeanMax', 'Body lean used to get the arm up.']],
    movement: true,
  },
  bilateral: {
    short: 'timing gap between hands, time to touch, smoothness',
    works: 'Both arms together', setup: 'Facing the camera, both hands in view.',
    records: [['accuracy', ACCURACY], ['avgSyncDelay', 'Gap between the two hands arriving. Smaller means better timing together.'], ['reactionTime', 'Time until both circles are touched.']],
    movement: true,
  },
  shelf: {
    short: 'how high, time per raise',
    works: 'Shoulder, raising to the front', setup: 'Side-on, the tested arm nearest the camera.',
    records: [['accuracy', 'Share of raises that reached the target and held.'], ['peakAngle', 'Highest raise, in degrees.'], ['meanPeakAngle', 'Average top of each raise.'], ['repTime', 'Average time for one raise.']],
  },
  paddle: {
    short: 'elbow bend, time per cycle, how even the rhythm is',
    works: 'Elbow bending and straightening', setup: 'Side-on, the tested arm nearest the camera.',
    records: [['accuracy', 'Share of beats reached in time.'], ['romMean', 'Average elbow bend reached, from the starting position.'], ['cycleTime', 'Average time for one bend and straighten.'], ['cycleTimeSd', 'How uneven the rhythm was. Smaller is steadier.']],
  },
  pinch: {
    short: 'pinches on target, time, finger gap open and closed',
    works: 'Thumb and first finger', setup: 'One hand held up to the camera.',
    records: [['accuracy', 'Share of circles pinched before they left.'], ['reactionTime', 'Time from a circle appearing to pinching it.'], ['pinches', 'Pinches made, on target or not.'],
      ['pinchOpen', 'Widest opening, measured in palm lengths.'], ['pinchClosed', 'Gap left between the fingertips when pinching.']],
  },
  trace: {
    short: 'distance from the line, jitter, speed, time outside',
    works: 'Arm and hand control', setup: 'Point with one finger at the camera, or use touch.',
    records: [['accuracy', 'Share of the movement spent inside the path.'], ['deviationPct', 'Average distance from the path.'], ['jitterPerSec', 'Small side-to-side reversals each second. Not a tremor measure.'],
      ['speedPct', 'Speed along the path.'], ['outOfBoundsTime', 'Time spent outside the path.'], ['reactionTime', 'Time to reach the start circle.']],
  },
  balance: {
    short: 'lean left and right, balance between sides, sway, speed',
    works: 'Trunk control, leaning side to side', setup: 'Facing the camera, shoulders and hips in view. Seated or standing.',
    records: [['accuracy', 'Share of fruit caught.'], ['leanLeft', 'How far the body leaned left, in degrees.'], ['leanRight', 'The same, to the right.'], ['leanSymmetry', 'Smaller side against larger side. 100% is even.'],
      ['sway', 'Body movement while sitting or standing still at the start.'], ['leanSpeedLeft', 'Speed of leaning out to the left.'], ['leanSpeedRight', 'The same, to the right.'],
      ['recoveryLeft', 'Time to come back upright from the left.'], ['recoveryRight', 'The same, from the right.']],
  },
  rise: { short: 'total time, time per stand, slowing down', works: 'Legs, standing up from a chair', setup: 'Facing the camera, seated, shoulders and hips in view.', records: STS },
  find: { short: 'correct touches, time per touch', works: 'Attention and visual search', setup: 'Touch screen, mouse, or a hand held over the camera.', records: CHOICE },
  alternate: { short: 'correct touches, time per touch', works: 'Switching attention', setup: 'Touch screen, mouse, or a hand held over the camera.', records: CHOICE },
  sort: { short: 'correct touches, time per touch', works: 'Sorting by a rule', setup: 'Touch screen, mouse, or a hand held over the camera.', records: CHOICE },
  pattern: {
    short: 'longest pattern, correct touches, time per touch',
    works: 'Short-term memory', setup: 'Touch screen, mouse, or a hand held over the camera.',
    records: [['accuracy', 'Share of correct touches.'], ['sequenceLength', 'Longest pattern repeated correctly.'], ['reactionTime', 'Average time for each correct touch.']],
  },
  tasks: {
    short: 'steps right first time, hints needed',
    works: 'Ordering the steps of a daily activity', setup: 'Touch screen, mouse, or a hand held over the camera.',
    records: [['accuracy', 'Share of steps right on the first try.'], ['promptsNeeded', 'Hints given. Fewer means more independent.']],
  },
  'as-abduction': { short: 'best and average angle, steadiness, left against right', works: 'Shoulder range, to the side', setup: 'Facing the camera.', records: HOLDS },
  'as-flexion': { short: 'best and average angle, steadiness, left against right', works: 'Shoulder range, to the front', setup: 'Side-on to the camera.', records: HOLDS },
  'as-elbow': { short: 'best and average bend, steadiness, left against right', works: 'Elbow range', setup: 'Side-on to the camera.', records: HOLDS },
  'as-reach': {
    short: 'furthest and average reach',
    works: 'Balance while reaching forward', setup: 'Standing side-on. Therapist beside.',
    records: [['reachFwdMax', 'Furthest forward reach, in trunk lengths (not centimetres).'], ['reachFwdMean', 'Average of the reaches.']],
  },
  'as-tapping': {
    short: 'taps per second, size, rhythm, shrinking taps',
    works: 'Finger speed and rhythm', setup: 'One hand held up to the camera.',
    records: [['tapCount', 'Taps in 10 seconds.'], ['tapRate', 'Taps per second.'], ['tapAmp', 'Average opening between taps.'], ['tapRhythmCv', 'How uneven the timing was. Smaller is steadier.'],
      ['tapAmpChangePct', 'Opening in the last third against the first. A minus sign means taps got smaller.']],
  },
  'as-sts': { short: 'total time, time per stand, slowing down', works: 'Leg strength and balance', setup: 'Facing the camera, seated on a firm chair. Therapist beside.', records: STS },
};

/** Every row the therapist can expect for a game: its own values, then the movement measures where it has them. */
export const rowsFor = id => {
  const info = INFO[id];
  if (!info) return [];
  const own = info.records.map(([key]) => key);
  return [...info.records, ...(info.movement ? MOVEMENT.filter(([key]) => !own.includes(key)) : [])];
};

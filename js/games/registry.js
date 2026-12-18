/**
 * Every game: how it is listed, set up, stored and reported.
 * `best` is the headline result used for charts and personal best.
 */

const DURATION = { key: 'minutes', label: 'Length', choices: [[1, '1 min'], [2, '2 min'], [3, '3 min'], [5, '5 min']], value: 2 };
const SIZE = { key: 'size', label: 'Target size', choices: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], value: 'medium' };
/** For the thinking games: touch (default) or the hand over the camera, pressing by holding still on a target. */
const INPUT = { key: 'input', label: 'Control', choices: [['touch', 'Touch or mouse'], ['camera', 'Hand over the camera']], value: 'touch' };
const DWELL = { key: 'dwell', label: 'Hold time (camera control)', choices: [[0.8, 'Short'], [1.2, 'Normal'], [2, 'Long']], value: 1.2 };
const HAND = { camera: 'hand', cursor: true, needs: ['hand'] };
const SPEED = { key: 'speed', label: 'Speed', choices: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], value: 'normal' };
const COUNT = { key: 'count', label: 'Flowers', choices: [[6, '6'], [9, '9'], [12, '12'], [18, '18']], value: 9 };
const ROUNDS = { key: 'rounds', label: 'Rounds', choices: [[1, '1'], [2, '2'], [3, '3'], [5, '5']], value: 3 };

/** Play: targets random and difficulty automatic. Clinical: the same targets, difficulty, length and speed every time, so sessions can be compared week to week. */
const MODE = { key: 'mode', label: 'Mode', choices: [['play', 'Play'], ['clinical', 'Clinical (fixed, comparable)']], value: 'play' };
/** What clinical mode fixes, per game. Difficulty is always medium. */
export const CLINICAL = {
  reach: { size: 'medium', speed: 'normal', minutes: 2 },
  raise: { reps: 6 },
  bilateral: { size: 'medium', speed: 'normal', minutes: 2 },
  balance: { speed: 'normal', minutes: 2 },
};

const ACC = { key: 'accuracy', label: 'Accuracy', unit: '%', better: 'high' };

export const GROUPS = [
  { id: 'arm', name: 'Arm and hand', desc: 'Reaching, raising and steady control', icon: 'hand' },
  { id: 'balance', name: 'Balance', desc: 'Controlled leaning, seated or standing', icon: 'balance' },
  { id: 'mind', name: 'Memory and attention', desc: 'Find, alternate, sort and remember', icon: 'mind' },
  { id: 'daily', name: 'Daily tasks', desc: 'Everyday steps in the right order', icon: 'task' },
  { id: 'assess', name: 'Assessments', desc: 'Fixed tests, the same every time. Not scored as games.', icon: 'check' },
];

export const GAMES = [
  {
    id: 'reach', group: 'arm', name: 'Reach & Pop', gameType: 'movement-reach-pop', level: 1, camera: 'pose', needs: ['lsh', 'rsh'],
    desc: 'Reach out and touch targets placed around you.',
    steps: ['Sit or stand facing the camera.', 'Reach out with your hand.', 'Touch each bubble to pop it.'],
    options: [{ key: 'side', label: 'Hand', choices: [['both', 'Either'], ['left', 'Left only'], ['right', 'Right only']], value: 'both' },
      { key: 'think', label: 'Thinking task', choices: [['none', 'None'], ['colour', 'Pop only the blue ones']], value: 'none' }, SIZE, SPEED, DURATION, MODE],
    best: { key: 'reachMax', label: 'Furthest reach', unit: ' shoulder widths', better: 'high' }, load: () => import('./reach.js'),
  },
  {
    id: 'raise', group: 'arm', name: 'Arm Raise', gameType: 'movement-arm-raise', level: 4, camera: 'pose', needs: ['lsh', 'rsh', 'lel', 'rel', 'lhip', 'rhip'],
    desc: 'Raise your arm to the side to pick fruit.',
    steps: ['Face the camera with your arms by your sides.', 'Raise your arm out to the side until you reach the fruit.', 'Hold still, then lower your arm slowly.'],
    options: [{ key: 'side', label: 'Arm', choices: [['left', 'Left'], ['right', 'Right']], value: 'right' },
      { key: 'reps', label: 'Fruit', choices: [[4, '4'], [6, '6'], [8, '8'], [12, '12']], value: 6 }, MODE],
    best: { key: 'peakAngle', label: 'Highest raise', unit: '°', better: 'high' }, load: () => import('./arm-raise.js'),
  },
  {
    id: 'bilateral', group: 'arm', name: 'Two-Hand Catch', gameType: 'movement-bilateral-catch', level: 3, camera: 'pose', needs: ['lsh', 'rsh'],
    desc: 'Touch two bubbles, one with each hand, together.',
    steps: ['Face the camera with both hands visible.', 'A pair of bubbles appears.', 'Touch the left one with your left hand and the right one with your right hand, together.'],
    options: [SIZE, SPEED, DURATION, MODE],
    best: { key: 'avgSyncDelay', label: 'Hand timing gap', unit: ' ms', better: 'low' }, load: () => import('./bilateral.js'),
  },
  {
    id: 'shelf', group: 'arm', name: 'Shelf Picker', gameType: 'movement-shelf-picker', level: 5, camera: 'pose', view: 'side', needs: [],
    desc: 'Raise your arm forward to pick fruit from the shelf.',
    steps: ['Stand or sit side-on to the camera, the arm you are testing nearest to it.', 'Raise your arm forward until the marker reaches the fruit.', 'Hold still, then lower your arm slowly.'],
    options: [{ key: 'side', label: 'Arm', choices: [['left', 'Left'], ['right', 'Right']], value: 'right' },
      { key: 'reps', label: 'Fruit', choices: [[4, '4'], [6, '6'], [8, '8'], [12, '12']], value: 6 }],
    best: { key: 'peakAngle', label: 'Highest raise', unit: '°', better: 'high' }, load: () => import('./angle-games.js').then(m => ({ create: c => m.createShelf(c) })),
  },
  {
    id: 'paddle', group: 'arm', name: 'Paddle', gameType: 'movement-paddle', level: 6, camera: 'pose', view: 'side', needs: [],
    desc: 'Bend and straighten your elbow to a steady beat.',
    steps: ['Stand or sit side-on to the camera, the arm you are testing nearest to it.', 'Bend your elbow when the bar says Bend, straighten it when it says Straighten.', 'Keep with the beat. There is no rush.'],
    options: [{ key: 'side', label: 'Arm', choices: [['left', 'Left'], ['right', 'Right']], value: 'right' }, SPEED, DURATION],
    best: ACC, load: () => import('./angle-games.js').then(m => ({ create: c => m.createPaddle(c) })),
  },
  {
    id: 'pinch', group: 'arm', name: 'Pinch the Butterfly', gameType: 'movement-pinch', level: 9, camera: 'hand', needs: ['hand'],
    desc: 'Move your fingers onto a butterfly and pinch thumb and finger together.',
    steps: ['Hold one hand up to the camera.', 'First open your fingers wide, then bring them together, so the game learns your hand.', 'Move onto a butterfly and pinch. Open again for the next one.'],
    options: [SIZE, SPEED, { ...DURATION, value: 1 }], best: ACC, load: () => import('./hand-games.js').then(m => ({ create: c => m.createPinch(c) })),
  },
  {
    id: 'trace', group: 'arm', name: 'Trace the Path', gameType: 'movement-trace-path', level: 2, camera: 'hand', needs: ['hand'],
    desc: 'Follow a curved path slowly and steadily.',
    steps: ['Point with one finger.', 'Start on the green circle.', 'Follow the path to the flag, staying inside it.'],
    options: [{ key: 'input', label: 'Control', choices: [['camera', 'Hand (camera)'], ['touch', 'Touch or mouse']], value: 'camera' }, ROUNDS],
    best: ACC, load: () => import('./trace.js'),
  },
  {
    id: 'balance', group: 'balance', name: 'Lean & Catch', gameType: 'balance-weight-shift', level: 1, camera: 'pose', needs: ['lsh', 'rsh', 'lhip', 'rhip'],
    desc: 'Lean left and right to catch falling fruit.',
    steps: ['Face the camera so your shoulders and hips are visible.', 'Lean your body left or right. Do not step.', 'Move the basket under the fruit.'],
    options: [{ key: 'posture', label: 'Position', choices: [['seated', 'Seated'], ['standing', 'Standing (therapist beside)']], value: 'seated' }, SPEED, DURATION, MODE],
    best: { key: 'leanSymmetry', label: 'Left/right balance', unit: '%', better: 'high' }, load: () => import('./balance.js'),
  },
  {
    id: 'rise', group: 'balance', name: 'Rise & Grow', gameType: 'balance-rise-grow', level: 2, camera: 'pose', view: 'front', needs: ['lsh', 'rsh', 'lhip', 'rhip'],
    caution: 'A therapist must stay beside the person. Use a firm chair without armrests. Stop if unsteady.',
    desc: 'Stand up from a chair to make a plant grow.',
    steps: ['Sit on a firm chair, facing the camera, with your shoulders and hips in view.', 'Stand up fully, then sit down.', 'Every stand makes the plant grow.'],
    options: [{ key: 'reps', label: 'Stands', choices: [[3, '3'], [5, '5'], [8, '8']], value: 5 }],
    best: { key: 'stsRepMean', label: 'Time per stand', unit: ' s', better: 'low' }, load: () => import('./sts.js').then(m => ({ create: c => m.createSts(c, { game: true }) })),
  },
  {
    id: 'find', group: 'mind', name: 'Find the Colour', gameType: 'cognitive-find', level: 1,
    desc: 'Touch every flower of the named colour.',
    steps: ['Look at the colour named at the top.', 'Touch every flower of that colour.', 'Leave the other flowers.'],
    ...HAND, options: [INPUT, DWELL, COUNT, SIZE, ROUNDS], best: ACC, load: () => import('./find.js'),
  },
  {
    id: 'alternate', group: 'mind', name: 'Alternate Colours', gameType: 'cognitive-alternate', level: 2,
    desc: 'Never touch the same colour twice in a row.',
    steps: ['Touch any flower to begin.', 'Next, touch a different colour.', 'Keep changing until all the flowers are picked.'],
    ...HAND, options: [INPUT, DWELL, COUNT, SIZE, ROUNDS], best: ACC, load: () => import('./alternate.js'),
  },
  {
    id: 'sort', group: 'mind', name: 'Basket Sorting', gameType: 'cognitive-sort', level: 7,
    desc: 'Put each flower in the matching basket.',
    steps: ['Drag a flower to the basket of the same colour.', 'Or touch the flower, then touch the basket.'],
    ...HAND, options: [INPUT, DWELL, COUNT, SIZE], best: ACC, load: () => import('./sort.js'),
  },
  {
    id: 'pattern', group: 'mind', name: 'Pattern Repeat', gameType: 'cognitive-level-8', level: 8,
    desc: 'Watch the pattern, then repeat it.',
    steps: ['Watch the pads light up.', 'Touch them in the same order.', 'Each round adds one more.'],
    ...HAND, options: [INPUT, DWELL, SPEED], best: { key: 'sequenceLength', label: 'Longest pattern', unit: ' steps', better: 'high' }, load: () => import('./pattern.js'),
  },
  {
    id: 'tasks', group: 'daily', name: 'Daily Tasks', gameType: 'cognitive-task-sequence', level: 1,
    desc: 'Choose the next step of an everyday task.',
    steps: ['Read or listen to the question.', 'Touch the picture of the next step.', 'If it is not right, you get a hint.'],
    options: [INPUT, DWELL, { key: 'task', label: 'Task', choices: [['make_tea', 'Make tea'], ['brush_teeth', 'Brush teeth'], ['go_out', 'Get ready to go out']], value: 'make_tea' }],
    ...HAND, best: ACC, load: () => import('./tasks.js'),
  },
  {
    id: 'as-abduction', group: 'assess', kind: 'assessment', name: 'Shoulder raise: sideways', gameType: 'assess-shoulder-side', level: 21, camera: 'pose', view: 'front', needs: ['lsh', 'rsh', 'lhip', 'rhip'],
    desc: 'Raise the arm out to the side as high as is comfortable and hold it still. Three holds per arm.',
    steps: ['Face the camera with your arms by your sides.', 'Raise the arm out to the side as high as is comfortable.', 'Hold it still until you hear the tone, then lower it slowly.'],
    options: [{ key: 'side', label: 'Arm', choices: [['right', 'Right'], ['left', 'Left'], ['both', 'Both (right first)']], value: 'right' }],
    best: { key: 'romMax', label: 'Best angle', unit: '°', better: 'high' }, load: () => import('./angle-games.js').then(m => ({ create: c => m.createAssessment(c, 'abduction') })),
  },
  {
    id: 'as-flexion', group: 'assess', kind: 'assessment', name: 'Shoulder raise: forward', gameType: 'assess-shoulder-forward', level: 22, camera: 'pose', view: 'side', needs: [],
    desc: 'Raise the arm forward as high as is comfortable and hold it still. Camera side-on. Three holds per arm.',
    steps: ['Stand or sit side-on to the camera, the arm being tested nearest to it.', 'Raise the arm forward as high as is comfortable.', 'Hold it still until you hear the tone, then lower it slowly.'],
    options: [{ key: 'side', label: 'Arm', choices: [['right', 'Right'], ['left', 'Left'], ['both', 'Both (right first)']], value: 'right' }],
    best: { key: 'romMax', label: 'Best angle', unit: '°', better: 'high' }, load: () => import('./angle-games.js').then(m => ({ create: c => m.createAssessment(c, 'flexion') })),
  },
  {
    id: 'as-elbow', group: 'assess', kind: 'assessment', name: 'Elbow bend', gameType: 'assess-elbow-bend', level: 23, camera: 'pose', view: 'side', needs: [],
    desc: 'Bend the elbow as far as is comfortable and hold it still. Camera side-on. Three holds per arm.',
    steps: ['Stand or sit side-on to the camera, the arm being tested nearest to it.', 'Keep the upper arm by your side and bend the elbow as far as is comfortable.', 'Hold it still until you hear the tone, then straighten it slowly.'],
    options: [{ key: 'side', label: 'Arm', choices: [['right', 'Right'], ['left', 'Left'], ['both', 'Both (right first)']], value: 'right' }],
    best: { key: 'romMax', label: 'Best bend', unit: '°', better: 'high' }, load: () => import('./angle-games.js').then(m => ({ create: c => m.createAssessment(c, 'elbow') })),
  },
  {
    id: 'as-reach', group: 'assess', kind: 'assessment', name: 'Forward reach', gameType: 'assess-forward-reach', level: 25, camera: 'pose', view: 'side', needs: [],
    caution: 'A therapist must stay beside the person. Stop if unsteady.',
    desc: 'Stand side-on and reach forward as far as is safe without stepping. Three reaches.',
    steps: ['Stand side-on to the camera, the reaching arm nearest to it.', 'Hold that arm straight out in front at shoulder height.', 'Reach forward as far as is safe without moving your feet, hold, then come back.'],
    options: [{ key: 'side', label: 'Arm', choices: [['right', 'Right'], ['left', 'Left']], value: 'right' }],
    best: { key: 'reachFwdMax', label: 'Furthest forward reach', unit: ' trunk lengths', better: 'high' }, load: () => import('./reach-test.js').then(m => ({ create: c => m.createReachTest(c) })),
  },
  {
    id: 'as-tapping', group: 'assess', kind: 'assessment', name: 'Finger tapping', gameType: 'assess-finger-tapping', level: 26, camera: 'hand', needs: ['hand'],
    desc: 'Tap thumb and first finger together, big and fast, for 10 seconds.',
    steps: ['Hold one hand up to the camera.', 'First open your fingers wide, then close them.', 'Then tap as big and as fast as is comfortable for 10 seconds.'],
    options: [{ key: 'side', label: 'Hand', choices: [['right', 'Right'], ['left', 'Left']], value: 'right' }],
    best: { key: 'tapRate', label: 'Taps per second', unit: ' per s', better: 'high' }, load: () => import('./hand-games.js').then(m => ({ create: c => m.createTapping(c) })),
  },
  {
    id: 'as-sts', group: 'assess', kind: 'assessment', name: 'Five sit-to-stands (timed)', gameType: 'assess-sit-to-stand', level: 24, camera: 'pose', view: 'front', needs: ['lsh', 'rsh', 'lhip', 'rhip'],
    caution: 'A therapist must stay beside the person. Use a firm chair without armrests. Stop if unsteady.',
    desc: 'Stand up and sit down five times as fast as is safe. Timed from leaving the seat to the fifth stand.',
    steps: ['Sit tall on a firm chair, feet flat, facing the camera with shoulders and hips in view.', 'Stand up fully and sit down, five times, as fast as is safe.', 'The timer starts when you first rise.'],
    options: [],
    best: { key: 'stsTime', label: 'Time for five stands', unit: ' s', better: 'low' }, load: () => import('./sts.js').then(m => ({ create: c => m.createSts(c) })),
  },
];

export const gameById = id => GAMES.find(g => g.id === id) || null;
export const gameByType = t => GAMES.find(g => g.gameType === t) || null;

/** Extra measurements, in display order. */
export const FIELDS = {
  reactionTime: ['Time to target', v => (v / 1000).toFixed(2) + ' s'],
  reachMax: ['Furthest reach', v => v + ' shoulder widths'],
  reachMaxLeft: ['Furthest reach, left', v => v + ' shoulder widths'],
  reachMaxRight: ['Furthest reach, right', v => v + ' shoulder widths'],
  elbowAtTouch: ['Elbow angle at touch', v => v + '°'],
  peakAngle: ['Highest raise', v => v + '°'],
  meanPeakAngle: ['Average raise', v => v + '°'],
  repTime: ['Time per raise', v => v + ' s'],
  trunkLeanMax: ['Largest body lean', v => v + '°'],
  avgSyncDelay: ['Hand timing gap', v => v + ' ms'],
  deviationPct: ['Distance from path', v => v + '% of screen height'],
  deviationPalm: ['Distance from path', v => v + ' palm lengths'],
  jitterPerSec: ['Path jitter', v => v + ' per s'],
  speedPct: ['Pointer speed', v => v + '% of screen height per s'],
  leanSpeedLeft: ['Lean speed, left', v => v + '° per s'],
  leanSpeedRight: ['Lean speed, right', v => v + '° per s'],
  recoveryLeft: ['Time to return, from left', v => v + ' s'],
  recoveryRight: ['Time to return, from right', v => v + ' s'],
  outOfBoundsTime: ['Time outside path', v => v + ' s'],
  leanLeft: ['Lean range, left', v => v + '°'],
  leanRight: ['Lean range, right', v => v + '°'],
  leanSymmetry: ['Left/right balance', v => v + '%'],
  sway: ['Quiet sway', v => v + '% of shoulder width'],
  repsGood: ['Clean repetitions (tracked well)', v => String(v)],
  romMean: ['Average range of motion', v => v + '°'],
  romMax: ['Best angle held', v => v + '°'],
  holdSd: ['Hold steadiness (wobble)', v => v + '°'],
  assessHolds: ['Holds captured', v => String(v)],
  stsTime: ['Time for the stands', v => v + ' s'],
  reachFwdMax: ['Furthest forward reach', v => v + ' trunk lengths'],
  reachFwdMean: ['Average forward reach', v => v + ' trunk lengths'],
  tapCount: ['Taps in 10 seconds', v => String(v)],
  tapRate: ['Taps per second', v => String(v)],
  tapAmp: ['Size of each tap', v => v + ' palm lengths'],
  tapRhythmCv: ['Rhythm variation', v => v + '%'],
  tapAmpChangePct: ['Tap size, last third against first', v => (v > 0 ? '+' : '') + v + '%'],
  pinches: ['Pinches made', v => String(v)],
  pinchClosed: ['Finger gap when pinching', v => v + ' palm lengths'],
  pinchOpen: ['Widest opening', v => v + ' palm lengths'],
  thinkTask: ['Thinking task', v => v === 'colour' ? 'pop only blue' : v],
  thinkErrors: ['Wrong colour touched', v => String(v)],
  stsRepMean: ['Average time per stand', v => v + ' s'],
  stsSlowingPct: ['Last stand compared with first', v => (v > 0 ? '+' : '') + v + '%'],
  cycleTime: ['Time per bend and straighten', v => v + ' s'],
  cycleTimeSd: ['Rhythm variation', v => v + ' s'],
  romLeft: ['Average range, left', v => v + '°'],
  romRight: ['Average range, right', v => v + '°'],
  romSymmetry: ['Left/right range balance', v => v + '%'],
  moveTimeMean: ['Movement time', v => v + ' s'],
  peakSpeedMean: ['Peak hand speed', v => v + ' shoulder widths per s'],
  sparcMean: ['Smoothness (nearer 0 is smoother)', v => String(v)],
  velPeaksMean: ['Speed peaks per movement (1 is smooth)', v => String(v)],
  pathRatioMean: ['Path straightness (1 is straight)', v => String(v)],
  trunkDispMax: ['Body movement during reach', v => v + '°'],
  fatigueRomPct: ['Range, first to last third', v => (v > 0 ? '+' : '') + v + '%'],
  fatigueSpeedPct: ['Speed, first to last third', v => (v > 0 ? '+' : '') + v + '%'],
  sequenceLength: ['Longest pattern', v => v + ' steps'],
  promptsNeeded: ['Hints needed', v => String(v)],
  hitsLeft: ['Touches, left hand', v => String(v)],
  hitsRight: ['Touches, right hand', v => String(v)],
  otherHandTouches: ['Touches with other hand', v => String(v)],
  handUsed: ['Hand used', v => v],
  side: ['Side', v => v],
  posture: ['Position', v => v],
  inputMode: ['Control', v => v],
  handPresses: ['Hold-to-select presses', v => String(v)],
  handHoldSec: ['Hold time to select', v => v + ' s'],
  trackingPct: ['Time tracked', v => v + '%'],
  pain: ['Pain (0-10)', v => String(v)],
  fatigue: ['Tiredness (0-10)', v => String(v)],
};

/**
 * Child-friendly preset (a setting on the patient): bigger targets, slower and shorter.
 * Returns only values the game really offers. Assessments are never changed. Not tested with children.
 */
export const CHILD = { size: 'large', speed: 'slow', minutes: 1, reps: 4, count: 6, rounds: 2, dwell: 2 };
export function childPreset(game) {
  const out = {};
  if (game.kind === 'assessment') return out;
  for (const o of game.options) if (o.key in CHILD && o.choices.some(([v]) => v === CHILD[o.key])) out[o.key] = CHILD[o.key];
  return out;
}

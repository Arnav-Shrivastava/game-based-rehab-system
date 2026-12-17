# Movement measures: definitions and limits

Research preview. Every measure comes from one webcam in 2D (MediaPipe Pose Landmarker, "full" model) and has **not** been checked against a goniometer or motion-capture system. Use them to follow change over time for one person on one set-up, not as a diagnosis. Thresholds marked *design choice* were picked by us and are not clinical norms.

Code: `js/core/signal.js` (maths), `js/core/kinematics.js` (measures), `js/core/analyse.js` (cutting a recording into repetitions), `js/core/recorder.js` (storage format). Tests: `tests/signal.test.mjs`, `tests/kinematics.test.mjs`, `tests/recorder.test.mjs`.

## What is recorded
Body positions only, never video: 15 points (nose, shoulders, elbows, wrists, index fingers, hips, knees, ankles) for every camera frame during real play (not practice, not while paused), plus the tracker's 3D "world" points, with the game clock time. Stored in the browser's IndexedDB on the device, about 5 KB per second. Games mark the start and end of each repetition. Turn off in Settings ("Record movement for the therapist").

## Body-relative units
Hand distances are divided by the person's **shoulder width** (camera facing the person), so they do not depend on screen size or distance. Left and right are the person's own. Angles are in degrees.

## Per repetition
| Measure | Definition | Notes |
|---|---|---|
| Range of motion (`rom`) | Largest minus smallest shoulder angle in the repetition (after smoothing) | Shoulder angle = angle between the trunk (shoulder to hip) and the upper arm in the image. Measures raising to the **side** well when facing the camera. Forward raising is foreshortened in a front view. |
| Highest / lowest angle | Maximum / minimum of the same curve | |
| Elbow range | Smallest and largest elbow angle | 180 degrees = straight |
| Movement time | Time the hand is faster than 10% of its top speed, from the first to the last such moment, treating a stop shorter than 0.35 s as part of the same movement | *design choice*. A longer pause starts a new movement; the one holding the top speed is measured, so a lowering tail or a rest before the raise is not counted |
| Peak hand speed | Top speed of the wrist relative to its own shoulder, in shoulder widths per second | |
| Speed peaks | Local maxima of the speed curve that are at least 10% of the top speed tall and stand out by at least 10% | *design choice*. 1 = one smooth push; more = stop-start |
| Smoothness (SPARC) | Arc length of the normalised speed spectrum (Balasubramanian et al. 2015), up to 10 Hz, amplitude threshold 0.05, zero padding 4 | Negative; nearer 0 is smoother. A minimum-jerk reach gives about -1.4 to -1.6 in our tests. Needs smoothing first: tracker jitter otherwise creates false speed peaks |
| Path straightness | Length of the hand path divided by the straight line from start to end | 1 = straight. An arm raised sideways moves the hand along an arc, so about 1.1 is normal |
| Body movement (`trunkLean`) | Largest change in trunk lean (shoulder midpoint over hip midpoint) from its start, in degrees | A sign of compensating. Measures sideways lean well, forward lean poorly in a front view |
| Body shift | How far the shoulder midpoint moved sideways, in shoulder widths | |
| Start delay | Time from the cue (repetition start) to the start of the movement | |
| Clean | Tracked well enough: frame rate at least 10 per second, needed joints visible in at least 70% of frames, and a clear movement found | *design choice*. Unclean repetitions are kept but left out of the averages |

## Smoothing
Positions and angles are resampled to an even 30 Hz grid, gaps longer than 250 ms stay empty, and each gap-free stretch is smoothed with a zero-phase second-order Butterworth low-pass at 6 Hz (*design choice*; run forward and backward, so the true amplitude at 6 Hz is about half). Speeds use central differences of the smoothed positions.

## Per session
Averages over clean repetitions: range, movement time, peak speed, smoothness, speed peaks, straightness. Largest body movement. **Fatigue**: change in range and in peak speed between the first and last third of the clean repetitions (needs at least 6). **Left/right range balance**: the smaller side's average range as a percentage of the larger (100% = equal).

## Data quality (per session)
Frame rate, share of time the needed joints were visible, lowest lighting level, camera tilt (shoulder line from horizontal) and distance (shoulder width as a share of the picture). Issues are named when frame rate is under 12 per second, visibility under 80%, light under 50 (of 255), tilt over 8 degrees, or distance outside 8-40% (*design choices*, the same limits the camera check uses). Numbers from a session with issues should be read with care.

## Known limits
- 2D: movement toward or away from the camera is under-measured. Check the camera faces the person and sits at about chest height, 1.5 to 2 metres away.
- Published MediaPipe accuracy for shoulder and elbow angles is a few degrees to about ten degrees depending on set-up, and worse side-on and at home. Ours is unchecked until the validation study.
- Landmarks for hidden or blurred limbs can be wrong with high confidence.
- The reach map and trends are descriptive. No normal ranges are built in.

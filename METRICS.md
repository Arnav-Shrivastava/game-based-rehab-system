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

## Clinical mode
Reach & Pop, Arm Raise, Two-Hand Catch and Lean & Catch have a **Clinical mode**: the same targets in the same order every session (a random generator seeded by game and arm, `js/core/random.js`), fixed difficulty (medium), fixed length (2 minutes or 6 raises) and no automatic difficulty. Clinical sessions are saved with `mode: 'clinical'` and are compared only with other clinical sessions of the same game and arm. The fixed settings are design choices, not clinical norms.

## Assessments (fixed tests) and angle games
Code: `js/games/angle-games.js`, `js/games/sts.js`, `js/core/holds.js`. All use the angle definitions of the validation study. **None has been validated on a person yet, and the side-on views are checked on a simulated person only.**
- **Shoulder raise sideways (front view), shoulder raise forward (side-on view), elbow bend (front view).** Three holds per arm. A *hold* is recorded when the angle has stayed within 5 degrees for 1 s after rising at least 30 degrees (shoulder) or 25 (elbow) from rest (*design choices*). Saved: best angle (`romMax`), average of the holds (`romMean`), per arm, left/right balance, hold steadiness (`holdSd`, the average standard deviation of the angle during the hold). No accuracy score. If no hold is reached within 25 s of an attempt, that attempt is counted as timed out and the test moves on.
- **Sit-to-stand, five repetitions.** The shoulder height above the seated position, in trunk lengths: a stand is counted when it passes 0.5 and a sit when it falls below 0.2 (*design choices*). Time runs from leaving the seat to the fifth stand. Saved: total time (`stsTime`), average per stand, and slowing (percent change from the first stand to the last, `stsSlowingPct`, needs 3 or more). A therapist must stand beside the patient; the chair, armrests and any support are not recorded by the app. Not a replacement for a timed stopwatch test.
- **Shelf Picker** (forward shoulder, side-on), **Paddle** (elbow bend and straighten to a beat of 2.2 s times the speed factor; counts as in time when the angle is inside the target zone for 300 ms), **Rise & Grow** (sit-to-stand with a plant). Game versions of the above; they save the same angle and timing measures plus a score.
- **Side-on view.** The shoulders overlap, so the distance check uses the shoulder-to-hip length (12-60% of the picture height) instead of the shoulder width.

## Balance (Lean & Catch) added measures
Lean speed away from upright per direction (90th percentile of the change over 250 ms windows, degrees per second), and **recovery time**: the average time from the furthest point of a lean that reached at least half the person's comfortable range back to within 20% of it. Descriptive; no norms.

## Trace the Path: resting time
Measuring starts when the pointer has moved more than half the tolerance from where it landed, so time resting on the start is not counted in the average distance from the path. Resting time is saved (`restSec`) with pointer speed (`speedPct`, percent of the drawing area's height per second). If the person never moves, accuracy is "No data".

## Hand over the camera for the thinking games
Find the Colour, Alternate Colours, Basket Sorting, Pattern Repeat and Daily Tasks have a **Control** option: touch (default) or the hand over the camera. The fingertip drives a ring on the screen and holding it on a button for 0.8, 1.2 (default) or 2 s presses it (`js/games/cursor.js`, `DwellSelector` in `js/core/holds.js`; the hold time is saved). After a press the hand must leave the target before it can press the same one again. Sessions are saved with `handInput: true` and are compared only with other camera sessions. Only the hand tip is recorded (no body recording, no reach measures). Run in a browser on a simulated hand for Find the Colour only; the other four use the same button press and are untested with a hand.

## Plan, targets and clinician scores (therapist view)
Code: `js/core/prescription.js`. A therapist picks games for a patient with the arm, mode (play or clinical) and an optional **target** in the game's headline measure. A target counts as reached when the latest finished session of that game (same arm, same mode) is at or past it, in the direction that is better for that measure. Without a target nothing is judged: the app has no built-in normal ranges. "Start the plan" opens the games in order with the prescribed arm and mode. Scores from the therapist's own scales (Fugl-Meyer, Berg, etc.) are stored with a date and shown in a table and trend; the app never interprets them. Both are saved on the patient and are in the backup file.

## Angle validation (research page and analysis script)
Code: `js/core/validation.js`, `js/pages/validate.js` (page, Research mode only), `js/core/agreement.js`, `tools/analyse_agreement.mjs`. Tests: `tests/validation.test.mjs`, `tests/agreement.test.mjs`, `tests/analysis.test.mjs`. Protocol draft: `Docs/05_Ethics_Aster/` (outside the repo). **No real validation data exist yet**; every number in the tests is made up.

**Angles compared.** Both are in the reference tool's convention. Shoulder (sideways or forward): 0 = arm by the side, 90 = horizontal, measured in the picture as the angle between shoulder-to-hip and shoulder-to-elbow. Elbow: flexion = 180 minus the interior angle, so 0 = straight. The 3D angle uses MediaPipe's world points and is experimental.

**A reading.** The volunteer holds for 5 s; the median over the last 3 s is the app's angle. A hold is refused (and repeated) if the angle's standard deviation exceeds 5 degrees, the joints were seen under 80% of the time, the camera ran under 10 frames per second, or fewer than 12 usable frames were captured. These limits are design choices.

**Blinding.** The app's angle is not shown while collecting. Target angles are shuffled by a rule fixed by the participant code.

**Statistics** (differences are app minus reference). Bias with a 95% interval using the participant as the unit (cluster-robust standard error, t distribution); mean absolute error; share within 5 and 10 degrees; 95% limits of agreement = bias plus or minus 1.96 times the square root of (within-participant plus between-participant variance), from one-way variance components (Bland and Altman 1999); ICC(2,1) absolute agreement (Shrout and Fleiss 1979; the code reproduces their published example 0.29). Reported by test, angle range, reference tool and for 2D and 3D. A statistician should review the method before publication.

**Limits.** Healthy volunteers, short holds, controlled conditions. The reference tool's own error (a few degrees) is inside the differences. Says nothing about patients or clinical usefulness.

## Forward reach test
Camera side-on, one arm held straight forward at shoulder height. Start position: median wrist position over 3 s. Reach = how far the wrist moves forward from there, divided by the trunk length (shoulder to hip). Three holds of 1 s (steady within 0.05 trunk lengths); furthest and average are saved. A reach counts from 0.08 trunk lengths and the next one starts once back within 0.04 (*design choices*). This is **not** the Functional Reach Test of Duncan et al. (1990), which is measured in length units against a fixed scale, and its values cannot be compared with that test. It has only been tried on a simulated person.

## Finger tapping and pinching
Hand tracker, one hand. Gap = distance between thumb tip and index tip divided by palm length (wrist to middle-finger knuckle). The person's own open and closed gaps are measured first. A closing counts when the gap falls below closed + 30% of the range, and only after it has first opened beyond closed + 55% (*design choices*, so jitter cannot count twice).
- Tapping (10 s from the first tap): number of taps; taps per second between first and last tap; mean widest opening between taps (palm lengths); variation of the time between taps (standard deviation as % of the mean); size of openings in the last third against the first third. Fewer than 3 taps gives no values.
- Pinch the Butterfly: butterflies caught, time to catch, pinches made, mean gap when pinching.
- Limits: 2D, so a hand turned away from the camera reads a smaller gap. Frame rate limits how fast a tap can be counted. Not validated; it is not a score on any clinical scale. Which hand is shown to the camera is chosen on screen and not checked by the app.

## Thinking task in Reach & Pop
"Pop only the blue ones": about 55% of targets are blue (marked with a square), the rest are to be left alone and leave after 2.5 s. Touching one counts as wrong. Sessions with the task are compared only with each other. The therapist view shows the latest session with the task beside the latest one without it for the same hand and mode, with the percentage change. One session each: tiredness, practice and random target positions also move these numbers. No normal dual-task cost is built in.

## Side-on recordings
With the camera side-on the shoulders overlap. Body scale is the trunk length (both sides if both are seen, otherwise the visible one). The data-quality check uses trunk length against picture height for distance (12% to 60%) and does not judge camera tilt. Before this change, side-on tests were wrongly marked "too far from the camera".

## The garden
Not a measure. A session adds a plant if it was completed or lasted at least 20 s, whatever the score (*design choice*, so that nobody is pushed to carry on through pain).


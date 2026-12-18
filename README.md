# Limbloom: Interactive Game-Based Rehabilitation System

*Formerly CogniCare. Built by Arnav and Arjya, SRM Institute of Science and Technology (SRMIST), UROP 2026-27. Faculty guide: Dr. P. Muthu.*

Browser games for supervised arm, balance, memory and daily-task practice. A webcam tracks the movement games; the others use touch, mouse or keyboard. Everything runs on the device: no account, no server database, and no internet connection after download.

> Research prototype. It is not a medical device, and its measurements have not been validated against clinical instruments. Do not use them alone for treatment decisions.

## Games

| Group | Game | What it records |
|---|---|---|
| Arm and hand | Reach & Pop (either, left or right hand) | Furthest reach in shoulder widths, time to target, elbow angle, body lean |
| | Arm Raise | Highest and average raise, time per raise, body lean |
| | Two-Hand Catch (each bubble accepts only its own hand) | Timing gap between hands, time to target |
| | Shelf Picker (side-on camera) | Highest forward raise, fruit reached |
| | Paddle (elbow bend to a beat) | In-time share, time per cycle, elbow range |
| | Trace the Path (camera or touch) | Accuracy, distance from path, path jitter, time outside, speed |
| Balance | Lean & Catch (seated or standing) | Lean range left and right, left/right balance, quiet sway, lean speed, recovery time |
| | Rise & Grow (sit-to-stand, therapist beside) | Stands counted, time per stand |
| Memory and attention | Find the Colour, Alternate Colours, Basket Sorting, Pattern Repeat | Accuracy, time per choice, longest pattern. Touch, or the hand held over the camera |
| Daily tasks | Make tea, Brush teeth, Get ready to go out | Right first time, hints needed. Touch, or the hand held over the camera |
| Assessments | Shoulder raise sideways, shoulder raise forward, elbow bend, five sit-to-stands | Best angle held (three holds per arm), steadiness, left/right balance; total sit-to-stand time |

**Movement recording (research preview).** The three arm games with a camera (Reach & Pop, Arm Raise, Two-Hand Catch) also record body positions, never video, and work out range of motion, hand speed, smoothness (SPARC), speed peaks, path straightness, body movement while reaching, fatigue and left/right balance for every repetition, with a tracking-quality check. See `METRICS.md`. These are not yet validated against clinical instruments.

**Clinical mode and plans.** Four movement games can run in Clinical mode (same targets, difficulty and length every time, so sessions compare). In the therapist view a plan lists the games for each patient with the arm, mode and an optional target, and "Start the plan" runs them. A therapist can also record their own scale scores (for example Fugl-Meyer, Berg). The app sets no normal ranges and interprets nothing. Details in `METRICS.md`.

**Angle validation (research).** With Research mode on in Settings, `validate.html` collects paired readings (camera angle versus a goniometer or similar) from volunteers, and `node tools/analyse_agreement.mjs readings.csv` turns the exported CSV into an agreement report and Bland-Altman plots. No real data yet.

Easy, medium and hard, or automatic. Optional practice round. Pause and stop at any time, with the reason saved. Optional pain and tiredness questions. Personal best. Arm Raise and Lean & Catch start by measuring the person's own comfortable range.

## For therapists

1. **Patients**: add a patient. Each gets a code (P01, P02, ...).
2. **Home**: choose the games in order and press **Start session**. Each game remembers the patient's settings.
3. **Therapist view**: the movement measures per session, trends, a graph of the recorded movement, a reach map and a table of every repetition. Print or export as CSV.
4. **Progress**: one patient and one game at a time. Print, or export all sessions as CSV (codes, no names; free-text notes are left out).
5. **Settings**: save a backup regularly, and the separate movement-recordings file if you want to keep the recorded movement. Data lives in this browser, unencrypted, and is lost if browser data is cleared.

Standing balance games need a therapist beside the patient.

## Run

ES modules and the webcam need a local server:

```bash
git clone https://github.com/Arnav-Shrivastava/game-based-rehab-system.git
cd game-based-rehab-system
python -m http.server 8000 --bind 127.0.0.1 --protocol HTTP/1.1
```

Open http://localhost:8000 in Chrome or Edge and allow the camera. On another device the site must use https.

Keep `--protocol HTTP/1.1` (Python 3.11 or newer). Without it, large tracking files can be cut off and the camera games hang while loading.

## Tests

```bash
node --test "tests/*.test.mjs"
```

Browser check with a simulated person (needs Chrome and Node 22; takes about two minutes):

```bash
node tests/browser/run-e2e.mjs models raise reach clinical validate assess elbow shelf paddle sts rise plan cursor
```

## Structure

```text
index.html  patient.html  play.html  reports.html  settings.html
css/app.css             shared styles        css/play.css   full-screen Patient Mode
js/storage.js           all saved data       js/ui.js       sound, speech, dialogs
js/dom.js  js/icons.js  js/shell.js          page building blocks
js/pages/               one script per page (plan.js holds the chosen games)
js/core/metrics.js      measurement formulas (tested)
js/core/progress.js     personal best, automatic difficulty, CSV (tested)
js/core/signal.js       smoothing, speed, SPARC (tested)    js/core/kinematics.js  repetition measures (tested)
js/core/recorder.js     movement recording format (tested)  js/core/analyse.js     cuts a recording into repetitions
js/core/holds.js        steady holds, sit-to-stand, hold-to-select (tested)   js/core/prescription.js  plans, targets, clinician scores (tested)
js/core/random.js       seeded random numbers for Clinical mode (tested)
js/traces.js            movement recordings in IndexedDB    METRICS.md             every measure defined, with limits
js/config/tasks.js      daily tasks
js/games/registry.js    the list of games, their options and measures
js/games/runner.js      camera check, calibration, practice, pause, stop, result
js/games/tracker.js     webcam + MediaPipe
js/games/*.js           one file per game
tests/                  automated tests
vendor/                 MediaPipe, Chart.js, font and pictures, with licences
```

To add a game: write `js/games/<name>.js` exporting `create(ctx)` and add it to `registry.js`.

## Technology

Plain HTML, CSS and JavaScript modules; MediaPipe Tasks Vision (hand and pose); Chart.js; `localStorage`.

Sessions saved before the rebuild are kept and marked "(old version)". Their measurements were calculated differently and are never mixed with new ones.

## Credits

- Original build (then called CogniCare): **Arjya**
- Movement games, tracking and rebuild: **Arnav**
- Pictures: Twemoji (CC-BY 4.0). Other licences: `vendor/README.md`

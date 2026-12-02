# CogniCare: Interactive Game-Based Rehabilitation System

Browser games for supervised arm, balance, memory and daily-task practice. A webcam tracks the movement games; the others use touch, mouse or keyboard. Everything runs on the device: no account, no server database, and no internet connection after download.

> Research prototype. It is not a medical device, and its measurements have not been validated against clinical instruments. Do not use them alone for treatment decisions.

## Games

| Group | Game | What it records |
|---|---|---|
| Arm and hand | Reach & Pop (either, left or right hand) | Furthest reach in shoulder widths, time to target, elbow angle, body lean |
| | Arm Raise | Highest and average raise, time per raise, body lean |
| | Two-Hand Catch (each bubble accepts only its own hand) | Timing gap between hands, time to target |
| | Trace the Path (camera or touch) | Accuracy, distance from path, path jitter, time outside |
| Balance | Lean & Catch (seated or standing) | Lean range left and right, left/right balance, quiet sway |
| Memory and attention | Find the Colour, Alternate Colours, Basket Sorting, Pattern Repeat | Accuracy, time per choice, longest pattern |
| Daily tasks | Make tea, Brush teeth, Get ready to go out | Right first time, hints needed |

Easy, medium and hard, or automatic. Optional practice round. Pause and stop at any time, with the reason saved. Optional pain and tiredness questions. Personal best. Arm Raise and Lean & Catch start by measuring the person's own comfortable range.

## For therapists

1. **Patients**: add a patient. Each gets a code (P01, P02, ...).
2. **Home**: choose the games in order and press **Start session**. Each game remembers the patient's settings.
3. **Progress**: one patient and one game at a time. Print, or export all sessions as CSV (codes, no names; free-text notes are left out).
4. **Settings**: save a backup regularly. Data lives in this browser, unencrypted, and is lost if browser data is cleared.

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

## Structure

```text
index.html  patient.html  play.html  reports.html  settings.html
css/app.css             shared styles        css/play.css   full-screen Patient Mode
js/storage.js           all saved data       js/ui.js       sound, speech, dialogs
js/dom.js  js/icons.js  js/shell.js          page building blocks
js/pages/               one script per page (plan.js holds the chosen games)
js/core/metrics.js      measurement formulas (tested)
js/core/progress.js     personal best, automatic difficulty, CSV (tested)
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

- Original CogniCare build: **Arjya**
- Movement games, tracking and rebuild: **Arnav**
- Pictures: Twemoji (CC-BY 4.0). Other licences: `vendor/README.md`

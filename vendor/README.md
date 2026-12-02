# Third-party files (stored locally so the app works without internet)

| Files | Source | Version | Licence |
|---|---|---|---|
| `mediapipe/vision_bundle.mjs`, `mediapipe/wasm/` | npm `@mediapipe/tasks-vision` | 1.2.3 | Apache-2.0 |
| `mediapipe/models/hand_landmarker.task`, `pose_landmarker_full.task` | Google MediaPipe model storage (float16, v1) | 1 | Apache-2.0 |
| `chart.umd.min.js` | npm `chart.js` | 4.6.2 | MIT |
| `fonts/inter.woff2` | npm `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 |
| `twemoji/*.svg` | npm `@twemoji/svg` | 15.0.0 | CC-BY 4.0 (Twemoji contributors) |

The only edit made is removing source-map comments.

MediaPipe tries to send usage logs to Google. The Content-Security-Policy in every page blocks this; keep it when adding pages.

# Video RSI Harness

[中文](README.md) · [Watch the comparison](docs/comparison.mp4) · [MIT](LICENSE)

An offline experiment in learning video layout from rejected shots. Show the harness how two or more shots were corrected, test the proposed rule on separate scenes, then replay the rule on new content. A local editor lets you compare frames, adjust the title group, save corrections, export MP4s and roll back a rule.

![Before and after in the local studio](docs/studio.png)

## Quick start

Use Node.js 22 or newer. The numerical tests and browser preview need no model, credentials or installed npm packages.

```sh
npm test
npm run demo
npm run studio
```

Open [the studio](http://127.0.0.1:4173). The interface and the sample captions are in Chinese. In the source selector, choose 我的经验 (personal memory). On the first sample, move the title group up by 160 pixels and accept the edit. On the second, move it up by 136 pixels and accept it. The two examples teach a 48-pixel gap on a 1080-unit short side. The library tab shows the selected rule, validation and undo history. Exported memory includes the teaching text.

## Render and reproduce

Install FFmpeg with libx264, AAC and ebur128, ffprobe, and a font covering Simplified Chinese characters. Install the pinned browser driver with `npm ci`. If no compatible Chrome or Edge installation is found, use `npx playwright-core install chromium` or set `CHROMIUM_PATH` to a local executable.

```sh
node cli.mjs learn --input examples/corrections.json --book .local/book.json
node cli.mjs plan --shot examples/shot.json --book .local/book.json
npm run render -- --shot examples/shot.json --book .local/book.json
npm run film
npm run verify
```

Find the three-shot film in `out/film/film.mp4` and the synchronized comparison viewer in `out/verification/index.html`. You can replay the saved numerical results with `npm run replay` without downloading any model.

## What the experiment measures

One local Qwen2.5 1.5B model chose a starting inset and entrance drift for each of 24 authored scenarios. Each arm reuses the same plan. The baseline passed 10/24 layout checks. Direct geometric avoidance, supplied skills and automatic selection all passed 24/24. The 52 distinct renders were decoded and checked for motion. Separate layer masks were used to check intersections.

A fixed rule is sufficient to prevent these collisions. The learner can recover margins from edits, split by aspect ratio and use previous fit errors to order hypotheses in the next task. This is a small test of a bounded learning mechanism. It establishes neither general recursive self-improvement nor aesthetic gains. No model weights were trained.

The selected production, layout and evaluation components come from KoroLiu and the original project contributors. This independent release excludes historical assets and the hosted platform. See [NOTICE](NOTICE), [components](docs/dependencies.md), [experiments](docs/experiments.md) and [contributing](CONTRIBUTING.md).

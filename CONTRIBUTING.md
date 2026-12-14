# Contributing

A useful contribution makes one specific editing decision reusable. Include a failed shot, a reviewed correction, a new subject and a nearby case where the edit must stay inactive. Use original or explicitly redistributable fixtures. Keep private production data, model weights, logs and credentials outside Git.

1. Run `npm test` with Node.js 22 or newer. The default tests do not need downloaded models.
2. For browser changes, run `npm ci` and `npm run smoke`. Set `TEST_EXPORT=1` to exercise MP4 download. See [dependencies](docs/dependencies.md).
3. For rendering or geometry changes, run `npm run verify` and inspect both aspect ratios in `out/verification/index.html`. Inspect the actual moving clips. Record failures as well as successes.
4. Keep the evaluation set separate from training. If a behavior or data change intentionally invalidates a frozen report, explain why, retain the previous result in Git and regenerate the evidence using [the experiment guide](docs/experiments.md). Label exploratory tests.
5. Describe the effect, commands, remaining gaps and provenance of any new material in your pull request. Retain [NOTICE](NOTICE) and [LICENSE](LICENSE).

The studio binds to loopback and is intended for local use. Do not expose it as a public rendering service. Avoid posting raw user material in issues.

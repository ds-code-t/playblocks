# Chat "build-4c-1221"

status: ended
purpose: Take step 4c of docs/plan.md: coverage, the templates and words no test uses, to completion
started: 2026-12-22T00:09:37Z
last seen: 2026-12-22T02:27:43Z
inbox mark: 2026-12-22T02:05:28Z

## Log
- 2026-12-22T00:09:37Z started: Take step 4c of docs/plan.md: coverage, the templates and words no test uses, to completion
- 2026-12-22T00:09:39Z claimed step-4c
- 2026-12-22T00:14:05Z Probing the 43 templates and 228 words on scratch pages; first faults: a Date Box, a Slider and a Progressbar, Header Filter and Sort Control by column, a th scope=row
- 2026-12-22T00:34:47Z claimed step-4c
- 2026-12-22T00:43:04Z 7 demo test files written (S62 to S68), the coverage map counts templates of several shapes; 3g's fixes taken in; next the full demo run, the always-run check, the docs
- 2026-12-22T00:55:32Z every template and word has a test; the demo's tests of every word have an e2e file of their own (src/config/consumer-words.e2e.ts); writing the docs
- 2026-12-22T01:15:03Z rebased; backbone, tsc and check pass; running the e2e files it touches before the push
- 2026-12-22T02:15:30Z rebased over 3b, 3h and 3m; the last checks run, then the push
- 2026-12-22T02:27:41Z released step-4c: every template and word has a test, asked for on every check; 34 lines that do something else than they say are listed under Bugs, each with a test expected to fail; pushed c94ce53f
- 2026-12-22T02:27:43Z ended: 4c done and on main; the full check passes; 28 of the faults it found have no step yet (told the lead)

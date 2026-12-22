# Chat "build-5v-1222"

status: active
purpose: Take step 5v of docs/plan.md, urgent: a field answers to its own label (climb in src/snapshot/wordsfirst.ts), to completion
started: 2026-12-22T12:36:39Z
last seen: 2026-12-22T13:26:46Z
inbox mark: 2026-12-22T13:46:24Z

## Log
- 2026-12-22T12:36:39Z started: Take step 5v of docs/plan.md, urgent: a field answers to its own label (climb in src/snapshot/wordsfirst.ts), to completion
- 2026-12-22T12:36:42Z claimed step-5v
- 2026-12-22T12:42:12Z Reproduced: the fault is wider than linked labels; words above a second column of fields type into the first (the "Last" Textbox is First), bare words in a field's own box name the next field, and a grid's title names the first column's box. All in climb in wordsfirst.ts; rewriting it with a test for each.
- 2026-12-22T12:46:56Z changed what step-5v touches
- 2026-12-22T12:54:58Z climb is replaced by src/snapshot/besides.ts: labels, order and drawn boxes together, right on 40 layouts tried; now its unit test, the e2e files it touches, and the demo's specs with fields.
- 2026-12-22T13:25:58Z npm run check passes; rebasing, then one more round of e2e files on the built package before the push.

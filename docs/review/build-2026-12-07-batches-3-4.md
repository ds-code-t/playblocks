# Build of batches 3 and 4 (2026-12-07)

Dan, 2026-12-06: "Can we just trigger the build for what we agreed on then?" Batches 3 (logs, pictures, timeline) and 4 (capture, video, reporting), locked 2026-12-06 19:57 and 21:11. Built by followup-1206 under the board claim `build-batch-3-4`.

## Not built, or built only in part (read first)

- **G76 not built.** `record.json` still carries `events`; the dashboard index and `runs log` still read them. Moving every reader to `log.jsonl` touches the indexer, the record tools and the dashboard at once, and nothing in this build needs it. Left to build on its own, with its own tests.
- **G92 in part.** Frozen pages, clips and the timeline are tied together (`flip.json` lists frozen pages by time; clips are cut from the timeline), but frozen-page capture keeps its own code. It has not been merged into the composite capture.
- **G32 C7 in part.** Desktop changes are seen at the next capture (deltas and an `appeared:` window picture after each desktop step). Live UI Automation events are not subscribed. They need a real desktop to tune (attended, Casita).
- **G101 in part.** The `pictureReach` setting (page, window, screen) is built. Desktop video was researched only and not built.
- **G98 in part.** Every Playwright call is logged, and the optional trace reader is built. Response bodies are not kept: that would cost memory on every response, and each content type needs its own masking rules. It can be added as a setting when wanted.
- **G99.** The ReportPortal block is now one settings-block definition among others (built in). Its values keep their old key, `reportPortal`, rather than moving under `services`, so existing projects keep working.
- **Attended, not tried on real machines.** Screen sharing (G102) and the `screen` reach run in tests on this Linux container only. The efficiency trial (G103) was not run with Claude or Grok, and its desktop tasks need Casita.
- **Still open with Dan.** Item 44 is held, item 10 is paused, item 17 needs its own session, and G104 (long-term history) is for the next build.

## What was built

| Gap | What | Where |
| --- | --- | --- |
| G82 | A single-test export carries the pictures it points to | `src/record-tools/ops.ts` |
| G83, G84 | Perceptual hash and palette per picture, page style fingerprint, kept in `index.db`; `shots similar` | `src/records/shots.ts`, `src/snapshot/style.ts`, `src/dashboard/similar.ts` |
| G85 | `visual.keepPictures` and `visual.score`, both on by default | `src/records/shots.ts`, `src/steps/settings.ts` |
| G86 | Part-of-screen pictures: `take a screenshot of <target> [with N px around it]` and the log step's `screenshot: { of, around }` | `src/steps/grammar.ts`, `src/steps/run.ts` |
| G87 | Each setting's name and description shown beside it; the stale `visual` help fixed | Workbench settings panel |
| G88, G89 | `log cut` and a worked example | `src/record-tools/logtools.ts`, `guide/debugging.md` |
| G90, G91 | One timeline per test: deltas, notable appearances (picture and composite, capped), the input track, Playwright calls | `src/watch/watch.ts`, `src/steps/watching.ts`, `src/records/entries.ts`, `src/records/evidence.ts` |
| G93 | Clips, and `check the clip "X" [at least N% alike]` | `src/steps/clips.ts` |
| G94, G95 | Workbench flipbook (insert a step after a frame), raw switch, layers, masked label | `src/workbench/site/app.js`, `src/dashboard/site/flip.js` |
| G96, G97 | No Playwright default set by PlayBlocks; every option of the installed version listed, and set or reset | `src/config/defaults.ts`, `src/config/pwconfig.ts` |
| G98 | `pw` entries for every Playwright call; optional trace reader for waiting logs | `src/records/reporter.ts`, `src/records/tracelog.ts` |
| G99 | Project settings blocks (`pb_settings/blocks/<key>.yaml`, secrets from the environment only) | `src/steps/settingsblocks.ts` |
| G100 | Whole-run mode streams each test's records back to the initiator | `src/records/streamback.ts`, `src/steps/machinesops.ts` |
| G101 | `pictureReach` page, window or screen | `src/steps/reach.ts` |
| G102 | View-only screen sharing to the Machines page | `src/remote/server.ts`, `src/workbench/site/machines.js` |
| G103 | Efficiency trial: four fixed tasks, `trial answer`, scored per task | `src/record-tools/trial.ts`, `guide/trials.md` |
| G37 | The complete copy forced per step (`completeCopy: failure | steps | never`) | `src/steps/run.ts` |

## Judgment calls (for review)

1. Every picture that differs by even one byte is kept; only exact repeats point at the first one (`keepExact` stays true and is now obsolete).
2. When the grid sees no change but the bytes differ, the exact share of changed pixels is given, with its box (never 0).
3. Areas that change by themselves count in the share and are also reported separately as `self`; the "big change" label, when set, uses the share minus `self`.
4. Part pictures are cut from a full-page picture, without scrolling. "With N px around it" adds a margin. There is no upscaled zoom: the viewers zoom.
5. "Score only" is decided per test (the visual settings are read at the end of the test), not per block.
6. `log cut` keeps 5 entries around the anchor by default. "Failure" means the last error or failed entry. "Noise" means folded repeats, never errors.
7. `shots similar`: "alike" means a Hamming distance of 10 or less out of 64 bits; "same colours" means a palette closeness of 0.8 or more. It updates the local index first, or uses another index given with `--index`.
8. Palette: 8 levels per channel and the top 6 colours, with the background taken from the edges. Closeness counts 0.8 for shared colours and 0.2 for the same background.
9. The style fingerprint comes from the foreground and background colours of each role in a composite. Today it is taken from failure composites and notable appearances; step composites come later.
10. On flat UI pages the dHash often has almost no bits set, so it is coarse, as agreed; the palette and style fingerprint carry "same app".
11. Clip score: 0.7 structure and 0.3 picture.
12. `completeCopy` takes three values: `failure` (the default), `steps` and `never`.
13. Stream-back sends each test's records when they are written, not entry by entry, in batches of about 8 MB. The machine writes only inside the results folder.
14. While the screen is shared, the machine shows a console line by default, not an on-screen window. Each share is logged and time-limited, and is off unless the machine's owner switches it on.
15. Playwright's internal calls are left out of the `pw` entries: those made from `node_modules`, fixtures and `test.step` wrappers.
16. Trace waiting logs are matched to calls by method kind and order; when the kind can't be told, the call nearest in time within 250 ms is used.
17. `pw`, `input` and `delta` entries are never folded as repeats.
18. A headless run with `pictureReach: screen` or `window` falls back to the page, with one log note.
19. A settings-block secret is read from `PLAYBLOCKS_<KEY>_<FIELD>` (upper snake case) unless its definition names another variable. Writing a secret in a file is refused.
20. Notable appearances: dialogs, alerts, status, tooltips, menus, listboxes, `aria-modal`, popovers, and fixed or absolute elements with a z-index of 100 or more. At most 20 checks per batch and 300 ms. A picture and composite are taken at most every 2 seconds.
21. The efficiency trial's tasks (why a test failed, a value used, a message shown for one second, a renamed button). Tokens are counted as characters / 4, and time is measured between answers.
22. The page sends no times (the R14-1 rule: nothing time-stamped passes through the page, where a page script could read it). Clicks, the wheel and notable appearances are timed when Node receives them, and a pointer path's points are sent as milliseconds before sending. The full e2e run caught this: the first version sent times from the page.

## Verification

- `npm run check`: types, lint, unit tests, the gaps test and the coverage checks all pass.
- The full end-to-end suite: 161 tests, 154 passed, 6 skipped (Windows, Linux-desktop and suite-order tests that do not apply here), 1 failed. The failure was the secret change-log test (R14-1): the new page script sent times through a channel a page script can read. It is fixed (judgment call 22), and that test, the timeline, flipbook and watch tests pass again. `npm run check` passes.

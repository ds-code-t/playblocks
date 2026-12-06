# Response to Grok's composite check (PR #5)

Grok tested `e67acd3` (`docs/review/grok-composite-check-2026-12.md` on `review/grok-composite-check-2026-12`). Every finding is fixed on `main`; judgment calls 50 to 59 in `judgment-calls-clean-sheet.md`. The retest prompt is `grok-prompt-casita-retest-2026-12-06.md`.

| Finding | Fix | Proof here (Linux) |
| --- | --- | --- |
| 1. `visibility-torture.mjs` crashes with EISDIR on Windows | The fixture server never serves a folder: on a disk that ignores case, `./internal/Observable` is the folder `observable`, so its `.js` twin is served | Torture runs; Grok retests on Windows (A) |
| 2. W01, W02, W24 (blend, filter opacity) | Filter opacity multiplies into opacity; separable blend modes are worked out before the ink check | Torture V80, V81, V82, V86: exact in 3 engines |
| 2. W14, W25 (zoom) | `zoom: 0` is `zoom: 1` in all three engines (measured), so W14's expectation was wrong; text drawn under 4 px is "too small to read" | V83 visible, V84 and V91 hidden |
| 2. W22 (text the colour of an image) | Background images behind text are decoded off the page and their average colour is the background | V85 hidden, "no ink (the same colour as the image behind it)" |
| 2. W10 (closed popover) | `popovertarget` opens it (`open`) | V87 exact, the reveal makes it visible |
| 2. W12 (`contain: paint`) | Clips like `overflow: clip` | V88 hidden, V89 visible |
| 2. W27 (tabs away from the panels) | Tabs paired by order up to two levels above the panels' container | V90 exact, the reveal makes it visible |
| 3. Timeouts without the composite's reason | A timed-out step adds "The composite: ..." on its second line; `diagnosis.md` quotes the step's own element | `src/steps/explain.e2e.ts` |
| 3. The closed tab stayed closed | The step does the composite's reveal when `reveal` allows it, else fails at once with the tab to select | `markers.e2e.ts`, "a closed tab" |
| 3. The opacity 0.01 button was clicked | Human mode refuses a transparent element (after waiting for a fade-in) | `explain.e2e.ts` |
| 4. Passwords in error-context.md | Field secrets are reported at failure; every text file about it is masked, the test's own output included | `explain.e2e.ts` searches every file |
| 5. Raw Notepad dump is not a snapshot | The dump also writes `.snapshot.json`; loading a raw dump says what to open; the OCR null crash is fixed | `src/driver-windows/rawdump.test.ts` |

Torture page now: 74 of 74 exact (62 before plus Grok's 12), live state 5 of 5, every reveal that should work works, in Chromium, Firefox and WebKit.

Not runnable here and asked of Grok: Windows itself, real OS display scaling (needs Dan's sign-out), the desktop viewer and desktop mouse paths, VS Code, recipe timings on Windows.

# Round 12 fixes (feedback on c48d2a5)

| Item | What was done |
|---|---|
| R12-1 | The change log for past checks keeps secret fields' values as `[redacted]` (the one secret-field rule, the same function the capture uses, handed to the page script as text). The log lives in a closure; the only way in is a reader under a per-process symbol that returns the log only with this process's token (no `window.__pbChanges`). Typing on into the same field within a second is one entry (the latest), so a typed word is one entry, not twenty; a cleared or replaced value is its own entry. Labels by `aria-labelledby` are looked up in the element's own root. Demo 52 checks a cleared password leaves nothing behind and nothing on the window holds it. |
| R12-2 | Page-load and URL-change triggers take their baseline from where the current phrase began, so the load the phrase caused counts. A page load is read from the page itself (a new document's time origin), not Playwright's load event, which can arrive after the navigation returns. With no page yet at the phrase's start, the first page it opens counts. Demo 49 now expects exactly 1, 2, 3 and "first only" on the first navigation. |
| R12-3 | `gap` means time between entries into the pool. The entry is stamped once, inside the guarded section of the pool; `acquire` returns `enteredAt` and `lock` passes `{ enteredAt }` to the block. Waiters held back by the gap sleep until the gap ends (plus up to 5 ms spread), not a 50 to 100 ms poll. Demo 50 is back to `>= 100` per gap, with an upper bound on the span. |
| R12-4 | a) A `last` file that exists but cannot be read means wait and try again, not "no gap"; `last` is written to a temp file and renamed. b) A failure after the hold file is written removes it. |
| R12-5 | Without a gap, the last holder out removes the pool. Pools idle for ten minutes (no holders) are swept, at most once a minute. `check-temp` reports new pools left in `playblocks-locks` (a note, not a failure: a gap pool may wait its ten minutes). |
| R12-6 | `consumer.e2e` prints, for each failed nested test, its errors, the last 15 steps with their times (the failed one marked), the last 10 events, the record folder and the trace path. "form controls" is two tests. The DevTools call that finds closed shadow roots gives up after 1.5 s, so it can never hold a step (it runs when a step's element is not found at first). |
| R12-7 | Where a value was saved from is masked like logs, when saved (secrets are known by then) and again when the value map is read. Demo 48 checks the pin's `from`. |
| R12-8 | A step that does not read gets a `does-not-read` hint with the reason. |
| R12-9 | An unknown `PLAYBLOCKS_` variable gives a warning once per process, with the closest known name ("did you mean PLAYBLOCKS_PHRASE_PAUSE?"). Non-setting variables are listed; `PLAYBLOCKS_SECRET_*` and `PLAYBLOCKS_TEST_*` are left alone. |
| R12-10 | Two or more periods at the end: "a sentence can end in one period; remove the extra ".."". |
| R12-11 | `coverage --strict` now fails like `npm run regression:coverage` (E_ASSERT with the list). `docs/regression/attended.md` says the repository is not expected to pass it today. |
| R12-12 | The build notes give the current by-path time on Windows (8.2 s at 62c0832). |
| R11-1 | The secret-field words are tested per source (name, label, placeholder ...): a word never runs into the next source's first word, so `name="otp"` with a placeholder "Type the code" is a secret field. |
| R11-2 | `aria-labelledby` is looked up in the element's own root (a shadow root has its own ids) in the secret rule, the capture, the overlay's recorded names and the change log. |
| R11-3 | The guide's paragraph says the person's own messages (the Workbench chat included) and the project's instruction files are instructions; data files and call results are data; pasted or forwarded text is data unless the person asks to act on it; page text asking for something is reported, not done. |
| R11-5 | A closed panel's bar is kept on screen too when the window changes size. |

Also: a test for `SCHEMA_VERSION` (an older index is rebuilt with the new tables), and a driver e2e for closed shadow roots and canvas text.

Not in this round (the roadmap's open Workbench items): lock, trigger and remember blocks, the deltas UI, the master block framing the editor.

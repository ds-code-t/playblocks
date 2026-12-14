# Agent efficiency audit (2026-12-14)

Windows + Chrome. Measured on this machine while isolating the Notepad close failure with the live session (`step` on the session host). Proposals are for Dan. Nothing in the proposal list was built except the instruction text named under "Built in this pass", which is a small fix inside the locked guide design.

Times are wall clock. Token estimates are reply bytes divided by 4.

## What an agent loads first

| What | Bytes | Tokens (about) | When |
| --- | --- | --- | --- |
| `agents guide` (the first page, one envelope) | 6972 | 1743 | Every new agent, once |
| `guide/README.md` on disk | 6678 | 1670 | Same page, without the envelope |
| `guide/debugging.md` | 5704 | 1426 | Only when isolating a failure |
| `guide/strategies.md` | 2874 | 719 | Only for a wide failure |
| `ops` (the group index, 15 items) | 1996 | 499 | When the tool name is not known |
| `ops --all` (290 operations) | 57216 | 14304 | Do not load this up front |

`ops` is already the layered map: groups first, `ops <group>` for one group, `ops <operation>` for parameters, `ops --all` for everything. The first page already says that. Loading `ops --all` costs about 29 times the index.

`AGENTS.md` in this repository is about 8320 tokens. A consumer project does not get that file. It gets the pointer in `src/cli/agentguide.ts` (under the 1200-character limit the test enforces) and the guide in the package.

## Live session, measured

Notepad was already open. The session attached with `session start --window "Untitled - Notepad"`, so stopping the host does not close it.

| Call | ms | Bytes | Result |
| --- | --- | --- | --- |
| `session start --window "Untitled - Notepad"` | 2500 | 86 | attached |
| `snap` | 346 | 960 | 29 outline lines, title in the head, 42 visible |
| `snap --max 30` (same session, next call) | 46 | 959 | the outline was already under 30 lines |
| `find the "Close" Button --limit 5` | 78 | 64 | one hit |
| `step` maximize the window, `--timeout 8000` | 567 | 75 | ok |
| `step` minimize the window, `--timeout 8000` | 687 | 75 | ok |
| `step` close the window, before the position fix | 8600 | 178 | `E_ASSERT`, the window still open |
| `session start --app calc.exe` | 5752 to 5797 | | a window this session could close |
| `snap` on Calculator | 329 to 332 | | title `Calculator` |

The Notepad outline is already a small reply. `--max` did not shrink it further because the window's outline is 29 lines. `find --limit` is smaller still. A failing `step` is one short envelope: code, message, and the possible cause when the runner has one. That is the right shape.

Calculator's frame is three windows that share the name `Calculator`. `close the "Calculator" Window` is ambiguous in one short error (48 to 175 ms). `close the 1st "Calculator" Window` used to drop the ordinal and raise the same error. That is fixed (C67). Maximize of the 1st window then failed with "element is not on screen" (the ordinal picked an inner window). That was not changed.

## Tools that exist, and what they cost an agent

| Tool | What it is for | Measured here | Useful for one failure |
| --- | --- | --- | --- |
| `session start` / `snap` / `find` / `step` | Live browser or desktop | See the table above | Yes. One sentence, one envelope, session stays open |
| `ops` | Which tools exist | 499 tokens, 629 ms | Yes, as the index. `ops --all` is the thing not to load |
| `agents guide` | First page, then a chapter | 1743 tokens | Yes |
| `runs summary`, `runs diff`, `signals first` | A finished test | Not timed in this pass | The guide's isolate list points here |
| `search find` / `search narrow` | Logs, snapshots, pictures | Not timed in this pass | The first page already starts here |
| `shots diff`, `shots similar`, `shots timeline` | Screenshot change | Not timed in this pass | Named in `guide/debugging.md`. Not re-measured |
| `log cut`, `log get`, `log tree` | Dense logs through an index | Not timed in this pass | The debugging chapter already says to cut first |
| `eval`, `cdp`, `network`, `logs` | Full access | Not called on the live Notepad | Available with `--mode full`. Human mode is the default |

## Slowdowns, ranked

1. **Closing a minimized window used a stale box** (fixed, C66). The close step then waited out its whole timeout (8.6 s) and reported the window still open. The click had landed in the window and missed Close.
2. **`close the 1st "Name" Window` dropped the ordinal** (fixed, C67). The agent retried with an ordinal and got the same ambiguous error. That costs a round trip and hides the real control.
3. **`session start --app` on a program that is already open still marks the window as launched.** Stopping the session closes it. On Windows 11 Notepad that is one window for every tab. An agent isolating a failure can discard tabs it did not create. The guide now says to attach with `--window` unless the window is the agent's to close.
4. **Opening Calculator took about 6 s.** Notepad attach took 2.5 s. A live loop is fast after that (snap 46 ms when the tree is warm, find 78 ms, a title-bar step under 1 s).
5. **`ops --all` is 14304 tokens.** The index is 499. An agent that lists every operation up front spends the context the index was built to save.
6. **`AGENTS.md` for this repository is about 8320 tokens** before any code is read. The consumer pointer stays short. This file is the build contract, not the consumer guide.

## Built in this pass

- The first page of `guide/README.md` tells an agent to keep a session open and rerun one sentence, with `--mode full`, and not to close a window it did not launch.
- `guide/debugging.md` starts with the isolate questions and the one call that answers each.
- `AGENTS.md` Current state has the same fact for agents working in this repository.
- The consumer pointer (`src/cli/agentguide.ts`) names `step` and `--window` in one sentence. The pointer stays under 1200 characters.

## Proposals (not built)

Each line is a proposal for Dan. The example call is the shape, not a new operation.

1. **Snapshot diff as one call.** `snap diff --from s1-1 --to s1-2 --max 20` returns only lines that appeared, changed, or vanished, with refs. Today an agent snaps twice and compares the outlines itself. The outlines are small on Notepad (about 1000 bytes), so this is a convenience, not the top cost.
2. **Say when the window is minimized in the snap head.** The head has title, file, visible, and reachable. It does not say minimized. A close after minimize was the bug above. `snap` could add `window: minimized` when the root is parked.
3. **`step` could return the outline line of the element it acted on.** The envelope is 75 bytes on success and does not say which ref was clicked. A failing close would be faster to read if it included the ref and the box. Keep it one line.
4. **Screenshot change as a query.** `shots diff <run> --step 4 --since 3` already exists for a finished run. A live twin, `screenshot diff --session s1`, would say percent changed and whether it is a small shift or a new window, without returning the PNG. Do not put the PNG in the reply.
5. **Failure cascade as a query.** `runs summary --run <r>` then `signals first` is two calls. A proposal: `runs cause <r>` returns the first failing step, the earlier step it diverged from (from `runs diff`), and the first signal, and nothing else.
6. **Do not mark an already-open window as launched.** `open the "Notepad" App` sets `launched` even when the window was already there, so `close the App` closes someone's tabs. Proposal: launched means this session started the process. Attaching sets launched false (C3 already says a found window stays open). This would change `45-windows-apps`, which asserts `launched` is true. Needs Dan's word before a code change.
7. **A second Notepad window for tests.** Windows 11 Notepad is one window. A test that must close a window cannot do that safely while a person has unsaved tabs. Proposal: a test-only way to open a window that is not the person's, or the close check keeps using a clean Untitled and refuses otherwise (what the Notepad title-bar test does now, C65).

## Not measured this pass

Firefox, WebKit, Linux, and macOS. Lighthouse (`audit`) and a browser `cdp` call were not timed. Screenshot hashes and the dashboard history were not re-queried; the operations exist and the debugging chapter already points at them. A test was not built dynamically in the Workbench in this pass. The consumer suite was not run, because `45-windows-apps` closes the real Notepad and that window had unsaved tabs.

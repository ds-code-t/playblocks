# Open items

Everything still open, easiest first within each section. Strike an item in the same commit that closes it. Nothing here is history: a closed item is deleted, and `git log` says when and why.

## Being built now (locked 2026-12-14 evening)

The design is in `docs/design.md`; these are the parts not built yet.

1. `next` and `previous` as positions (`after it`, `before it`; tabs to the right and left of the current one). Dialog steps answer the dialog that is open or that the phrase before opens. The `page blocked` trigger answers a dialog the moment it opens.
2. The leftover check in `npm run check`: every word in a step sentence is defined by the grammar, no retired form remains, and no file points to a file that does not exist.
3. `given` lines: they stack above a step and fuse into it. `whenever` lines: they stack and fuse into one block that wraps the steps nested under it, collapsible to one line. Hooks become `whenever` conditions.
4. Settings and profiles are one thing. A block's own settings are an unnamed profile; the master block is the root profile; run-wide settings are allowed only on the root profile and the launch block; simple settings are one-field blocks; a locked PlayBlocks defaults block sits above the master. Signals, secret fields and services are defined in profiles. Triggers are `whenever` blocks.
5. Every workspace has one root block that cannot be deleted; opening an entry is the same click everywhere. The Definitions tree is profile > group > entry. Loose blocks are kept in the file inside `parked(...)`, never run, shown greyed.
6. A recording's stop collects late events. `state.digest` in human mode holds only what a person can see.

## To decide with Dan

- Q1 of the GUI plan.
- Whether `where` (`the Cell where the text is "Ann"`) is needed beside `with`. Change nothing until Dan decides; look at it after the GUI and direct-use testing.
- `letters only` as a comparison adverb (a grammar decision; the Workbench menus offer every adverb the grammar has).
- Rows answering to their first cell; a lookalike in a renamed row (today a row matches its whole name, and a lookalike in a renamed row is reported gone).
- Data: expressions beyond plain JSONata, get-and-save chaining.
- Calls: WSDL-generated SOAP calls; GraphQL, gRPC and queue adapters.
- Overlays on desktop apps through a see-through window.
- Workbench: dashboard search, versions and links; business entities; Workbench settings; memory while paused; call overlays and the payload editor; the Windows by-path slowness.

## Features with no wording in the grammar: give each a wording or remove the feature

The runner still has these, but no step sentence reaches them:

- Keys per system: `press "Meta+A" for Mac, "Control+A" for Windows and Linux`.
- Room around an element screenshot: `take a screenshot of the "Total" Section with 20 px around it`.
- `switch to the desktop`.
- Linked maps: `save "{{x}}" as a linked map "seen" under "login"`.
- Running a flow with a profile or in the background: `run flow "Greet" using the "admin" profile in the background`; a map after `with` (`run "Sign in" with "{{users.admin}}"`).
- `ensure "Hi {{x}}" is fully resolved`.
- Attribute checks: `ensure the "Name" Textbox has the value attribute "Ada"`.
- Pattern gets: `get "ref" matching "R-\d+" … from "{{email}}"`.
- Actor sentences: `User Alice clicks the "Save" Button`.
- Durations in other units: `wait 250 milliseconds`, `wait 2 hours`.

## To build

- A phase before the GUI work: `spec.tree` and `spec.scope` (block structure and scope for agents), `grammar.card` and `grammar.suggest` (the grammar at a glance, rough words to exact words); then the plan's GUI phases (play and the playhead, no modal confirmations, one rule for opening parts, the light snapshot with a change counter).
- The launch block sits between the master block and every test, edited in place in the frame (today a form in the Profiles dialog).
- A nested profile's element types say which profile defines them in `profile.effective`.
- A size and time budget for `wb.snap`, set from a measured Windows run.
- Removing a part of a long query in place with × on hover.
- Marks on the dashboard and ledger pages (`wb.mark` reaches only the Workbench window).
- `guide.walkthrough` and `demo` with `wb:` targets in the Workbench window.
- The agent's lock-out of the Workbench window (it covers the page only).
- A chat message that carries its own anchor.

## To run by hand (Windows, attended)

- The next direct-control round on the Windows laptop: the Phase 69 runs (the two-run stale-baseline test; the consumer test twice, once changed) and `watch` leaving out the agent's own input. Kept apart from the GUI run so a failure is easy to trace.
- The desktop reruns that open and close their own Notepad window (`45-windows-apps`, `notepad.e2e`, `graft.e2e`, `44-desktop-apps`).
- Attended Windows checks W02, W06, W13 (display scaling at 125% and 150%: needs Dan's permission to sign out), W14 (elevated window), W15 (hard-killed host); `paint~` on a scaled screen.
- Composite C6 per-node pixel check and C7 desktop events, tuned on a real desktop.
- Remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, whole-run mode with a real runner.
- Real Pega markers (UI-Kit, Cosmos, Constellation) from a page census; needs a real Pega app.

## Tech debt

- Mac and Linux desktop control: the Mac backend's first real run, a Linux and Mac full regression, composite C5 on Linux and the Mac helper's bulk read.
- Split `src/steps/run.ts` and `grammar.ts` by verb family; features short of a test on every surface.

# The Workbench and working with the person

`npx playblocks workbench` opens it (an app window). It is also the hub for CLI and MCP calls in this folder, so you and the person share sessions.

- **Sessions**: `session_start <url>` (or `--app`/`--window` for a Windows app), `snap` (an outline with refs), `find` / `find_explain`, `act`, `reveal`, `wait`, `screenshot` (`--of <ref>` for one element, `--around <px>` to grow it); full access: `eval`, `cdp`, `network`, `logs`, `watch`.
- **Other sizes and devices**: `resize <width> <height>`, `device desktop|tablet|phone` (or any Playwright device name), and `variants` (the page's own media conditions, read from its style sheets; `--try` applies each and lists what appears and disappears). `snapshot viewer <snapshot.json>` writes the picture with the boxes for a stored snapshot; a failure's diagnosis has `viewer.html`.
- **What an app's profile learns**: `profile learn <snapshots...> --app <App> --env <dev|qa|...>` finds which attributes are unique and stable in which environments (a test ID seen only in dev is unsafe for QA), and the app's repeating groups and Sections; written on the app's profile block (`profiles/<App>/profile.ts`): `attributes: { trust, distrust }`, an ordinary setting you may edit (an attribute you placed stays there), and the evidence under `learned:`; an old `apps/<App>/profile/structure.yaml` is migrated. With that profile in force (setting `profile`), re-finding rests only on trusted attributes; each fallback to text, labels or position is an info line in the run log, a warning `identity review:` with `profileEvaluation` on (for vetting a new profile), and a step naming a distrusted attribute warns. `settings network` is the network doctor.
- **Talking**: `chat_send`, `chat_wait`, `chat_read`; `ask` (a question with choices; the answer arrives as an event); `events_wait` gathers what the person did in one call.
- **Showing**: `guide_place` (highlights, labels, arrows, spotlight), `guide_walkthrough` (one step at a time, with "Do it for me"), `point` (the person clicks an element for you), `demo`, `guide_clear`. On a desktop app the chat window guides the person by default; `guide_mode overlay` (or the `desktopGuide` setting) draws `guide_place` items and question cards over the app instead, in a see-through window that lets clicks through and never takes its focus (Windows; answers still come from the chat window).
- **Control**: `control_take` / `control_release`: only one of you drives at a time.
- **Recording**: `record_start` / `record_stop` turn the person's actions into sentences.
- **Breakpoints**: "Pause here" on a block; `pause_state`, `pause_resume` (continue, step, stop).
- **Runs**: the Run view shows a past run read-only, the saved page beside what the run saw, and a Diagnosis button for failures.
- **Audits**: `audit` (one page now), and the audit toggle on a block (Lighthouse from the block's start to its end, Workbench runs only).
- **Panels**: Steps | Picture, Code, Query, Map, Profiles (the config's Playwright projects and your own preferences), Settings, Log, the dashboard.
- **Workbench API**: every GUI action is an operation over `POST /invoke` on the hub; anything the person can do there, you can do through the CLI or MCP.
- **The palette**: elements the person picked on the page (`palette_list`, `palette_add`, `palette_clear`), ready to drop into steps.
- **The overlay**: `overlay_inject` puts PlayBlocks' panel into a page explicitly (control tier, Workbench only; normally the Workbench does it).
- **Offline snapshots**: `snap` saves each snapshot; `snapshot_query`, `snapshot_outline`, `snapshot_node` and `snapshot_replay` work on saved ones without a browser.

# Open items

Everything still open, easiest first within each section. Strike an item in the same commit that closes it. Nothing here is history: a closed item is deleted, and `git log` says when and why. The next body of work is `docs/plan.md`.

## To decide with Dan

- The examples gallery holds four examples (an inline if and else, an if over nested steps, a query with parts, checks). Fill it for every block kind once Dan has judged the look.
- Judgment calls in the step blocks (2026-12-15), for review: an if with nothing after it is written `if X then:`; a dragged block opens no L under a plain step (nesting needs the colon, so a step is never nested by accident); a line whose last phrase is dragged away goes too; a phrase dropped on a filled slot goes in front of the one there; a query folds when it has a part or is longer than 34 characters; the Explorer's Tests tab shows test files only, with flows, element types and data in tabs of their own and the duplicate mode icons on the left rail gone.
- Judgment calls in the panels round (2026-12-16), for review: the Explorer collapses with "«" in its header and leaves a rail on the left with "»"; the Inspector and the Chat leave a rail on the right; the top bar's panel buttons are gone (the View menu and Alt+Shift+1, 3, 4 stay); the toolbox's groups are "Build a step", "Test and group blocks", "Flow and call blocks" and "More blocks"; the block search button reads "Find a block"; clicking a test file opens it and shows its tests (the + box only folds); the data editor is one tab for every data file, with one Save for all edited files; a data file's undo is kept for the session in this browser tab only; a file put back exactly as saved counts as unsaved no more.
- Judgment calls in the profile editor round (2026-12-16), for review: the Inspector's tabs are Profile (first, open by default), Page, Record, Palette and Info; element types are a kind of the profile editor, so the Types tab is gone; the canvas has no toolbox column (Blockly's is kept with no width, only as the anchor its flyouts open from) and the "blocks" kind lists the block groups, a click opening one beside the canvas; the kinds are grouped Toolbox, Steps, Things, Run, Grammar and Program, the last two folded until opened; the list shows own entries first, then inherited, then built in, alphabetical within each; the strip's ＋ makes a profile in the project and "New profile from this" one inside the profile shown; "＋ Profile for this test" names it after the test file and switches it on with `profile('<name>')` as a code line at the top of the open test; Switch off is offered for words, element types and value types, and lists up to 30 of the lines that use it before asking (the operation finds up to 200); a setting shows its value and is set with "Set here" in the details; Copy from… copies the ticked entries of the kind shown; "Keep both" on a clash copies the chosen parent's version under a new name and settles the clash to the other; the profile map is a layered drawing, solid lines for a profile inside another and dashed for an include, a clash dashed red; View ▸ Project overview replaces Settings ▸ Master block and lists the tests (not the flows) inside the master block; a dragged entry joins the nearest step within 60 pixels, else it lies loose; a profile's definition files (`*.selectors.yaml`, `grammar.json`) open from Files as code, and an XML file in the data root opens under Other files, since references read YAML and JSON only; a profile's verb ways, shortcuts, program names, icons and causes are kinds of the profile editor (under Steps, Things and Run).
- Judgment calls in the gaps round (2026-12-16), for review: switching off is one operation for every kind (`defs.change --action off`), written where the kind lives: a word, element type, value type, template or word kind through the profile's grammar (`remove`); a kind kept in a map of the settings block (signals, whenever rows, verb ways, shortcuts, programs, icons, services) as the value "off"; one kept in a list (causes, secret fields) as an entry that replaces it by name with off; a setting, which always has a value, gets PlayBlocks' own value there ("Use PlayBlocks' default here"); operations are the program's and are never switched off. What rests on what is switched off goes with it unless it is given again: a word's variants (click takes middle-click and the rest), a kind's words and its templates. An element type is taken out only through the grammar: `categories.remove` and the effective view's entry delete are gone, and the catalog drops a type the grammar of a profile in force takes out. A profile's verb ways, shortcuts, programs, icons and causes are kinds of the registry, the built-in shortcuts, programs, icon meanings and causes listed as PlayBlocks'.
- Judgment calls in the look of the steps (2026-12-15), for review: Text is the view a test opens in (the choice is kept per browser); the role colours (action green, a quiet action such as save, wait or log sage, check orange, if and else violet, `in …` cyan, loop pink, a thing blue when acted on, a reference teal, text in brown); the regions (if violet, else slate, `in …` cyan, loop pink, inside what a colon found blue), only the innermost shown; a phrase is warm from 1 second, slow from 3 and very slow from 8 (a step from twice that), amber then a pulsing deep orange, red only for a failure; the badges sit on a phrase's lower edge; a thing's name and a text value show without quotes.

- Whether "Edit the original" is offered for a definition shipped with PlayBlocks. Recommended: no (editing makes a copy; the installed package is never written to). It stays offered, behind a warning, for a definition a project profile owns.
- Whether `where` (`the Cell where the text is "Ann"`) is needed beside `with`. Change nothing until Dan decides; look at it after the GUI and direct-use testing.
- `letters only` as a comparison adverb.
- Rows answering to their first cell; a lookalike in a renamed row (today a row matches its whole name, and a lookalike in a renamed row is reported gone).
- Data: expressions beyond plain JSONata, get-and-save chaining.
- Calls: WSDL-generated SOAP calls; GraphQL, gRPC and queue adapters.
- Overlays on desktop apps through a see-through window.
- Signing the Windows helper: SignPath Foundation's free signing for open-source projects (they review a project before accepting it). Until then it ships unsigned, which strict Smart App Control or App Control machines refuse.
- Release builds run on Windows (a Windows CI job, or Dan's machine), where `npm run build` compiles the helper with Windows' own compiler; `npm publish` refuses a package without a current helper (`scripts/check-publish.ts`).
- Workbench: dashboard versions and links; business entities; Workbench settings; the Windows by-path slowness.
- The address city check needs ZIP-to-city data; GeoNames is CC BY 4.0, which is not on the licence list.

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
- A count word in front of an action's object: `click at least 2 Checkboxes` (a bare count reads: `click 2 Checkboxes`).
- A how-many word in front of a list: `the Paragraph contains none of "error" "failed"`, `at least 2 of "a" "b" "c"`.
- The in-chain test: `the Row with every Cell checked` (at least one Cell, all checked).
- Parts compared with `where`: `the Textbox where the label is "Name"`, `where the identifier contains "Case"`.
- A value filter in a description: `the Cells with a duration less than 2 hours`.
- Pattern matches of a value: `the /\d/ matches in "order 123"`, `the phone matches in "{{text}}"`.
- A comparison modifier of the project's own in a step: `"Cafe" ignoring accents`.

## Locked, not built

Value types and the grammar's definitions, on the one registry of definitions:

- Tolerance, `about`, a format for comparison and a default unit as parts of a value type's definition: `10:05:30 equals 10:05` as minute-time; `the Price is about $10`. Only `within N` exists today.
- Conversions from definitions: each variant maps to its parent and back, siblings convert through the parent, any type converts to any other through its text and the target's recogniser (`{{c}} hex`, `{{x}} date text`). Today `convert()` is a fixed switch.
- Units as variants of their value type for sizes, lengths, money and percentages, as duration already does.
- The colour value type: RGB plus transparency, compared by perceptual distance, the nearest CSS colour name on request, a swatch block with a picker.
- Word tags: many per word, a tag library per profile, a "shown in menus" switch, hidden locked tags such as `metadata` that `it` and `them` skip.
- Caching chosen in each definition: once per loop pass, per parent step, per test, or for a time.
- A comparison modifier has three names: the adverb a step writes (`loosely`), the meaning's name (`ignoring case`, which the `comparison` setting takes) and the runner's stored value (`ignore-case`). Key the meaning by the adverb, the registry's word.
- The describe module still reads a description itself (`parseDescription`, for agents' `find` and the selection queries): fold it into the backbone's reading.

The editor:

- The look of nesting and folding: thin walls at rest, a click thickens a piece and its containers, a double-click folds a piece into a pill, a line's nested steps fold behind an arrow ("2 steps").
- Per-term allow-lists: defining a term shows the editor's menus with a check box on each entry; both sides must allow a pairing; a refused one is greyed with its reason ("the Textbox does not accept checked").
- A typed word that matches nothing offers "define 'Promo banner' in …", starting at the current flow and warning for a wider scope; until defined, the step is marked and does not run. Words defined outside the current scope show as greyed suggestions with where they live.
- With a block selected, toolbox blocks that cannot attach are greyed with the reason; while dragging, the slots that would take the block light up.
- The query view: clicking a query draws what it means on the page (nested boxes for `in` and `with`, the picked item lit, the claim last). The query object itself (one outlined block, folded with its parts, opened in place) is built.
- Dead-code shading: a step that can never run (under `for no`, an else after `if true`) is shaded, with the reason on hover.
- Unused names: a name given with `as` that nothing uses is flagged.
- Deltas on references: the pill keeps its own colour; editing asks "change just here / make my own copy / edit the original"; the changes show as a tree (the library side exists).
- A lock block that wraps steps, with its key, slots, gap and weight (the runtime exists).
- Snapshot provenance shown as colours in the overlay (a node from pixels or a suspect node tinted).
- Exporting any profile or block's resolved view as a standalone root profile, each item's origin kept as a note.
- Removing any part of a query in place with × on hover (today its menu takes off the last part).
- A value in a step is a text block: the reference picker of the pills (the data tree, layers, defaults, kinds) is not on it yet, nor the coloured outline of an external reference.
- Colour by what an action acts on (Dan: an action's colour shaded by the type of its subject and object): not built; an action's colour is its verb's (working the page or quiet).
- The live sweep moves with the phrases a run reports; a phrase that reports nothing of its own (an if's condition) is passed over without its light.
- An adverb or option on a phrase (`loosely`, `within 0.01`, `to the test`) offered from the phrase's own menu, each read by the grammar first; today it is typed into the line or comes from the gallery.

Agents and the Workbench window:

- The data editor edits YAML, JSON and XML; a data file in TypeScript (data/plans.ts) opens as code. Adding a key with a nested object or list is done by adding a key and typing JSON, not yet from the menu.
- Human mode cannot drive the block canvas: the toolbox's groups and the blocks are not on the outline's list of targets, and there is no click at a point on the screen, so a human-mode session on the Workbench stops at the canvas (found walking through the Workbench in human mode, 2026-12-15).

- A size and time budget for `wb.snap`, set from a measured Windows run.
- A nested profile's element types say which profile defines them in `profile.effective`.
- Marks on the dashboard and ledger pages (`wb.mark` reaches only the Workbench window).
- `guide.walkthrough` and `demo` with `wb:` targets in the Workbench window.
- The agent's lock-out of the Workbench window (it covers the page only).
- A chat message that carries its own anchor.

Capture, records and runs:

- A desktop app's dialog that Windows places outside its owner's window (a message box centred on the monitor) is `reachable` with `~resize`, not `visible`, because the app window is the viewport: judge an owned window against the screen, so `ensure the Dialog is visible` holds while a person sees it.
- A check with a quantity in a desktop app (`ensure no Dialog is visible`, `every`, `any`, a count) is checked as the first match only (`src/steps/ondriver.ts` `check`): give it the browser runner's quantified rule (`runQuantifiedCheck`), through the same predicate.
- Tier on every step: each step records the tier it ran at, steps are tagged with the tier they need, and a step needing more than its effective tier fails clearly. Waits on the page-access levels.
- The recorder and shield in an isolated world in every frame, so input is caught in sandboxed frames that run no scripts.
- The complete copy's self-check: compare it with a screenshot of the live viewport and mark it unreliable for positions and pictures past a threshold.
- Composite C7: facts cached per node with a dirty bit and a generation; evaluation stops early when nothing changed.
- A heap safety valve: when memory runs low, the largest saved values move to disk; the threshold is a setting.
- Large files from a remote machine: the fingerprint first, the file only when the starting machine lacks it.
- Live reporting: a block that sends results to an always-on dashboard server as they happen.
- Dashboard, later: lazy loading of a large hosted `index.db` over HTTP range requests; a Perfetto trace export.
- Certificate tools for agents: read the machine's proxy and certificate settings and fetch the chain a site serves (read-only); trusting a fetched certificate needs a person's approval and is recorded.

Platforms:

- OCR on macOS through Vision, and PP-OCR as an optional download (only Windows OCR exists).
- The macOS "system" proxy reads the Mac's own network settings.
- Firefox closed shadow roots through WebDriver BiDi `locateNodes`.
- Small experiments: Wayland on Linux, Firefox's WebDriver BiDi, Mac CI permissions.

## To run by hand (Windows, attended)

- The next direct-control round on the Windows laptop: the Phase 69 runs (the two-run stale-baseline test; the consumer test twice, once changed) and `watch` leaving out the agent's own input. Kept apart from the GUI run so a failure is easy to trace.
- The desktop reruns that open and close their own Notepad window (`45-windows-apps`, `notepad.e2e`, `graft.e2e`, `44-desktop-apps`).
- Attended Windows checks W02, W06, W13 (display scaling at 125% and 150%: needs Dan's permission to sign out), W14 (elevated window), W15 (hard-killed host); `paint~` on a scaled screen.
- Composite C6 per-node pixel check and C7 desktop events, tuned on a real desktop.
- Remote machines on real VDIs, the GitHub check with a real token, a Selenium Grid machine, `machine.install` as a standard user (the login task without administrator rights), and a whole run (`machines.run`) cloning a private repository with a real token.
- The Windows helper (`playblocks-win.exe`) in place of the PowerShell script: the desktop reruns above, OCR, the overlay, paste, an elevated window, and Norton's reaction to the new program on Casita; built there by `npm run build` with Windows' own compiler.
- On a real Mac: an app opened with its own arguments and environment (the Mac helper's `open -a … --args`, `--env`), and pictures through `screencapture` started from an argument list.
- On Casita, the shared path utility's tests with real Windows paths (`node --test src/paths/paths.test.ts`: the awkward folder name and the command-line quoting read back by Windows).
- On a scaled screen (125% or 150%) and with two monitors of different scale, the helper's real-pixel measuring lines up boxes, clicks and pictures (W13).
- Real Pega markers (UI-Kit, Cosmos, Constellation) from a page census; needs a real Pega app.

## Tech debt

- Mac and Linux desktop control: the Mac backend's first real run, a Linux and Mac full regression, composite C5 on Linux and the Mac helper's bulk read.
- Split `src/steps/run.ts` and `grammar.ts` by verb family; features short of a test on every surface.
- The lexicon's writer joins two filters with `and` (`the Element containing "Open" and that is a Row`), which the grammar refuses; the grammar's form has no `and` there.
- An operation's example is its call shape unless it gives its own (`example` on `defineOp`); give the most used ones a real example.
- Code comments still carry dates, batch numbers and decision labels ("batch 26", "G116", "held 2026-12-12"). They are history; rewrite each comment to say what the code does when the file is next touched.

# Open items

Everything still open, easiest first within each section. Strike an item in the same commit that closes it. Nothing here is history: a closed item is deleted, and `git log` says when and why. The next body of work is `docs/plan.md`.

## To decide with Dan

- The examples gallery holds four examples (an inline if and else, an if over nested steps, a query with parts, checks). Fill it for every block kind once Dan has judged the look.
- Judgment calls in the step blocks (2026-12-15), for review: an if with nothing after it is written `if X then:`; a dragged block opens no L under a plain step (nesting needs the colon, so a step is never nested by accident); a line whose last phrase is dragged away goes too; a phrase dropped on a filled slot goes in front of the one there; a query folds when it has a part or is longer than 34 characters; the Explorer's Tests tab shows test files only, with flows, element types and data in tabs of their own and the duplicate mode icons on the left rail gone.
- Judgment calls in the panels round (2026-12-16), for review: the Explorer collapses with "«" in its header and leaves a rail on the left with "»"; the profile panel and the Chat leave a rail on the right; the top bar's panel buttons are gone (the View menu and Alt+Shift+1, 3, 4 stay); the block groups are "Build a step", "Test and group blocks", "Flow and call blocks" and "More blocks"; clicking a test file opens its first test and shows its tests (the + box only folds); a data file's undo is kept for the session in this browser tab only; a file put back exactly as saved counts as unsaved no more.
- Judgment calls in the profile editor round (2026-12-16), for review: element types are a kind of the profile; the list of a kind shows own entries first, then inherited, then built in, alphabetical within each; "Profile for this test" names it after the test file and switches it on with `profile('<name>')` as a code line at the top of the open test; Switch off lists up to 30 of the lines that use it before asking (the operation finds up to 200); a setting shows its value and is set with "Set here" in the details; Copy from another profile copies the ticked entries of the kind last opened; "Keep both" on a clash copies the chosen parent's version under a new name and settles the clash to the other; the inheritance map is a layered drawing, solid lines for a profile inside another and dashed for an include, a clash dashed red; View ▸ Project overview lists the tests (not the flows) inside the master block; a dragged entry joins the nearest step within 60 pixels, else it lies loose; a profile's definition files (`*.selectors.yaml`, `grammar.json`) open from Files as code, and an XML file in the data root opens under Other files, since references read YAML and JSON only; a profile's verb ways, shortcuts, program names, icons and causes are kinds of the profile (under Steps, Things and Run).
- Judgment calls in the tabs round (2026-12-16), for review: a test's or a flow's tab is named by its title (its file in the tooltip) and keyed `file#title`; a file's tests share one model, so an edit in one test's tab is kept when another test of the file shows, and only the file's last tab asks Save, Discard or Cancel on closing; past the most tabs open the tab untouched longest closes, never one with unsaved edits, and an agent's close of one is refused; the Explorer lists a file's tests, then its groups, then "File setup", each opening a tab, and the test bar is gone; Split right (a tab's right-click menu, or a test's tab dragged onto the canvas's right half) puts that file beside the open test on the one canvas, as Split did; Undo and Redo are the canvas's own; the examples gallery is Help ▸ Examples gallery and a block's or an entry's right-click "Show examples", opening in the scratch area tab; Find a block is the profile's search, which finds blocks and every kind of definition; the profile's tree opens Blocks › "Build a step" by default, the kinds folded; a leaf is a block's colour (an action green, a thing blue, a value grey, a check brown) with the mark as its outline: own a solid outline and ●, overridden a dashed one and "overrides", inherited and built in faded, switched off struck through and kept in place (not folded away); hovering a word shows its forms and where it stands, read from the grammar; the profile's one ＋ offers a new profile inside the one shown, or another parent; picked elements are a "Picked on the page" branch under the tree, and the references and value styles of the open test a folded "What the open test uses" under the details; Page and Record shows the open sessions and the page's outline (the page itself stays in its own browser window); the Workbench preferences are the most tabs open (1 to 50), the view a test opens in, the theme and the density, and Reset layout keeps them; the Data tab names a data file as its key, a folder or a file opening its branch in a tab of its own (its Save writes that branch's files), any other file there opening as code; renaming a folder or a file on disk is refused while it has unsaved edits; the sample project's self-tests are the files with more code checks (`expect(…)`) than steps, in `tests/playblocks-self-tests/`; a new flow made from steps is written in `flows/`, found wherever it moves; a code block's in-place editor folds back on a click anywhere else or Escape, keeping what was typed.
- Judgment calls in the gaps round (2026-12-16), for review: switching off is one operation for every kind (`defs.change --action off`), written where the kind lives: a word, element type, value type, template or word kind through the profile's grammar (`remove`); a kind kept in a map of the settings block (signals, whenever rows, verb ways, shortcuts, programs, icons, services) as the value "off"; one kept in a list (causes, secret fields) as an entry that replaces it by name with off; a setting, which always has a value, gets PlayBlocks' own value there ("Use PlayBlocks' default here"); operations are the program's and are never switched off. What rests on what is switched off goes with it unless it is given again: a word's variants (click takes middle-click and the rest), a kind's words and its templates. An element type is taken out only through the grammar: `categories.remove` and the effective view's entry delete are gone, and the catalog drops a type the grammar of a profile in force takes out. A profile's verb ways, shortcuts, programs, icons and causes are kinds of the registry, the built-in shortcuts, programs, icon meanings and causes listed as PlayBlocks'.
- Judgment calls on the features listed as having no wording (2026-12-16), for review: each has one now, and the writer writes it as the grammar reads it (a test reads every one back): keys per system `press 'Mac: Meta+A; Windows, Linux: Control+A'`; room around a picture `take a screenshot of the "Total" Section reaching 20 pixels around it`; the desktop `in the Root Context, click the "Start" Button`; a linked map `save "{{x}}" kept per writer as "seen"`; a flow in the background with a profile `run "Greet" in the background using the "admin" Profile`, with a map `passing "{{users.admin}}"`; `ensure "Hi {{x}}" is resolved`; an attribute `the "Name" Textbox "value" attribute is "Ada"`; a pattern get `save the first /R-\d+/ Match in "{{email}}" as "ref"`; an actor `User "Alice" clicks the "Save" Button`; durations `wait for 250 milliseconds`; a how-many over a list `contains none of ("error" and "failed")`; the in-chain test `the Row with every checked Cell`; a value filter `the Cells with a duration that is less than 2 hours`; pattern matches `every /\d/ Match in "order 123"`; a project's own comparison `ensure "Cafe" is accent-blindly "café"`, its adverb added to the project's grammar and its modifier defined under the same name (`defineDefinition('modifier', 'accent-blindly', …)`). A count word other than a plain number or any/every in front of an action's object (`click at least 2 Checkboxes`) is refused on purpose: an action needs a definite set (`click 2 of the Checkboxes`). Parts compared with `where` wait for Dan (below).
- Judgment calls in the look of the steps (2026-12-15), for review: Text is the view a test opens in (a Workbench preference); the role colours (action green, a quiet action such as save, wait or log sage, check orange, if and else violet, `in …` cyan, loop pink, a thing blue when acted on, a reference teal, text in brown); the regions (if violet, else slate, `in …` cyan, loop pink, inside what a colon found blue), only the innermost shown; a phrase is warm from 1 second, slow from 3 and very slow from 8 (a step from twice that), amber then a pulsing deep orange, red only for a failure; the badges sit on a phrase's lower edge; a thing's name and a text value show without quotes.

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

## Locked, not built

Value types and the grammar's definitions, on the one registry of definitions:

- The colour value type: RGB plus transparency, compared by perceptual distance, the nearest CSS colour name on request, a swatch block with a picker.
  Workbench side still needed: the swatch block with a picker (the library's `color` type, its `hex`, `rgb`, `hsl` and `color-name` forms and its perceptual comparison are built).
- Word tags: many per word, a tag library per profile, a "shown in menus" switch, hidden locked tags such as `metadata` that `it` and `them` skip.
  Workbench side still needed: the "shown in menus" switch (the library's tags, the tag library per profile, `grammar.tags` and the locked hidden `metadata` tag that `it` and `them` pass over are built).
- Caching chosen in each definition: once per loop pass, per parent step, per test, or for a time.
  The ready-made caching is built (`cache.oncePerPass`, `oncePerStep`, `oncePerTest`, `forTime`, `once` with `defineValue`); what is left is deleting the step option `remember` (`src/steps/remember.ts`), which needs `examples/consumer/tests/playblocks-self-tests/48-remember.spec.ts` moved to `defineValue` first (the GUI chat's folder) and Dan's yes to delete an exported option.
- The describe module still reads a description itself (`parseDescription`, for agents' `find` and the selection queries): fold it into the backbone's reading.

The editor:

- The look of nesting and folding: thin walls at rest, a click thickens a piece and its containers, a double-click folds a piece into a pill, a line's nested steps fold behind an arrow ("2 steps").
- Per-term allow-lists: defining a term shows the editor's menus with a check box on each entry; both sides must allow a pairing; a refused one is greyed with its reason ("the Textbox does not accept checked").
- A typed word that matches nothing offers "define 'Promo banner' in …", starting at the current flow and warning for a wider scope; until defined, the step is marked and does not run. Words defined outside the current scope show as greyed suggestions with where they live.
- With a block selected, blocks of the profile's tree that cannot attach are greyed with the reason; while dragging, the slots that would take the block light up.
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

- Split with each half its own tabs (locked 2026-12-16): Split right puts a file beside the open test on the one canvas. Two halves, each with its own tabs, need a second canvas, and the Workbench reaches its canvas as one workspace everywhere (`pbWorkspace`, in about thirty modules): give the canvas an owner per half first.

- Human mode cannot drive the block canvas: the blocks on it are not on the outline's list of targets and there is no click at a point on the screen, so a human-mode session on the Workbench can add blocks from the profile's tree but stops at the canvas itself (found walking through the Workbench in human mode, 2026-12-15).

- A size and time budget for `wb.snap`, set from a measured Windows run.
- Marks on the dashboard and ledger pages (`wb.mark` reaches only the Workbench window).
- `guide.walkthrough` and `demo` with `wb:` targets in the Workbench window.
- The agent's lock-out of the Workbench window (it covers the page only).
- A chat message that carries its own anchor.

Capture, records and runs:

- Tier on every step: each step records the tier it ran at, steps are tagged with the tier they need, and a step needing more than its effective tier fails clearly. Waits on the page-access levels.
- The recorder and shield in an isolated world in every frame, so input is caught in sandboxed frames that run no scripts.
  Workbench side: the recorder and the shield live in `src/workbench/` (`overlay.ts`, `collab.ts`, installed with `addInitScript`); moving them into an isolated world per frame (`Page.createIsolatedWorld`, as `src/driver-browser/domsnap.ts` does) is the GUI chat's to do.
- Composite C7: facts cached per node with a dirty bit and a generation; evaluation stops early when nothing changed.
- Dashboard, later: lazy loading of a large hosted `index.db` over HTTP range requests; a Perfetto trace export.
  The Perfetto trace export is built (`export.perfetto`). Lazy loading is left: sql.js reads a whole database into memory, so reading pages over HTTP range requests needs a SQLite build with a virtual file system (sql.js-httpvfs or our own), a dependency for Dan to choose.
- Certificate tools for agents: read the machine's proxy and certificate settings and fetch the chain a site serves (read-only); trusting a fetched certificate needs a person's approval and is recorded.
  Workbench side still needed: a Trust button (or a card the person answers) that calls `net.trust` as the person; `net.certs`, `net.chain` and `net.trust` (gui surface, the person only, recorded in `.playblocks/certs/`) are built.

Platforms:

- OCR on macOS through Vision, and PP-OCR as an optional download (only Windows OCR exists).
- The macOS "system" proxy reads the Mac's own network settings.
- Firefox closed shadow roots through WebDriver BiDi `locateNodes`.
  Tried on Playwright's Firefox 159 launched with `--remote-debugging-port=0` (the port is in the profile's `WebDriverBiDiServer.json`): `locateNodes` with `includeShadowTree: "all"` does give every closed root, and a sandbox can hand them to the capture; but once BiDi touches a page's DOM or scripts, Playwright's own `page.evaluate` in that page gives `undefined` for any result holding an array, so the capture breaks. It needs Playwright on stock Firefox over BiDi (not in its public API in 1.65) or a fix on Playwright's side.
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
- Code comments still carry dates, batch numbers and decision labels ("batch 26", "G116", "held 2026-12-12"). They are history; rewrite each comment to say what the code does when the file is next touched.

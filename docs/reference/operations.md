# Operations

Generated from the registry of definitions (`npm run backbone`); do not edit by hand. Every operation: the same on the CLI (`npx playblocks <name>`), over MCP and in the Workbench. `npx playblocks ops <name>` gives its parameters. `npx playblocks grammar.words --kind <kind>` lists the same entries with those of the project and its profiles.

## Operations (389)

A command: the same operation on the CLI, MCP, the Workbench and in code.

| Name | What it is | Example |
| --- | --- | --- |
| `act` | Act on an element: click, dblclick, rightclick, hover, focus, type, paste, clear, press, select, check, uncheck, scroll, upload (fill is control tier) | `npx playblocks act <action> <target>` |
| `admin.apply` | Apply the deletion requests and the retention on main to a published dashboard (the workflow runs this after a merge) | `npx playblocks admin.apply --to <to>` |
| `admin.request` | Write a deletion request into pb_settings/deletions/ (commit it through a pull request; a workflow applies it once merged) | `npx playblocks admin.request` |
| `admin.retention` | Show the retention of each store, from pb_settings/retention.json on main (or the defaults) | `npx playblocks admin.retention` |
| `agents.guide` | The guide for AI agents in a project that uses PlayBlocks: the first page (what it is, the Workbench boundary, the first tool for each task), or a chapter (running, writing, design, blocks, workbench, debugging, triage, strategies, operations); --write puts a pointer to it in the project's AGENTS.md | `npx playblocks agents.guide [chapter]` |
| `analyze.run` | The analysis after a test (classic, no neural net): template changes by the three rules (new template, count above the baseline, unseen pair), slow steps, failure group, visual changes; information, never an alert | `npx playblocks analyze.run <run>` |
| `analyze.structure` | Across earlier snapshots of an app: its repeating structures (groups, items, sections) and which attributes are stable or not, from the profile builder's structure code; information only | `npx playblocks analyze.structure` |
| `ask` | Ask the person a question (choices, a text answer, or a file); returns its id at once (the answer comes as an event), or the answer with --wait | `npx playblocks ask <text>` |
| `attention.rules` | The attention rules in force, for what shouts in the glance and for a reply's pointers (the shipped ones, and what the profiles in force define over them), and any problem that kept the project's out (a set where two rules could name the same row is refused) | `npx playblocks attention.rules` |
| `audit` | A Lighthouse audit of the session's page: scores, the main metrics, what to fix first (with the flagged node's selector), and the full report. file: and about:blank use snapshot mode. Takes 10 to 30 s; Workbench and agents only, never part of a saved test | `npx playblocks audit` |
| `audit.forms` | Chrome's form check on the live page (a field without a label, a bad autocomplete, duplicate ids): one short line each | `npx playblocks audit.forms` |
| `audit.report` | The full Lighthouse report of an audit, as HTML (the report path that audit returned) | `npx playblocks audit.report <file>` |
| `ax.query` | Ask Chromium's accessibility tree. A role or a name filters it. --full saves the whole tree and returns the path and the count. A ref is compared with the snapshot through the merge rules | `npx playblocks ax.query` |
| `batch` | Run an ordered list of operations on the same session and return one result per entry. Stops on the first error unless --onError continue. A nested batch is refused | `npx playblocks batch <entries>` |
| `blocks.list` | The project's own functions and flows, with parameters and help, read from source (never run) | `npx playblocks blocks.list` |
| `bookmark` | Give the pb() step on a line a permanent ID, so other steps can reference what it saved ({{#s7f3k2.id}}); an existing ID is kept | `npx playblocks bookmark <file> <line>` |
| `call` | Run a named service call (REST, SOAP, database) | `npx playblocks call <name>` |
| `calls.list` | List service call definitions with protocol and effect | `npx playblocks calls.list` |
| `capture.screen` | Save the session's page as a screen block's picture (screens/<name>/screen.png) | `npx playblocks capture.screen <name>` |
| `categories.list` | Every element category with its query, where it looks (here or anywhere) and where it comes from | `npx playblocks categories.list` |
| `categories.show` | One element type as its definition block: what it is, its names and plurals, routes, comparison words, variants, settings, and whether it is built in or the project's; one that is refused as it is written, with why (refused) | `npx playblocks categories.show Picker` |
| `cdp` | Send a Chrome DevTools Protocol command (control input) | `npx playblocks cdp <method>` |
| `cdp.describe` | Parameters and result of a DevTools domain or method, from the installed protocol | `npx playblocks cdp.describe <name>` |
| `cdp.methods` | DevTools domain names, or one domain's methods and events | `npx playblocks cdp.methods [domain]` |
| `cdp.sessions` | How many DevTools sessions this page has opened (one shared session stays at 1) | `npx playblocks cdp.sessions` |
| `cdp.subscribe` | Listen for DevTools events on the session page. Rows arrive on watch as kind cdp | `npx playblocks cdp.subscribe <events>` |
| `cdp.unsubscribe` | Stop DevTools events. With no names, stop all of them | `npx playblocks cdp.unsubscribe` |
| `chat.answer` | The person answers a question card | `npx playblocks chat.answer --qid <qid> --value <value>` |
| `chat.dock` | Put a popped-out chat back into the page: the panel returns and the chat window closes | `npx playblocks chat.dock` |
| `chat.open` | Open the chat in its own app window (for desktop work and pages that should stay untouched); it can float on top of other windows | `npx playblocks chat.open` |
| `chat.person` | The person sends a chat message (Workbench GUI and chat window) | `npx playblocks chat.person --text <text>` |
| `chat.questions` | Open question cards waiting for the person | `npx playblocks chat.questions` |
| `chat.read` | Chat history with read receipts (--unread for person messages not yet seen by the agent) | `npx playblocks chat.read` |
| `chat.seen` | The person has seen these messages (read receipts) | `npx playblocks chat.seen --ids <ids>` |
| `chat.send` | Send the person a chat message (in the page, or the Workbench chat window) | `npx playblocks chat.send <text>` |
| `chat.share` | The person shares a picture of a window or the screen with the agent (chat window) | `npx playblocks chat.share --data <data>` |
| `chat.wait` | Wait for the person's next reply (other operations keep working meanwhile) | `npx playblocks chat.wait` |
| `check` | Check every spec, every flow and every definition: pb() sentences the grammar does not read (those in a definition's code too, under its profile), a line that runs a flow with inputs it does not declare or names a user there is none of, a flow whose declaration its own runs would refuse, {{ }} templates with bad syntax or unknown functions, a definition that cannot be one, lies in no profile, is not exported, leads nowhere (a query, a role, a value type), or whose steps or example do not read, and, with `hint` (nothing is wrong, and the check asks), a type's name spelt nearly like one there is, a {{name}} that nothing in the project saves or that was another line's own, a selector, a type or a picture that nothing gives, and what stands beside a definition in its file | `npx playblocks check [file]` |
| `clip.list` | The project's clips (clips/<name>/clip.json) | `npx playblocks clip.list` |
| `clip.make` | Keep a stretch of a run (its pictures, the page it ended on, what was entered and changed) as a clip in clips/<name>/, for the step: check the clip "<name>" | `npx playblocks clip.make <run> --name <name>` |
| `code.definition` | A project function's or flow's real TypeScript, by name, to open in the code editor | `npx playblocks code.definition <name>` |
| `code.save` | Save a project source file edited in the Workbench (the project's own code only; never PlayBlocks' built-in steps) | `npx playblocks code.save <file> --text <text>` |
| `config.show` | Show the merged configuration and where each value came from | `npx playblocks config.show [key]` |
| `control.release` | Hand input control back (nobody claims it) | `npx playblocks control.release` |
| `control.status` | Who drives input now | `npx playblocks control.status` |
| `control.take` | Take input control (agent or person); the other watches until it is handed back | `npx playblocks control.take` |
| `coverage` | Where each of PlayBlocks' features is tested (the grammar's templates, words and members, operations, settings), from the test sources; --write saves docs/regression/coverage.md | `npx playblocks coverage` |
| `dashboard` | The live dashboard, served by the local hub (the session host or the Workbench); returns its link | `npx playblocks dashboard` |
| `dashboard.build` | Build the static dashboard (app plus index.db) from run records | `npx playblocks dashboard.build` |
| `dashboard.publish` | Add run records to a shared dashboard and rebuild it there: --to pages:owner/repo (GitHub Pages) or folder:path | `npx playblocks dashboard.publish` |
| `dashboard.query` | Runs from the index, newest first, with the total count (filters: status, title, entity, tag, error, launch; or one line: --q 'status:failed tag:@smoke entity:account=ACC-1 since:2d -error:timeout checkout') | `npx playblocks dashboard.query [q]` |
| `dashboard.serve` | Serve the dashboard on its own (a static preview, as on GitHub Pages), with polling for new records; with --live, an always-on server that takes live events from tests | `npx playblocks dashboard.serve` |
| `dashboard.steps` | Steps by kind, tag or name (the declaring steps themselves; --inside lists the steps nested in them) | `npx playblocks dashboard.steps` |
| `data.edit` | The data editor's change to a YAML, JSON or XML file's text, not written until saved: set, remove, rename, or restore a branch; comments and layout kept (XML: @name an attribute, #text the text, tag[2] the second tag) | `npx playblocks data.edit data/users.yaml --text "$(cat data/users.yaml)" --edits '[{"at":["ada","name"],"set":"Ada"}]'` |
| `data.files` | Files under the data root (searchable), for the file selector; files are only read, never run | `npx playblocks data.files [query]` |
| `data.names` | Check the data tree for names that clash in one folder ignoring extension, case, spaces and punctuation (a file and a folder too); fails when any do. --install adds it as a Git pre-push hook | `npx playblocks data.names` |
| `data.tree` | One level of the data tree (or of a file) for the click-in reference picker: the parts under a path, each with its kind and a preview | `npx playblocks data.tree [path]` |
| `defs.add` | Add a definition to the project or a profile, or give it again. Its kind says what one is made of (a part that is not the kind's, or a value that is not the part's, is refused and the parts are named), and every kind has the parts `above` (start from the definition above, or a layer's by its name) and `while` (in force only while this holds). It is a file of its own in the profile's folder, define(<kind>, <name>, { … }), but for settings, signals and whenever lines, which go on the profile's block. The whole chain is tried first: what a run would stop at (a word that would make a line read two ways, a type that leads nowhere, an example that does not hold) is refused and nothing is written | `npx playblocks defs.add project/Pega --kind state --key archived --value '{"about":"Moved to the archive.","example":"ensure the \"Case\" Row is archived"}'` |
| `defs.change` | Switch an entry off in the project or a profile (off: gone here and in the profiles inside), or take back what is given there (inherit: the one from above again). Off, its file says so and keeps the parts it had, parked; what rests on a word goes with it. A setting gets PlayBlocks' own value, a signal and a whenever row are written "off" on the profile's block. A definition that then leads nowhere is listed under leaves (defs.usage --uses lists the lines of tests that say the entry). A kind that is part of the program (an operation) is never switched off | `npx playblocks defs.change project/Pega/verb/click --action off` |
| `defs.changed` | After a PlayBlocks upgrade, which of its own values (settings, Playwright defaults) changed since this project last saw them, then and now; --seen takes them as seen | `npx playblocks defs.changed` |
| `defs.copy` | Copy an entry into the project or a profile as its own (a built-in one overridden there, or one copied across from another profile): the definition as it is in force where it is now, whole, with where it was copied from; no link back | `npx playblocks defs.copy project/verb/click --to project/Pega` |
| `defs.show` | One definition as it is written: its parts (the code among them apart, each piece by its path, `parked.0.run` in a parked one), the layer that gives it (from) and whether the profile gives it itself (own), its file, the loose parts parked in it, what stands beside it that nothing reads (outside), and why it is not in force when it is refused. What defs.add takes is what this gives | `npx playblocks defs.show project/Pega/type/Picker` |
| `defs.tree` | The profile editor, one level at a time: the profiles (PlayBlocks, the project, each folder nested), the kinds in force with counts, then each entry with its file and mark (locked, inherited, own, overrides, removed) and, where it is not in force because something is wrong with it, why (refused); a setting with its value, the layers that set it and whether it is run-wide | `npx playblocks defs.tree project/Pega/verb --inherited` |
| `defs.usage` | What changing an entry where it is defined would reach: the project and the profiles where that definition is the one in force, and the tests that run under them (at least) | `npx playblocks defs.usage project/Pega/state/disabled --uses` |
| `delta.adapt` | Adapt a delta to the original as it is now: drop changes that do not fit it and pin it to the new version | `npx playblocks delta.adapt <delta>` |
| `delta.make` | Change referenced data just here: a delta on the reference (set, delete, blank, required, link), pinned to the original Git commit and content hash | `npx playblocks delta.make <ref>` |
| `delta.original` | The original's text at the commit a delta was made against (to compare, or go back to it) | `npx playblocks delta.original <delta>` |
| `delta.status` | How a delta stands: the version it was made against, whether the original changed since, changes that do not fit the original as it is now, required fields missing | `npx playblocks delta.status <delta>` |
| `demo` | Demonstrate actions visibly, step by step (highlight, label, then act) | `npx playblocks demo --steps <steps>` |
| `desktop.scan` | Which tests control a desktop (their own steps open or use an app, or a flow they call does) and so take the machine's desktop lease when they start; warns where a called flow may touch a desktop app and the scan cannot tell | `npx playblocks desktop.scan` |
| `device` | Reopen the session page as a device: desktop, tablet, phone, or any Playwright device name (size, touch, mobile flag and browser identity) | `npx playblocks device <mode>` |
| `diagnose` | A short summary of what went wrong in the session, for an agent: page errors with their first frame, failed and 4xx/5xx requests, console errors and warnings, the last input | `npx playblocks diagnose` |
| `dialog` | Answer the page's open dialog (alert, confirm, prompt): accept or dismiss, with text for a prompt. snap names an open one as [blocking] | `npx playblocks dialog <answer>` |
| `doctor` | Check Node, Playwright, browsers and the working directory | `npx playblocks doctor` |
| `emulate` | Set how the page is seen: colour scheme, motion, contrast, viewport, network, CPU rate, locale, the position, a device sensor and the rest. The reply lists what this call replaced. --reset restores the defaults | `npx playblocks emulate` |
| `entities` | Business entities the tests worked with (account=ACC-1), the most often failing first: runs, failed runs, tests, last seen; --of kind=id shows everything linked to one | `npx playblocks entities [of]` |
| `eval` | Evaluate JavaScript in the page (control input). --pure only reads and refuses a write | `npx playblocks eval <js>` |
| `events.wait` | Wait for what the person did in the Workbench: chat, answers, guide steps, pointing, checks, lost targets (one cursor for all); without a running Workbench it says so | `npx playblocks events.wait` |
| `evidence` | One element's evidence on the live page: every source's claim, the facts behind its level, why it is hidden, and what could not be checked | `npx playblocks evidence <target>` |
| `export.har` | Write a HAR of one run beside the run and return its path: the file is the result, not the reply. Secret headers are redacted. No network call | `npx playblocks export.har <run>` |
| `export.otel` | Write OTLP-JSON traces and logs for a run or a launch beside it and return the path. No network call | `npx playblocks export.otel <run>` |
| `export.perfetto` | Write a Perfetto trace (Trace Event JSON, trace.perfetto.json beside the run or launch) of a run or a launch: steps, phrases and calls as nested slices, logs as instants, a lane per run; open it in ui.perfetto.dev. No network call | `npx playblocks export.perfetto <run>` |
| `failures.groups` | Failures of a launch grouped by signature (the same failure in many tests), with counts, first seen and machines | `npx playblocks failures.groups` |
| `fields.suggest` | The fields of a named step, to reach into its value: the base fields every step has, what its action returns (the schema), and fields seen in past runs with a sample value (records are only read) | `npx playblocks fields.suggest <name>` |
| `find` | Find elements by description, role=, text=, css=, or XPath (reachable ones include reveal actions) | `npx playblocks find <q>` |
| `find.explain` | Run a query on the session with an explanation: the grouping read, and how many elements each part keeps | `npx playblocks find.explain <q>` |
| `flows.check` | What a flow's declaration gets wrong, for which its runs are refused: a name that is none, a kind there is none of, a default or a set's value of another kind, a set that fills what the flow does not take | `npx playblocks flows.check Pay '{ "n": { "kind": "text", "default": 2 } }'` |
| `flows.map` | The project as a graph of tests, flows and run steps, with a Mermaid version for docs | `npx playblocks flows.map` |
| `flows.tests` | Write the spec file that runs flows marked `test: true` as top-level tests (tests/flows.spec.ts) | `npx playblocks flows.tests` |
| `frames.page` | One kept page drawn as HTML with its pictures and styles inlined (the Drawable copy): a run's frame (launch and frame), or a Frozen Page check's saved page (check) | `npx playblocks frames.page` |
| `frames.pick` | An element of a kept page (by its ref, or the point it is at) as a step names it: the thing that finds it and nothing else there, the step a person would do with it and the check that it is there; inside the contexts given, relative to them | `npx playblocks frames.pick --launch <launch> --frame <frame>` |
| `frozen.accept` | Accept the page a run saw as a Frozen Page check's new saved page (after the check failed) | `npx playblocks frozen.accept --check <check> --launch <launch> --frame <frame>` |
| `gallery.list` | The examples gallery: for each block a step's reading draws, a handful of the grammar's sentence forms whose example it draws a part of (the line, what the form is), from the grammar in force; no op writes one | `npx playblocks gallery.list` |
| `gallery.open` | Open the examples gallery in the Workbench window (in the scratch area, never in the project): a block type's examples, or one example by id, and play it with --run on the page open in the session | `npx playblocks gallery.open` |
| `glance` | The page at a glance, as the reply of a step carries it: where it is, what shouts (a message, an error, something laid over the page, a request that failed), what came, went or changed since the last step and against the last passes, and the controls to act on. On the session, or with --run at any step of a finished run (the one that failed unless --step says) | `npx playblocks glance --run r1a2b --step 4` |
| `grammar.card` | The whole step language in a few KB, from the registry of definitions in force (shipped, project and profile words): the step shapes with an example each, the custom steps of the project, every word kind with its words, how many of each other kind there are, and a version code. Read it once and keep it; read it again only when the version code changes | `npx playblocks grammar.card --since 3f2a9c1b7d4e` |
| `grammar.explain` | Each word of a line with what it is and an example, from the registry of definitions in force: what Block info and a block's hover show. It looks the words up and never reads or runs the step | `npx playblocks grammar.explain 'verify the "Total" Text loosely contains "40"'` |
| `grammar.lookup` | Look up any word, form, alias, fixed word, mark, template, family, kind, slot or custom step of the grammar backbone: what it is, its forms, and the templates it fills | `npx playblocks grammar.lookup containing` |
| `grammar.prove` | Prove the grammar backbone: build the parser from the templates and words and report every conflict, naming the words or templates that collide; answers from the proof kept in Git when no definition changed. With --profile or --try, the same for a project's own definitions on top, the examples of its words read too | `npx playblocks grammar.prove --force` |
| `grammar.read` | Read one line with the grammar backbone: its one reading and what each step stands under (openers, conditions), or where it stops, what could stand there, and the nearest lines that do read | `npx playblocks grammar.read 'click the "Save" Button'` |
| `grammar.suggest` | Rough words in ("double click", "I need to wait"), the exact words of the grammar in force and the step shapes that fit out, ranked from the registry of definitions: each word's key, its forms and aliases, and what it is (its explanation), each with its example; a writing aid that never reads a step | `npx playblocks grammar.suggest "wait until the spinner is gone"` |
| `grammar.tags` | List the tag library in force: each tag, what it means, the words and the types carrying it, the words needing it, and for the verbs and states among those the state a verb ends in and each opposite (a profile defines a tag of its own, and the words that carry it) | `npx playblocks grammar.tags --hidden` |
| `grammar.templates` | List the templates of the grammar backbone, all or those that make one thing or are filled by one kind | `npx playblocks grammar.templates` |
| `grammar.words` | Every definition of the program, from the one registry: words, templates, word kinds, element types, value types, states, settings, signals, triggers, services, secret fields and operations, each with what it is, an example and where it is defined (PlayBlocks, the project, a profile) or removed. Everything defined anywhere, or with --here what is in force for a profile. The one place to ask what exists | `npx playblocks grammar.words --kind verb --find click` |
| `guide.catalog` | Every page tool with its options | `npx playblocks guide.catalog` |
| `guide.clear` | Remove every placement | `npx playblocks guide.clear` |
| `guide.list` | List the current placements with visibility (why not, covered by what) and overlaps; lost: true marks one whose element left the page, away: true one made on another page | `npx playblocks guide.list` |
| `guide.mode` | How a desktop session guides the person: the chat window (default, the desktopGuide setting) or an overlay drawn over the app that lets clicks through and never takes its focus | `npx playblocks guide.mode [mode]` |
| `guide.place` | Place highlights, borders, labels, arrows, spotlights, magnifiers, badges, comments, or a checklist (batch) on a page or, with a wb: target, in the Workbench window; reports visibility, overlaps, and missing targets | `npx playblocks guide.place --items <items>` |
| `guide.walkthrough` | Guide the person one step at a time (spotlight, badge, comment); each step ends when they do its action. Returns an id at once; guide.step and guide.done arrive as events (--wait to hold) | `npx playblocks guide.walkthrough --steps <steps>` |
| `hints` | Hints for steps in order (a repeat with no count check before it, a plain plural ...): each with a message and, when there is one, a fix | `npx playblocks hints [sentences]` |
| `host.serve` | Run the local session host in this terminal (the CLI starts one on demand) | `npx playblocks host.serve` |
| `host.stop` | Stop the local session host and its sessions | `npx playblocks host.stop` |
| `index.rebuild` | Rebuild the history (baselines across launches) from the run records; the files themselves are the source | `npx playblocks index.rebuild` |
| `init` | Set up a project for PlayBlocks in one go: a pointer to the installed guide in AGENTS.md and CLAUDE.md, the PlayBlocks MCP server in .mcp.json (both kept up to date when run again), and, when the project has none, its default profile, with no locale until one is chosen | `npx playblocks init` |
| `keys.explain` | Resolve a {{...}} template and name the layer that answered each reference | `npx playblocks keys.explain <template>` |
| `keys.list` | Every key in the project: data files, calls, flows, and selectors, with their files (clashes shown) | `npx playblocks keys.list` |
| `keys.rename` | Rename a key or a data path everywhere: lists every place first (dry run by default); with --apply changes each reference and the data entry | `npx playblocks keys.rename <from> <to>` |
| `keys.show` | The value of a data key from the files layer | `npx playblocks keys.show users.ada` |
| `keys.where` | Where a key is defined and where specs and data use it | `npx playblocks keys.where <key>` |
| `keys.write` | Change a value in a data file by key path (users.admin.name), keeping the file's comments and layout; other files are untouched | `npx playblocks keys.write users.ada.name '"Ada"'` |
| `launch.set` | Change your own choices for Workbench runs (the launch block's Workbench layer, never saved to a file, kept while the Workbench is open): projects, headed, base URL, workers, and settings such as the pace between steps (stepPause) | `npx playblocks launch.set --headed --baseUrl http://localhost:3000` |
| `launch.show` | The launch block: each setting's value for the next Workbench run with the layer it comes from (master, a named profile, environment, Workbench), whether this launch alone sets it, the reference that gives it (`by`, or `atStart` where only a test can work it out), and every layer underneath; the profiles' files whose body may set more as a test starts (bodies); plus your own choices for Workbench runs (projects, headed, base URL, workers) | `npx playblocks launch.show` |
| `library.branch` | Start a branch at a launch, for edits made from one of its runs | `npx playblocks library.branch <launch> <name>` |
| `library.diff` | What a launch changed against its Git commit (the uncommitted changes it ran with) | `npx playblocks library.diff <launch>` |
| `library.export` | Pack the project library and the files kept beside it into one portable zip | `npx playblocks library.export` |
| `library.log` | The project library history: launches, runs, and edits (newest first) | `npx playblocks library.log` |
| `library.restore` | Write the project files as a launch (or a branch) ran them into a folder | `npx playblocks library.restore [launch] --out <out>` |
| `listeners` | The event listeners on one element: the event, the script and the line. The page is not paused | `npx playblocks listeners <ref>` |
| `log.cut` | Cut a test's log down first: keep a window round each anchor (errors, failure, signals, calls, or any search: text, /regex/, an account number, a pointer), drop what went as in the last pass and the noise; says what it cut | `npx playblocks log.cut r42 --around failure --drop same-as-pass,noise` |
| `log.deep` | Deep entries (timeline.logDepth: deep; onFailure and dense) of a test, or under one entry: finding, waiting, hooks, triggers | `npx playblocks log.deep <ref>` |
| `log.files` | A test's files and their sizes, for reading them directly when really needed | `npx playblocks log.files <run>` |
| `log.find` | Entry heads in one test's log (or a launch's), filtered by kind, source, step, level, text or time; repeats folded | `npx playblocks log.find --run r42 --level error --text "timeout"` |
| `log.get` | Full entries by pointer (r1a2b/e212), with entries around them; stacks folded to the project's own frames | `npx playblocks log.get r42:118 --around 3` |
| `log.patterns` | The log's repeated shapes (templates) in a test or launch, by count, with one example each; new: only those the last passes never had | `npx playblocks log.patterns` |
| `log.tree` | A test, step or block as a tree: one line per child with status, time and counts; expand one level at a time | `npx playblocks log.tree r42 --depth 2` |
| `logpoint.drop` | Remove one logpoint | `npx playblocks logpoint.drop <id>` |
| `logpoint.list` | The logpoints set on this session | `npx playblocks logpoint.list` |
| `logpoint.set` | Log an expression when a script line runs. The page does not pause | `npx playblocks logpoint.set <url> <line> <expr>` |
| `logs` | Console messages and page errors of the session | `npx playblocks logs` |
| `machine` | This machine: CPU cores, free memory and load, and a suggested number of workers for a wide parallel run (a suggestion; test --workers stays as given) | `npx playblocks machine` |
| `machine.install` | Set this machine up (run it on the machine, as the test user): install PlayBlocks for the machine server; --autostart also starts the server at each logon in this user's session. No script, no shell, no administrator rights; --plan only says what it would do | `npx playblocks machine.install --allow <allow> --org <org>` |
| `machine.log` | The machine server's log of who sent what (newest last): connections, refusals, commands (typed text masked), tunnels, the queue | `npx playblocks machine.log` |
| `machine.pause` | Pause this machine locally: it stays reachable and takes no new tests | `npx playblocks machine.pause [reason]` |
| `machine.relay` | Run a relay for machines that may not open a port: they dial out to it, initiators ask it for a machine by name; it only joins the two encrypted streams. Runs until stopped | `npx playblocks machine.relay` |
| `machine.resume` | Resume this machine after a local pause | `npx playblocks machine.resume` |
| `machine.serve` | Run this machine's PlayBlocks server: driver commands only, over TLS, for addresses on the allowlist whose GitHub token belongs to the organisation or team; browsers through Playwright's own server behind it. Runs until stopped | `npx playblocks machine.serve --allow <allow>` |
| `machine.status` | This machine's server: running or not, its certificate fingerprint (for the machines list), slots, the desktop lease, the queue, pause and bench | `npx playblocks machine.status` |
| `machines.add` | Add or change a machine in the list (the master block's machines setting): name, address, port, tags, min, relay, fingerprint, proxy, notes | `npx playblocks machines.add <name>` |
| `machines.bench` | Take a machine out of rotation by hand | `npx playblocks machines.bench <name> [reason]` |
| `machines.list` | The machines list with each machine's state: reachable, PlayBlocks version, slots and queue, the desktop lease, paused (centrally or on the machine), benched, and failure stats (tests, failures, machine problems) | `npx playblocks machines.list` |
| `machines.pause` | Pause a machine centrally: it stays reachable and takes no new tests (the machine is told, so every initiator sees it) | `npx playblocks machines.pause <name> [reason]` |
| `machines.pick` | Which machine a requirement ("Windows 11 with Edge", "tag:finance", a name) would get now, and why the others would not | `npx playblocks machines.pick <requirement>` |
| `machines.remove` | Remove a machine from the list | `npx playblocks machines.remove <name>` |
| `machines.resume` | Resume a machine paused centrally | `npx playblocks machines.resume <name> [reason]` |
| `machines.run` | Whole-run mode: the machine checks out a branch or commit of this repository (cloned once, then only updated), installs it and runs its tests there, as the test user; this computer holds the run map and gets each test's records as it ends. The machine must allow it (machine.serve --whole-run) | `npx playblocks machines.run <machine>` |
| `machines.screen` | A frame of a machine's whole screen, view only, for troubleshooting (off unless the machine allows it; logged and announced there; time-limited; not masked) | `npx playblocks machines.screen <machine>` |
| `machines.unbench` | Put a benched machine back into rotation (its problem streak starts again) | `npx playblocks machines.unbench <name> [reason]` |
| `make.into` | Make steps into a flow (values become inputs with defaults) or a test (values become a table), or a request into a service call | `npx playblocks make.into <kind> <name>` |
| `make.requests` | The fetch and XHR requests the latest run saw, from its tests' watch rows | `npx playblocks make.requests` |
| `make.values` | The fixed values some steps type or pick, each with a suggested input name | `npx playblocks make.values <sentences>` |
| `mcp` | Run the MCP server on stdio (--human limits it to human-mode tools; --person also makes its input the person's own, for an agent playing the person in a trial). It joins the running hub (Workbench or session host) or becomes the hub itself | `npx playblocks mcp` |
| `mem.counters` | Heap, nodes, documents and listeners. --gc collects garbage first | `npx playblocks mem.counters` |
| `mem.diff` | How a later class list grew against an earlier one. Two lists, or two snapshot files | `npx playblocks mem.diff <a> <b>` |
| `mem.snapshot` | Write a heap snapshot and return the eight largest classes, detached nodes and retainers. A snapshot over 48 MB stays on disk and is not summarised | `npx playblocks mem.snapshot` |
| `net.block` | Fail a matching request. The rule stays on this session until net.clear | `npx playblocks net.block <url>` |
| `net.certs` | The machine's proxy and certificate settings as Node sees them (proxy variables, bundled, system and extra CA certificates, whether checks are off) and the certificates the person trusted for this project; read-only | `npx playblocks net.certs` |
| `net.chain` | Fetch the certificate chain a site serves (leaf first) and say whether this machine trusts it, and why not; read-only, through the proxy in the environment | `npx playblocks net.chain intranet.example.com:8443` |
| `net.clear` | Remove one route rule, or every rule this session installed. A step route stays | `npx playblocks net.clear` |
| `net.get` | One finished request: redacted headers, timing, and a pointer plus the size of its body. The body stays on the computer | `npx playblocks net.get <id>` |
| `net.mock` | Answer a matching request with a status and a body. The rule stays on this session | `npx playblocks net.mock <url>` |
| `net.resend` | Send a request the page made again, with the session's cookies: status, time and size, not the body. A request with a body needs --body | `npx playblocks net.resend <id>` |
| `net.rules` | The route rules on this session. The reply of a step also names them | `npx playblocks net.rules` |
| `net.search` | Which stored responses contain this text: at most eight lines, each a pointer and a few words, not the body | `npx playblocks net.search <q>` |
| `net.throttle` | Delay a matching request, then let the next route or the network answer it | `npx playblocks net.throttle <url>` |
| `net.trust` | Trust a certificate a site serves, for this project: the person's own action in the Workbench, never an agent's; it is recorded (who, when, which) in .playblocks/certs and written to a bundle for NODE_EXTRA_CA_CERTS | `npx playblocks net.trust <address> --fingerprint <fingerprint>` |
| `network` | Recent network requests of the session | `npx playblocks network` |
| `open` | Go to a URL in the session | `npx playblocks open <url>` |
| `ops` | The operations: a short index of groups; a group, an operation (with its parameters), or --all | `npx playblocks ops [prefix]` |
| `overlap` | Runs that overlapped in time and share failure text (2 or more runs): the quickest way to spot environment-caused failures | `npx playblocks overlap` |
| `overlay.inject` | Inject the in-page editor overlay (chat, steps, pointing, recording) into the session page | `npx playblocks overlay.inject` |
| `page.publish` | Serve a one-off page for the person (a form, a comparison, a report) from the hub; it can only call registry ops. Returns its link | `npx playblocks page.publish <name>` |
| `page.remove` | Stop serving a generated page (all pages go when the hub stops) | `npx playblocks page.remove <name>` |
| `palette.add` | Add an element to the palette (the person sees it in the chat panel) | `npx playblocks palette.add <target>` |
| `palette.clear` | Remove one element from the palette, or all of them | `npx playblocks palette.clear [id]` |
| `palette.list` | The elements picked into the palette: each as a step phrase, its role, name and attributes | `npx playblocks palette.list` |
| `parse` | Show the plan of a reusable step sentence (phrases and actions) | `npx playblocks parse <sentence>` |
| `pause.request` | Pause (before the next step, as a breakpoint does) or stop a running Workbench test from outside | `npx playblocks pause.request <action>` |
| `pause.resume` | Go on from a breakpoint: continue, step (to the next step), or stop the test | `npx playblocks pause.resume <action>` |
| `pause.state` | Where the running test is paused at a breakpoint, or null | `npx playblocks pause.state` |
| `pause.values` | While a test is paused: the names of the values it holds, by the place that holds each (around the step, the test, the run) and with how many saves it had; with keys, those values and their saves, a key of a run giving what it saved (masked ones stay masked). A name that a place nearer the step has too is `covered` by that one, which is what the step reads. Change them with pause.resume --edits | `npx playblocks pause.values [keys]` |
| `payload.patch` | Edit an original JSON, YAML or XML body: only the parts touched change, everything else stays byte for byte | `npx playblocks payload.patch [file] --changes <changes>` |
| `payload.tree` | A JSON, YAML or XML body as one tree (XML: @attributes, #text, _comment, _cdata, _pi, _declaration, _doctype) | `npx playblocks payload.tree [file]` |
| `perf.insights` | The top insights of a performance trace: at most five lines, under 2 KB. The trace stays in its file | `npx playblocks perf.insights` |
| `perf.trace` | Record a Chrome performance trace on this session (start or stop). The file is gzipped JSON | `npx playblocks perf.trace <action>` |
| `phrases` | Every sentence form the step grammar reads: each template of the grammar in force whose own example is a whole line, with that example, and each custom step of the project's with its own | `npx playblocks phrases` |
| `phrases.schema` | The step grammar as data (verbs, slots, the words by kind, the claims a check can make, categories), for building blocks | `npx playblocks phrases.schema` |
| `point` | Ask the person to click an element; returns its ref, role, name, and identity | `npx playblocks point [prompt]` |
| `profile.effective` | A profile's full effective state: every definition in force there, of every kind a profile may define, each as its parts, the layer it comes from (own or inherited) and the ones it stands over; one the profile switches off has no value, and one that is not in force since something is wrong with it is under refused, with why | `npx playblocks profile.effective Pega --kind 'element type' --inherited` |
| `profile.export` | A profile's resolved view as a standalone profile (profiles/<to>/), each definition with where it was copied from; what is not in it (the profiles' settings, a definition whose `while` does not hold now) is listed under left | `npx playblocks profile.export Pega/Claims --to Claims-standalone` |
| `profile.grammar` | A profile's own words, templates, word kinds and word tags, what each word means there and which it switches off, each with its file (define(<kind>, <name>, { … }) in the profile's folder, inherited by the profiles inside it). defs.add, defs.copy and defs.change write them | `npx playblocks profile.grammar Pega` |
| `profile.include` | Include another profile folder or a built-in profile (builtin:pega) in a profile: by reference (a line on its settings block, a built-in profile pinnable with --version), or --copy (its types written into the profile, a file each, saying where they came from) | `npx playblocks profile.include Claims Pega` |
| `profile.learn` | Learn an app's structure from snapshots of its screens: which attributes are unique and stable, in which environments each was seen (a test ID seen only in dev is unsafe for QA), and its repeating groups and Sections. Written on the app's profile block (profiles/<App>/profile.ts): attributes.trust and attributes.distrust (an ordinary setting; an attribute the person already placed stays where it is), the evidence under learned:, merged with what was learned before | `npx playblocks profile.learn <files> --app <app> --env <env>` |
| `profile.list` | The profiles of the project (a folder under profiles/ with a profile.ts; a nested one as Pega/Claims): what each includes, how much it defines and its open clashes (two includes defining one type, unsettled on its settings block) | `npx playblocks profile.list` |
| `profile.locale` | Read or set a profile's locale (us, ca, uk, au, eu or none): how dates, numbers and money are written | `npx playblocks profile.locale default us` |
| `profile.map` | The profile builder's catalog map: the default type catalog mapped onto an app from snapshots of its screens (per type: found and matched by the built-in, overridden by the profile or project with evidence, or not present; proposed new types), saved as a block in profiles/<App>/catalog-map.ts. --again reruns it on the same snapshots (what the upgrade check does) and lists what changed | `npx playblocks profile.map <app> [files]` |
| `profile.new` | Make a new, empty project profile: the folder profiles/<name>/ with its settings block, profile.ts (nested: Pega/Claims makes it inside Pega) | `npx playblocks profile.new Pega/Claims` |
| `profile.rows` | The whenever lines a profile's body holds (default: the root profile): its standalone rows, which reach wherever the profile is in force, each as the grammar reads it | `npx playblocks profile.rows [name]` |
| `profile.settle` | Settle a clash between a profile's includes on its settings block: a winner for one type (--type Field --winner Pega; no winner removes the line), or --ordered to let the includes list's order decide | `npx playblocks profile.settle Claims --type Field --winner Pega` |
| `profile.show` | A profile with its includes resolved: every element type it puts in force and where it came from (its own, an included folder, a built-in profile), the clashes its settings block has not settled, and notes for the upgrade check | `npx playblocks profile.show Pega` |
| `profile.tree` | The built-in profile tree: global, then browser (a profile per browser, the platform profiles under it) and desktop (Windows, Mac, Linux), each with its name prefixes, the consonant-pair pattern, name attributes and the unknown-type fallback; the branch in force is marked | `npx playblocks profile.tree [at]` |
| `project.file` | One project file: its text, and for YAML, JSON and XML what it holds as data | `npx playblocks project.file <path>` |
| `project.files` | The project's folders and files as one nested tree, each file with its kind (test, flow, call, data, profile) | `npx playblocks project.files` |
| `project.new` | A new file (--text, or empty) or --folder in the project | `npx playblocks project.new data/users/carol.yaml --text "{}"` |
| `project.ready` | Whether the project can run its tests: PlayBlocks installed where its package.json names it (node_modules/playblocks), and what to do when it is not | `npx playblocks project.ready` |
| `project.save` | Write one project file that is not code (data, text, .cmd); YAML, JSON and XML must still read | `npx playblocks project.save <path> <text>` |
| `project.search` | Search the whole project at once: file names, test and flow titles, data keys and values; one ranked list with where each hit is | `npx playblocks project.search <query>` |
| `projects.list` | The project's Playwright projects (profiles) and what each sets: browser, base URL, screen, device traits, workers, PlayBlocks settings. Run them with test --project a,b | `npx playblocks projects.list` |
| `pwconfig.options` | Every option the installed Playwright supports: plain name, value, where it comes from (your file, default, needed to run, Playwright's default), its description, whether it is General | `npx playblocks pwconfig.options` |
| `pwconfig.reset` | Take one setting out of playwright.config.ts (its own line), so Playwright's default applies again | `npx playblocks pwconfig.reset <path>` |
| `pwconfig.set` | Change one plain value in playwright.config.ts in place (workers, retries, use.headless ...), keeping the file's layout and comments | `npx playblocks pwconfig.set <path> <value>` |
| `pwconfig.show` | Playwright's config as the master block's top slot shows it: each top-level setting and use.<name>, a plain value or the code that works it out; and the plain values PlayBlocks sets by default (its defaults block shows them, view only) | `npx playblocks pwconfig.show` |
| `query.view` | Draw what a query means on the page: a labelled border for each place it looks in or by (in, with, near …), outermost first, the element it picks lit, and the claim on it last; misses are reported. A click on a query block in the Workbench does the same | `npx playblocks query.view 'the "Save" Button in the "Main" Section' --claim "is enabled"` |
| `record.list` | Steps recorded so far | `npx playblocks record.list` |
| `record.start` | Record the person's actions as reusable step sentences (or Playwright code when no sentence fits) | `npx playblocks record.start` |
| `record.stop` | Stop recording and return the recorded steps, including what the page sends late (it is flushed first) | `npx playblocks record.stop` |
| `records.branch` | Write the spec as it ran into a new spec file linked to the record | `npx playblocks records.branch <id> --name <name>` |
| `records.clean` | Clean up old local run records now, by the root profile's run-wide cleanUp setting (profiles/default/profile.ts, cleanUp: { days, size, on }); for a scheduled CI job. Pinned runs and the newest launch are kept | `npx playblocks records.clean` |
| `records.entities` | Find entity usages across records | `npx playblocks records.entities [kind] [id]` |
| `records.errors` | Find errors across records | `npx playblocks records.errors` |
| `records.export` | Export a record or a whole launch as one zip | `npx playblocks records.export <id>` |
| `records.launches` | List launches with counts and commit | `npx playblocks records.launches` |
| `records.list` | List run records, newest first | `npx playblocks records.list --launch l7` |
| `records.open` | Show one record, with its diagnosis (diagnosis.md and the failure recording) when it failed; --perf reads the performance trace; --html writes a report | `npx playblocks records.open <id>` |
| `records.pin` | Pin a launch so pruning old records never removes it (--off unpins it) | `npx playblocks records.pin <launch>` |
| `records.rerun` | Rerun the test of a record at its commit with its uncommitted changes (not where those hold a secret, which is kept masked) | `npx playblocks records.rerun <id>` |
| `records.rerun-cleanup` | Remove a worktree kept by records rerun --keep (its node_modules link first, never the link target) | `npx playblocks records.rerun-cleanup <path>` |
| `report.coverage` | Make a PlayBlocks coverage report (the agents' guide, coverage-report): the structured part from the profile builder's catalog maps, every app word scrubbed into placeholders; refused while it holds a URL, host, e-mail, address, long number, a deny-list name (--deny, or coverage-deny.txt) or page text. Writes coverage-report/coverage-report.yaml and notes.md for the person to read and post by hand; uploads nothing | `npx playblocks report.coverage [profiles]` |
| `reserved.list` | The reserved objects: PlayBlocks' own ($INITIATOR, $BROWSERS, $BROWSER, $APPS, $APP) and the project's (defineConstant, defineLive), found by reading its code without running it | `npx playblocks reserved.list` |
| `resize` | Resize the session window to any width and height (browser sessions) | `npx playblocks resize <width> <height>` |
| `resolve` | Resolve a {{...}} template (secrets masked) | `npx playblocks resolve <template>` |
| `reveal` | Bring a reachable element into view the way a person would (scroll, expand, open, resize) | `npx playblocks reveal <target>` |
| `run` | Run an operation by name with JSON input | `npx playblocks run <op>` |
| `runs.attachment` | A screenshot kept with a run record, as a data URL (for the replay bar) | `npx playblocks runs.attachment --launch <launch> --dir <dir> --file <file>` |
| `runs.baseline` | Mark a run as the golden baseline, or clear that mark. The mark is a tag on the record | `npx playblocks runs.baseline <run> <action>` |
| `runs.beside` | The other runs of a run's test that it is compared with: the latest, the last pass before it and the golden run, each by its id | `npx playblocks runs.beside <run>` |
| `runs.cause` | Why a run failed, in one small reply: the first failing step, what is new on the page it left, the earlier step where it diverged from the last pass, and the first signal | `npx playblocks runs.cause <run>` |
| `runs.diff` | Two runs side by side (last pass, or --baseline last-pass\|golden\|rolling:N): where the script and the steps diverge. A line that says the baseline is of another definition means the sentences changed | `npx playblocks runs.diff r42` |
| `runs.flip` | A run's moments, worked out from its log: its steps, pictures, kept pages, what happened between them and the pointer's path, all on one clock | `npx playblocks runs.flip --launch <launch> --dir <dir>` |
| `runs.log` | The latest run of each test in a spec, for the log view: steps with status, each phrase as it ran (time and outcome), the warnings, every resolved value (with its layer), and every save (with its step); live events while a run is going | `npx playblocks runs.log <file>` |
| `runs.own` | What PlayBlocks' own work cost a run: a line for each step with its time, its own time, the largest parts and the DevTools calls; then the test's sum, the pages and pictures kept, and the memory left after a full collection | `npx playblocks runs.own r42 --over 500` |
| `runs.summary` | Start here: a launch in a few lines (failed tests, failure groups, signals), or one test with its failing step, first signs, baseline differences and next calls | `npx playblocks runs.summary --run r42` |
| `runs.trend` | One test over its last runs: result, duration, PlayBlocks' own work in it (own), script version, commit, and where it diverged | `npx playblocks runs.trend <test>` |
| `runs.window` | One window on the timeline around a failure (its step from start to error), a pointer or a time: logs, calls, signals, pictures and steps, in order. --back moves the window to where the run diverged from the last pass | `npx playblocks runs.window <run> --at <at>` |
| `sandbox.clean` | Drop every expired sandbox | `npx playblocks sandbox.clean` |
| `sandbox.create` | Make a sandbox: a throw-away branch of the project files inside .playblocks/sandboxes/ (owner, time to live) | `npx playblocks sandbox.create <name>` |
| `sandbox.delete` | Delete a file in a sandbox only (a tombstone) | `npx playblocks sandbox.delete <name> <path>` |
| `sandbox.diff` | What a sandbox changes (add, update, delete), and which files the project changed since (conflicts) | `npx playblocks sandbox.diff <name>` |
| `sandbox.drop` | Delete a sandbox and everything in it | `npx playblocks sandbox.drop <name>` |
| `sandbox.list` | The sandboxes, with their owner, age, changes and whether they have expired | `npx playblocks sandbox.list` |
| `sandbox.promote` | Copy a sandbox's changes into the project (refuses files the project changed since, unless --force) | `npx playblocks sandbox.promote <name>` |
| `sandbox.read` | A file as the sandbox sees it (its own copy, or the project file) | `npx playblocks sandbox.read <name> <path>` |
| `sandbox.run` | Run tests on the project with a sandbox's changes applied; the records join the project's results | `npx playblocks sandbox.run <name>` |
| `sandbox.write` | Put a file's new text into a sandbox (the project's own file is untouched); --from copies a file's text | `npx playblocks sandbox.write <name> <path>` |
| `scratch.clear` | Take everything off the scratch area (it only ever lived in the browser) | `npx playblocks scratch.clear` |
| `scratch.open` | Open the scratch area in the Workbench: a canvas to try blocks on, never saved into the project (kept in the browser until cleared); --close closes it | `npx playblocks scratch.open` |
| `scratch.state` | What is on the scratch area: whether it is open, its block kinds and its sentence steps | `npx playblocks scratch.state` |
| `screen.picture` | A screen block's picture (as a data URL, scaled by the browser) and the elements its steps act on | `npx playblocks screen.picture <name>` |
| `screenshot` | Save a screenshot of what is on screen (--full for the whole page; --of <element> for part of it, --around <px> to grow it; --marks numbers the controls) | `npx playblocks screenshot [path]` |
| `screenshot.diff` | How the live screen differs from a stored picture: the percent changed, whether it is a shift or a new region, and the boxes. No picture is returned. With no picture named, the screen now against the session's last screenshot (the unmarked one, when --marks drew on it) | `npx playblocks screenshot.diff [a] [b]` |
| `search.across` | The same failure, template or text across tests and runs: grouped by test with counts, first and last seen | `npx playblocks search.across` |
| `search.exact` | The source's own matcher inside a pointer: a composite query in a snapshot (css=, xpath=, role=, a description), log fields in a test or span (k=error src=net text~"..."), or in a picture region a sign at any size (template:error-icon, template:warning-icon), a template (template:<PNG file>) or a change against another picture (change:img:<id>) | `npx playblocks search.exact <ptr> --q <q>` |
| `search.find` | Start here to look for anything: search text anywhere (logs, deep logs, what was on screen, snapshots, pictures by their text); only counts and pointers with a few words. Then narrow inside a pointer | `npx playblocks search.find "Out of stock" --run r42` |
| `search.first` | Where a text first appeared in a test: in the log, the network and console, and on screen, in time order | `npx playblocks search.first <q> --run <run>` |
| `search.narrow` | Search inside one pointer: a test (r1a2b), a step (r1a2b/st9), an entry and what is inside it (r1a2b/e12), a span (r1a2b/e10..e40), a time range (r1a2b/t1000..5000), a snapshot or a node (snap:<key>/n12), a picture region (img:<id>@x,y,w,h) | `npx playblocks search.narrow <ptr>` |
| `search.similar` | Entries like one (an error, say): the same template first, then near matches by MinHash, marked same or similar | `npx playblocks search.similar <ref>` |
| `search.text` | Search logs (and what was on screen) by words, "exact case", 'any case' or /regex/: pointer rows with the match | `npx playblocks search.text "Out of stock" --run r42` |
| `select` | Run a query (AND, OR, NOT, >>, colours, named selectors) on a saved snapshot, with an explanation | `npx playblocks select <file> <q>` |
| `select.format` | Write a query tree back as text, with parentheses only where they are needed | `npx playblocks select.format --tree <tree>` |
| `select.parse` | Read a query into its tree (operands, AND, OR, NOT, >>), for query blocks | `npx playblocks select.parse <q>` |
| `sentence.fills` | What may fill an input of a kind, each as a line writes it: the words written out, a value of each value type (as the type is written), a thing of each element type | `npx playblocks sentence.fills 'Row/date'` |
| `sentence.fits` | For a thing, the words it does not take, by kind:key (a verb, a state, a place word or a part needs a tag its type does not carry); for a phrase, the element types that do not carry a tag one of its words needs | `npx playblocks sentence.fits --thing 'the "Name" Textbox'` |
| `sentence.kinds` | The kinds a value of a line may be read as where it stands, each with the value written so (a reference as a slot of that kind, a text as a value of that type), and for a slot of words the words the line reads with | `npx playblocks sentence.kinds 'enter "{{amount}}" into the "Price" Textbox' --value '"{{amount}}"'` |
| `sentence.read` | Cut lines into the pieces the Workbench's blocks show (phrases, joins, queries with their parts), or say where each stops; a line that runs one thing comes with its parts, and with what the flow it names takes | `npx playblocks sentence.read <lines>` |
| `services.check` | Check services now (their address and their read-only calls), without a test run: the Services page's Rerun | `npx playblocks services.check [name]` |
| `services.harvest` | Propose entries for data/services.yaml from the service calls and from every server the tests talked to; --write adds the ones not listed yet | `npx playblocks services.harvest` |
| `services.init` | Start the standard service health test: tests/health.spec.ts, and data/services.yaml from the harvest when it is missing | `npx playblocks services.init` |
| `services.list` | The services the tests depend on (data/services.yaml), with their health history, the tests that use each, and servers seen in runs but not listed | `npx playblocks services.list` |
| `session.list` | List sessions | `npx playblocks session.list` |
| `session.profile` | The session's own settings (its block, under the run's): show them and the timeline in force, or set them with --profile, e.g. {"timeline":"dense"} to keep each request's async stack; {} clears them. One call takes the same --profile for itself alone (step, act, batch) | `npx playblocks session.profile --profile '{"timeline":"dense"}'` |
| `session.start` | Start a browser session (optionally open a URL), or a desktop session with --app or --window | `npx playblocks session.start https://shop.example.com --headed` |
| `session.stop` | Stop a session (or all with --all) | `npx playblocks session.stop` |
| `settings.at` | What the blocks around a step and the lines before it have set there, read off the steps as they are written (`set the "waitTime" setting to 10 seconds`): for each setting the value, the step whose block or line set it, and the lines that may have changed it since | `npx playblocks settings.at --steps '[{"sentence":"set the \"waitTime\" setting to 10 seconds"},{"sentence":"click the \"Save\" Button"}]' --at 1` |
| `settings.network` | The network doctor: which proxy and certificates are used and where they came from, certificates expiring soon, machine-wide variables that quietly override the project, and (with --reach) whether the proxy and each target answer | `npx playblocks settings.network [targets]` |
| `settings.set` | Write the settings of a settings block: the master block's (profiles/default/profile.ts, its header; its body is kept) or, with --profile, a profile's (profiles/<name>/profile.ts; how the profile is made is kept). The whole map, as the panel shows it; or one setting with --key and --value, keeping the rest | `npx playblocks settings.set --key dialogWait --value 5000 --profile Pega` |
| `settings.show` | PlayBlocks' default settings, the master block's (the root profile, the project's settings for everything: profiles/default/profile.ts), the launch block's rows (each setting's value before any test, the layer it came from: master, a named profile, environment, Workbench, and the reference that gives it), and help for each (the settings panel) | `npx playblocks settings.show` |
| `shots.at` | What was on screen at a step (or a time): the picture as a pointer, what changed, and the text a person saw there | `npx playblocks shots.at <run>` |
| `shots.diff` | How two pictures differ: the share changed and up to 4 boxes (no image) | `npx playblocks shots.diff <a> <b>` |
| `shots.find` | The first step whose screen showed a text (from the pages kept before element actions and the failure copy) | `npx playblocks shots.find <run> --q <q>` |
| `shots.get` | A picture (a step picture, or the page at a failure): its metadata (default), or the file to open, only when its meaning matters | `npx playblocks shots.get snap:r1a2b.failure --as file` |
| `shots.similar` | Has a screen like this been seen before? A step picture (img:<id>, or a run with --step) against every picture in the history: where it looked alike, where only its colours (app or theme) match, and the page style | `npx playblocks shots.similar <ref>` |
| `shots.text` | Words read from a picture by the Windows OCR engine (another platform says it cannot), with their boxes. A path, an img: id, or the live session when neither is given | `npx playblocks shots.text [ref]` |
| `shots.timeline` | A test's pictures step by step: the share of the screen each step changed, steps that look the same folded, areas ignored as volatile | `npx playblocks shots.timeline <run>` |
| `signals.first` | For a failed test: where each signal first appeared, and whether it was still there at the failure | `npx playblocks signals.first <run>` |
| `signals.list` | Signal hits across a launch (or since a time), counted, with pointers; by signal or machine | `npx playblocks signals.list` |
| `signals.registry` | The signals in force (PlayBlocks' own and the project's, from the master block), each with what it means | `npx playblocks signals.registry` |
| `signals.scan` | Scan a test or a whole launch for signals now (passed tests too): writes the hits, never changes a test | `npx playblocks signals.scan` |
| `signals.try` | Dry run of a signal definition on a run or launch: what it would hit (for writing new signals) | `npx playblocks signals.try --def <def>` |
| `snap` | Snapshot the session: compact outline (human mode: visible and reachable only). The head gives targets (controls to act on) and, for a desktop window, window=normal\|minimized\|maximized | `npx playblocks snap` |
| `snap.diff` | Lines that appeared, changed or vanished between two snapshots (a live session, or stored pointers snap:<id>). --since compares one snapshot with the latest | `npx playblocks snap.diff` |
| `snapshot.at` | What is at a point of a saved snapshot: the nodes there, top-most first | `npx playblocks snapshot.at <file> <x> <y>` |
| `snapshot.evidence` | One node's evidence: every source's claim, the facts behind its level, and what could not be checked | `npx playblocks snapshot.evidence <file> <ref>` |
| `snapshot.focus` | The focus mode: a mini composite of one element (a ref) or region (x,y,w,h) of a saved snapshot, linked to it: its box within the parent, the parent's refs, order and boxes kept, so what is found in it maps straight back. Saved beside the parent as <file>.focus-<ref>.json; replies with its outline | `npx playblocks snapshot.focus <file> [ref]` |
| `snapshot.node` | Details of one node: role, name, level, reveal, label, identity | `npx playblocks snapshot.node <file> <ref>` |
| `snapshot.outline` | Compact outline of a saved snapshot: a file, or a pointer (a session's s1-3, the page a run kept at its failure, snap:r1a2b.failure) | `npx playblocks snapshot.outline snap:r1a2b.failure --roles button,textbox` |
| `snapshot.query` | Query a saved snapshot (CSS, XPath, role=, text=, ref, or an element description) | `npx playblocks snapshot.query <file> <q>` |
| `snapshot.replay` | Find a node of one snapshot in another (reports the strategy that matched) | `npx playblocks snapshot.replay <from> <ref> <to>` |
| `spec.emit` | Turn blocks into spec text without saving | `npx playblocks spec.emit --model <model>` |
| `spec.list` | List spec files in the project | `npx playblocks spec.list` |
| `spec.new` | A new test file with one test (tests/<name>.spec.ts), or --flow a flow file (flows/<name>.ts) | `npx playblocks spec.new "Checkout with a coupon"` |
| `spec.open` | Open a spec file as blocks (code outside the PlayBlocks shape stays as code blocks) | `npx playblocks spec.open tests/checkout.spec.ts --outline` |
| `spec.parse` | Turn spec text into blocks | `npx playblocks spec.parse --text <text>` |
| `spec.profiles` | Which named profile each block of a file is under, whichever way the file switches it on (a line in front, a block around it, its own option, a hook): for each block that says its id (`canvas`), the profile it is read under (`own`; what holds steps: the one at the end of them) and the one for what is put right behind it (`behind`); left out where that is the default | `npx playblocks spec.profiles --model <model>` |
| `spec.save` | Save blocks back to the spec file (unchanged blocks keep their exact text) | `npx playblocks spec.save <file> --model <model>` |
| `spec.scope` | Everything in force at one block: each setting with the layer it came from (defaults, master block, launch, each enclosing block), the profile chain, and the given lines fused to it (those just above it); --run adds what the last run resolved there, each value with its layer | `npx playblocks spec.scope tests/checkout.spec.ts 2/0 --run` |
| `spec.tree` | A test or flow file as its blocks, one level at a time (like log.tree): each block with its pointer, kind, short label, line and, for a step, the run log key (file:line:hash); --at opens one block, --find lists every block whose label holds the text | `npx playblocks spec.tree tests/checkout.spec.ts --find "Pay"` |
| `state.clear` | Clear the session's cookies and the page origin's storage (local, session, IndexedDB, caches, service workers); names what was removed | `npx playblocks state.clear` |
| `state.diff` | What changed since a state.digest, in the kinds both hold. With no baseline, against an empty page: anything present is new. Names only | `npx playblocks state.diff` |
| `state.digest` | Names, sizes and hashes, no values. Human mode: what a person sees (the page's address, title and text, each field's value). Full mode adds cookies, storage, IndexedDB, caches and service workers | `npx playblocks state.digest` |
| `step` | Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible. The session stays open; the reply ends with the page at a glance: what shouts, what changed and the controls | `npx playblocks step <sentence>` |
| `styles` | The matched CSS rules of one element: the winning declaration, the ones it overrides, and a custom property resolved. Under 2 KB | `npx playblocks styles <ref>` |
| `suite.list` | The suites in the data tree (data/suites/) | `npx playblocks suite.list` |
| `suite.run` | Run a suite (data/suites/<name>.yaml): each test on its own, grouped under one launch | `npx playblocks suite.run <name>` |
| `suite.show` | Show what a suite picks and the filter it runs with | `npx playblocks suite.show <name>` |
| `targets` | What a run step can run, read from the folders without running anything: calls, apps and their flows, flows, tests; each with the reference to write in run "..." | `npx playblocks targets` |
| `template.check` | Problems in a {{ }} template (bad syntax, unknown functions, a name read as subtraction), for red pills | `npx playblocks template.check <text>` |
| `test` | Run Playwright tests with the PlayBlocks defaults merged with the project config | `npx playblocks test [files]` |
| `trail.state` | The step a Workbench run is on now and the two before it (the execution trail), and whether it is paused | `npx playblocks trail.state` |
| `triage` | Triage a failure in one call: find the test (by title or error text), its history, whether it is the same test as when it last passed, what changed, and what else failed with it (the environment) | `npx playblocks triage <target>` |
| `trial.answer` | An efficiency trial's answer to one task (the task's id, then the answer); scored when the trial stops | `npx playblocks trial.answer <task> <answer>` |
| `trial.init` | Write the field-trial kit into the project (trials/README.md and the answers schema) | `npx playblocks trial.init` |
| `trial.list` | The trials in this project, oldest first, with their main measures | `npx playblocks trial.list` |
| `trial.report` | The agent's own words for the running (or latest) trial: missing, unclear, shorter, wished-for tools, cold start | `npx playblocks trial.report` |
| `trial.start` | Start a field trial: from now on every CLI and MCP call in this project is timed and logged | `npx playblocks trial.start --agent <agent>` |
| `trial.stop` | Stop the running trial and write its report (report.json and report.html) from the call log | `npx playblocks trial.stop` |
| `tutorial.back` | The running tutorial's previous step | `npx playblocks tutorial.back` |
| `tutorial.list` | The built-in Workbench tutorials (one walks through the Workbench and builds a click step; one per block kind): id, title, steps. They ship with PlayBlocks; no op writes one | `npx playblocks tutorial.list` |
| `tutorial.next` | The running tutorial's next step; refused while the step waits for the person to do it | `npx playblocks tutorial.next` |
| `tutorial.start` | Start a tutorial in the Workbench window for the person (tutorial.list names them; "workbench" is the first one). It goes one step at a time and waits for the person | `npx playblocks tutorial.start <id>` |
| `tutorial.state` | The running tutorial and its step, whether it waits for the person, and the progress kept in the browser | `npx playblocks tutorial.state` |
| `tutorial.stop` | Stop the running tutorial (its progress stays in the browser) | `npx playblocks tutorial.stop` |
| `types.family` | Every element type with the types it builds on and the types that build on it (its variants), and whether its plural is a guess | `npx playblocks types.family` |
| `upgrade.check` | After a PlayBlocks upgrade: list what changed in the built-in element types and built-in profiles since the project last checked (pb_settings/upgrade.ts), find the tests that use them, rerun each profile's catalog map on its own snapshots (profile map --again) and only those tests, and report. A tool, never part of a plain run; warnings only. The first check records the baseline | `npx playblocks upgrade.check` |
| `valuetypes.generate` | Make up values of a value type (for test data), each with its members | `npx playblocks valuetypes.generate <name>` |
| `valuetypes.list` | Every value type in force (in a profile with --profile): the ways it is written, its members, the type it is a variant of, what it reads and refuses, whether it can make one up, what of it is code, and where it was defined; one a run would stop at says why (refused) | `npx playblocks valuetypes.list` |
| `valuetypes.try` | Try a value type on some text: the values of it in the text (and what is only written like one), whether the whole text is one and why not, and each value’s members | `npx playblocks valuetypes.try order-id "your order ORD-104233 is ready"` |
| `variants` | The page's own variants, read from its style sheets through DevTools (widths, orientation, pointer, colour scheme, motion, contrast, forced colours, print); with --try, each is applied in turn and what a person sees changes is listed | `npx playblocks variants` |
| `view.drop` | Forget one filter, or all of them when no name is given | `npx playblocks view.drop [name]` |
| `view.list` | The filters set on this session | `npx playblocks view.list` |
| `view.set` | Remember a filter: a step sentence the grammar reads. It is resolved when a call uses it | `npx playblocks view.set <name> <query>` |
| `visual.compare` | A test's step pictures against its last pass: steps that look different, and steps whose change pattern differs (information only) | `npx playblocks visual.compare <run>` |
| `vitals` | The page's vital signs, short: load timings, LCP, CLS, INP so far, long tasks, DOM size and JS heap (read with Performance observers and the DevTools Performance domain) | `npx playblocks vitals` |
| `wait` | Wait for text to appear (or disappear with --gone), a load state, or a number of milliseconds | `npx playblocks wait [text]` |
| `watch` | The session's event stream: console, errors (with stacks), network (joined by id), WebSockets, dialogs, downloads, navigation, the person's own input and DOM changes. --since is the cursor; --wait returns as soon as a matching row arrives | `npx playblocks watch` |
| `wb.add` | Add a whole block to the open canvas by its kind (wb.blocks lists them): after the selected step, else at the end of the root block; a value goes in a free slot of the selected block | `npx playblocks wb.add <type>` |
| `wb.blocks` | The whole blocks the canvas offers, by group of the block catalog, each with its plain name, one line of help and its colour role; a query narrows them, and a word of a step puts the block that holds it first | `npx playblocks wb.blocks [q]` |
| `wb.command` | The Workbench command registry (every menu item, shortcut and palette entry, each with the op behind it); with a name, run that command in the window | `npx playblocks wb.command [command]` |
| `wb.dashboard` | Show the dashboard in the Workbench window, filtered (text, status, tag, entity, error, launch, run) or as the timeline | `npx playblocks wb.dashboard` |
| `wb.dialog` | Close a dialog open in the Workbench window by its id, or every one; wb.state lists the open dialogs | `npx playblocks wb.dialog <close>` |
| `wb.done` | The Workbench window finished an action (used by the window itself) | `npx playblocks wb.done --id <id>` |
| `wb.explorer` | Drive the Explorer: pick its mode (tests, flows, data, files), filter it, expand or collapse a node, or reveal and select one by pointer (file:…, data:…; defs:… shows that profile, kind or entry in the Inspector's profile editor) | `npx playblocks wb.explorer --reveal defs:project/Pega/type` |
| `wb.highlight` | Point at blocks without changing the selection: a dashed outline labelled "highlighted by agent"; --clear takes it away | `npx playblocks wb.highlight [blocks]` |
| `wb.layout` | Read or arrange the Workbench window: panel sizes and collapse (explorer, inspector: the Profile panel on the right, chat), the Explorer mode, theme, density, and the Workbench preferences (most tabs open, the view a test opens in); --reset first restores the panels | `npx playblocks wb.layout --mode flows --maxTabs 8` |
| `wb.mark` | Mark a Workbench component by its name (block:<id>, palette:<type>, row:<path>, tab:<file>, button:<command>, … as wb.state --markable and wb.snap list them) with a style and a word, and an optional note shown in it; never changes the test | `npx playblocks wb.mark <target>` |
| `wb.menu` | Open a menu of the top bar (File, View, Run, Settings, Help, or one of the project's own) and keep it open to show it to the person, or close it; wb.state reports the open menu | `npx playblocks wb.menu [open]` |
| `wb.mirror` | The session page mirrored in the Workbench: frame (its picture when the screen changes), the person's click, dblclick, move, wheel, key or type passed to it, or pick (the element there onto the palette) | `npx playblocks wb.mirror <action>` |
| `wb.open` | Open a spec (or flow) in the Workbench window, as blocks; or a definition by its pointer (defs:project/Pega/type/Dropdown opens it in Blockly, as a click on its row does) | `npx playblocks wb.open defs:project/type/Picker` |
| `wb.query` | Open the query builder in the Workbench with a query, its counts checked on the session | `npx playblocks wb.query <q>` |
| `wb.report` | The Workbench window reports what it shows (used by the window itself) | `npx playblocks wb.report --state <state>` |
| `wb.search` | Drive the search box: the query and the scopes it covers (tests, flows, data, definitions, files); returns the hits it shows | `npx playblocks wb.search [q]` |
| `wb.select` | The shared block selection: select a block (by its text, or the nth step: #3), scroll to it and make it flash; or several (--blocks), add to the selection, toggle, a range from the anchor, or clear it. The person sees it labelled "selected by agent" | `npx playblocks wb.select [block]` |
| `wb.snap` | The Workbench window as the person sees it, in tagged parts (blocks, fields, rows, tabs, menus, chat, dialogs, focus and caret). For when it matters exactly what the person sees (confusion between you and them), for debugging PlayBlocks, or when the person asks; not for routine reads (wb.state). --since <counter> answers "same" in a few bytes when nothing changed | `npx playblocks wb.snap --since 12` |
| `wb.state` | What the Workbench window shows now: the file, the view, the root block and the blocks parked beside it, the selected block and the shared selection (who selected each), the dashboard, the layout, the open tabs, the Explorer, the search box, the open menu and dialogs, and Follow the agent | `npx playblocks wb.state --markable` |
| `wb.styles` | The style dictionary: what each visual style in the Workbench blocks means (full-mode outline, picked, whenever rows switched, inherited, the value styles of pills, the colour roles); the block info shows the same entries | `npx playblocks wb.styles [style]` |
| `wb.tab` | The canvas tabs: list them (file, dirty), switch to one, or close one; a tab with unsaved edits is never closed by an agent | `npx playblocks wb.tab` |
| `wb.unmark` | Remove a mark by its id, or every mark with --all (the component is left as it was) | `npx playblocks wb.unmark [id]` |
| `wb.view` | Switch the Workbench view: blocks, code, or the log view (templates or resolved values) of a run (--run <launch id>, default the latest) | `npx playblocks wb.view <mode>` |
| `workbench` | Start the Workbench GUI in a browser tab (also the session host for CLI calls) | `npx playblocks workbench` |
| `xref` | Everything in the records that touched an element: runs, steps, log lines, errors, and screenshots (newest first) | `npx playblocks xref <element>` |

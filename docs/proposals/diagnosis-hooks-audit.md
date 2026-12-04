# Proposal: failure recordings, step hooks, and the audit toggle

Status: decisions agreed by voice with Dan on 2026-12-03, 21:00 to 21:24 (section 7). Nothing is built
yet; building waits for Dan's go-ahead. Where section 7 disagrees with sections 1 to 6, section 7 wins.
Source: Dan's voice notes of 20:00 to 20:50 (`docs/review/build-2026-12-03.md`, last section) and the
research below.

Plain-language glossary used below:

- **Playwright trace**: Playwright's own recording of a test (each action, the page's structure before
  and after it, network, console). Opened in Playwright's Trace Viewer.
- **Performance trace**: Chrome's own low-level recording of what the browser was busy with (scripts,
  layout, painting, network timing), the thing DevTools' Performance panel shows.
- **Screencast**: a stream of pictures of the page as it changes (a cheap video).
- **Accessibility snapshot**: the page as a screen reader sees it (roles and names in a tree, as text).
- **CDP**: the Chrome DevTools Protocol, the low-level channel DevTools itself uses to talk to Chrome.
- **Lighthouse timespan**: a Lighthouse audit over a stretch of time while steps run, rather than a
  fresh page load.

## 0. Groundwork shared by all three

**One marker for "this is a Workbench run".** Today a sandbox run sets `PLAYBLOCKS_SANDBOX`, and a
Workbench run is only recognisable by `PLAYBLOCKS_PACE` or `PLAYBLOCKS_BREAKPOINTS`. Proposal: the
Workbench's `test` op (and sandbox runs) set `PLAYBLOCKS_RUN_KIND=workbench`; one helper,
`runKind()`, answers `workbench` or `plain`. Everything below that is "Workbench only" asks it.

**Capabilities are probed, never assumed.** Each recorder and hook item declares what it needs
(`playwright >= 1.59`, `chromium`, `cdp`, `workbench`, `lighthouse`). Before first use it checks;
if something is missing it switches itself off for the rest of the test and writes one row to the
watch stream (`kind: diag`, `sub: unavailable`, with the reason), never an error. The run record lists
what was on and what was off, so a missing recording is explained, not mysterious.

## 1. Rolling recordings saved into a failure's diagnosis

### What exists today

- Every test is watched (`watch.ndjson`): console, page errors, network, WebSockets, the person's
  input, DOM changes, Chromium's log and page issues. A failed test gets `diagnosis.md`.
- Screenshots after each page interaction (setting `screenshots`, JPEG, attached as `after: ...`).
- Frozen pages before each element action (setting `frozenPages`).
- Playwright's trace with `retain-on-failure` (PlayBlocks' default config): recorded for every test,
  kept only for failures.
- `vitals` and `audit` for agents, on demand.

### What current Chromium and Playwright add (found in this research)

| New | Since | Why it helps |
| --- | --- | --- |
| `page.screencast.start({ onFrame, size })`: JPEG frames streamed to a callback, each with a timestamp; `fps` option | Playwright 1.59; fps 1.64 | A rolling screen recording without writing a video file: keep the last N seconds of frames in memory, save them only on failure. Works on all three browsers. |
| Trace `snapshots: { dom, aria, screen }` flags | Playwright 1.63 | A lighter Playwright trace for parallel runs: keep the accessibility view per action, drop the heavy DOM copies and screenshots. |
| Trace mode `retain-on-failure-and-retries`, live traces, `npx playwright trace actions / snapshot <n>` | Playwright 1.59 | Agents can read a trace from the command line without opening the viewer. |
| `page.ariaSnapshot({ mode: 'ai', depth, boxes })`, `ariaSnapshotJSON()`, `page.getByRef()` | Playwright 1.59 to 1.64 | A compact accessibility snapshot with refs an agent can act on, and element boxes. |
| CDP `Tracing.start` with `recordMode: 'recordContinuously'` and `traceBufferSizeInKb` | Chromium (long-standing, little used) | A true ring buffer: Chrome keeps only the latest slice of the performance trace in a fixed amount of memory, and `dataLossOccurred` says when it wrapped. Exactly the "rolling" behaviour, done by Chrome itself. |
| Category `disabled-by-default-devtools.screenshot` | Chromium | The performance trace can carry its own filmstrip, lined up with the timeline. |
| The DevTools trace engine (`@paulirish/trace_engine`, BSD-3) | already installed: Lighthouse 13.7 depends on it | Turns a trace of tens of MB into a few insights (LCP breakdown, layout-shift culprits, interaction delay, render-blocking requests, third parties), the same summary DevTools MCP gives agents. No new dependency. |
| Long Animation Frames (`long-animation-frame` entries) | Chrome 123 | A cheap in-page record of every frame that took over 50 ms, with the script and function that caused it. The light-mode stand-in for a performance trace. |
| `puppeteer-core` | already installed with Lighthouse | Needed by Lighthouse user flows (the audit toggle, section 3). No new dependency. |

### The recorders

| Recorder | How | Kept | Cost | Light | Full |
| --- | --- | --- | --- | --- | --- |
| Watch stream | as today | ring of 5000 rows | small | on | on |
| Slow frames and layout shifts | in-page observer (Long Animation Frames, layout shift, event timing) into a ring of 200 entries | ring | very small | on | on |
| Accessibility snapshot | `page.ariaSnapshot({ mode: 'ai' })` at the moment of failure (with `boxes` in full) | one, plus the last frozen page before it | one call | on | on |
| Screen recording | `page.screencast` frames (CDP `Page.startScreencast` as fallback) | last 20 s at 5 fps, 800 px wide (full) | moderate | off: the after-interaction screenshots already give a picture per step | on |
| Performance trace | CDP `Tracing`, continuous ring buffer, DevTools' own categories | last ~32 MB of trace (roughly 20 to 60 s) | noticeable (roughly 5 to 15% CPU while recording; to be measured) | off | on |
| Playwright trace | Playwright's `trace` option, set per level | whole test, kept on failure | depends on snapshots | `snapshots: { aria: true }` only | full DOM, aria and screen |
| Event listeners of the failing target | CDP `DOMDebugger.getEventListeners` | at failure | one call | off | on |

"Rolling" means the recording runs the whole test but only its most recent stretch is ever held, by
time (`window`, default 30 seconds) and by steps (the last 5 steps). Nothing is written to disk
unless the test fails, so a passing test costs only the recording itself.

### Levels and who picks them

Setting `diagnosis` (cascades like the other settings): `off` (default, everywhere), `light` or
`full` (decision 1). Every recorder runs on plain Playwright, so it can be switched on for CI too;
reading the trace engine's insights happens when the diagnosis is opened (below).

- A block or step can raise it for itself (`diagnosis: full` around the flaky checkout), which is the
  usual way to focus on one part of a long test.

Finer control when wanted: `diagnosis: { level: 'light', screen: true, window: '45 seconds' }`.

### What a failure saves

In the test's run record, folder `diagnosis/`:

- `diagnosis.md`: today's summary plus three new sections, each a few lines: **Slow work near the
  failure** (frames over 50 ms in the last window, with the script and function), **Performance
  insights** (full only: the trace engine's findings for the window, such as "layout shift of 0.31
  caused by an image without size"), **What the screen reader saw** (the accessibility snapshot
  around the failing target, trimmed).
- `perf-trace.json.gz` (full): opens in DevTools' Performance panel or Perfetto.
- `screen/` frames and `screen.html` (full): a flip-book of the last seconds, built like picture
  mode's flip-book; no video encoder needed.
- `aria.yaml`, and the Playwright trace as today.

The trace engine runs lazily when an agent or the Workbench opens the diagnosis (`diagnose --perf`),
not inside the test, so the test worker never loads it and the run finishes sooner. The Workbench's
Run view gets a Diagnosis tab; the dashboard links the files.

### Safety

- Every recorder starts lazily, is wrapped so a failure inside it is a `diag` row and never a test
  failure, and has a size cap.
- Only one performance trace can run per browser, so the recorder pauses while a Lighthouse audit
  (section 3) or an agent's own `cdp Tracing` call holds it, and the diagnosis notes the gap.
- Masking: frames and snapshots go through the same rules as screenshots today (password fields are
  never shown as typed; secret keys masked in text). Performance traces can hold URLs and some text;
  they are masked with `maskText` before saving.
- Firefox and WebKit: CDP recorders are quietly off; screencast, accessibility and the in-page
  observer still work. Desktop (Windows driver) tests: only screenshots apply.

## 2. Hooks before and after each phrase and each step

### Shape

A new cascading setting, `hooks`, set at the same places as every other setting: the project file,
`settings({...})` in a test, a flow, any block (log container, repeat, ensure/verify block), and a
single step (`pb(sentence, { settings: { hooks } })`). Empty by default.

```yaml
# playblocks.settings.yaml
hooks:
  afterPhrase:
    shot: { do: screenshot, when: { position: last } }
  beforeStep:
    loading: { do: wait for loading to finish }
  afterStep:
    cart: { run: "Log the cart", if: "{{$HOOK.failed}}" }
    perf: { do: audit snapshot }          # Workbench only; skipped on plain runs
```

Four moments: `beforePhrase`, `afterPhrase`, `beforeStep`, `afterStep`. Each holds named items.

### Cascading by name

Hooks merge by item name rather than replacing the whole list, so a nested block can:

- add an item (`hooks: { afterStep: { audit: {...} } }`),
- switch one inherited item off (`hooks: { afterPhrase: { shot: off } }`),
- clear everything inherited for one moment (`hooks: { afterPhrase: { inherit: false } }`).

Order: `before` hooks run outermost first, `after` hooks innermost first (like layers of an onion),
and within one level in the order written.

### What a hook knows

Inside a hook, `{{$HOOK}}` (a reserved object, in capitals like `$SYSTEM`) holds: `moment`,
`kind` (phrase or step), `index` and `count` (from 1), `first`, `last`, `only`, `verb`, `phrase`,
`sentence`, `depth`, the step's `name` if it has one, and after the phrase or step: `status`,
`passed`, `failed`, `error` (with its kind code), `ms`, `result`. `when` is a short form for the common
cases (`position: first | last | only | any`, `verbs: [click, enter]`, `kinds: page | element | check`,
`status: failed`); `if` takes any condition, as an inline if does.

### What a hook can do

A small catalog of built-in items, each tagged with where it runs, plus "run a flow or named step":

| Item | Runs on | Notes |
| --- | --- | --- |
| `screenshot` (optionally `caption`) | everywhere | the same JPEG as the automatic one |
| `freeze page` | everywhere | a frozen page for picture mode |
| `accessibility snapshot` | everywhere | attached as text |
| `log` (message with references) | everywhere | |
| `wait for loading to finish`, `wait N ms` | everywhere | |
| `run` a flow, named step or sentence | everywhere | an ordinary step, with "if it fails" |
| `mark diagnosis` | everywhere | starts a fresh rolling window here |
| `audit snapshot` | Workbench only | Lighthouse snapshot of the page as it is |
| `vitals`, `event listeners of it` | Workbench only | into the record |
| `pause` | Workbench only | a breakpoint that comes from a setting |

Items marked Workbench only are skipped on plain runs without an error; the run record notes once
per run that they were skipped and why, so a saved setting is always safe to commit.

### Rules

- A hook's own steps never trigger hooks (no loops).
- "If it fails" per item; built-in items default to ignore (a failed screenshot must never fail a
  test), a `run` item defaults to stop, like any step.
- Hooks show in the report as `before: <phrase>` / `after: <phrase>` steps folded under their step, so
  timing stays honest.
- The automatic waits (`phrasePause`, `chainedPause`, `stepPause`, focus rules, `conditionLook`) stay
  their own settings, as Dan asked.
- In the Workbench: a Hooks section in the settings panel (per moment, items as rows with their
  `when`), and a small hook badge on any block that sets or switches off hooks.

## 3. The audit toggle (replaces the "audit the page" step)

### Shape

Setting `audit`, cascading: `off` (default), `on`, or `{ categories, snapshot, name }`. Workbench
only: on plain runs it does nothing and costs nothing, so it is safe to save in a test file. This
replaces the 18:20 lock's rule that audits are never saved: the step is removed, along with its
"temporary" flag and the save refusal, because the setting is harmless outside the Workbench.

### Meaning

- A block where `audit` is set to on runs a Lighthouse timespan from the block's start to its end,
  covering everything nested inside.
- A nested block that does not set `audit` is simply part of the outer timespan.
- A nested block that sets `audit: off` pauses the outer one: the outer timespan ends before the
  nested block and a new part starts after it.
- A nested block that sets `audit: on` itself starts its own: the outer pauses, the inner runs as its
  own timespan, then the outer resumes.

One rule covers all of it: **every moment of the test belongs to the innermost block that set
`audit`**. Chrome allows only one performance trace per browser, so true overlapping timespans are
impossible; pausing and resuming is what makes "start its own" honest.

### What a timespan gives, and the snapshot at the end

A Lighthouse timespan measures a stretch of interaction; according to the Lighthouse team, the
timing metrics available there are Total Blocking Time and Cumulative Layout Shift (newer versions
add interaction responsiveness), plus best-practice checks. Accessibility and SEO checks need a
**snapshot** of the page as it stands. So by default (`snapshot: true`) each audited block also takes
a Lighthouse snapshot at its end; `snapshot: false` skips it.

### Results

- One Lighthouse flow report per test (`audit-flow.html` in the run record), each part named after
  its block ("Checkout", "Checkout (part 2)", "Pay").
- On each audited block's record: `$audit` with its scores, main metrics and what to fix first (the
  same short summary as the `audit` tool), shown in the Run view and the log view.
- The `audit` tool, "Audit page" in the Workbench, and agents' one-off audits stay as they are.

### How it runs (and what to check in a spike first)

- Lighthouse user flows need a Puppeteer page. In Workbench runs only, the browser is started with a
  debugging port of its own per worker (a free port picked in the worker); `puppeteer-core` connects
  to it and finds the same tab as the Playwright page. Nothing changes for plain runs.
- The flow is told not to disturb the test: no throttling (`throttlingMethod: 'provided'`), no screen
  emulation, no storage reset.
- The audit follows the browser in focus when the block starts; switching browser inside the block is
  noted ("audit covers the Alice browser only").
- Spike before building: an override of Playwright's `launchOptions` per worker to add the port,
  `puppeteer-core` attaching to a Playwright-launched Chrome, and timespan overhead on the demo
  project. If attaching fails, the fallback is snapshot-only audits at block ends.

## 4. How the three fit together

- The audit toggle and the performance-trace recorder need the same Chrome tracing; audits win, the
  recorder pauses, and the diagnosis says so. Lighthouse's own trace for that stretch is linked from
  the diagnosis instead.
- Hooks can drive recordings (`mark diagnosis`) and audits (`audit snapshot`), but the toggle and the
  diagnosis level are their own settings, because they span a block rather than happening at a point.
- All three use the same Workbench-only rule and the same "quietly off, noted once" behaviour.

## 5. Build plan (when Dan says go)

1. **Phase 56: groundwork and hooks.** `runKind()`, the capability probe and `diag` rows; the `hooks`
   setting with merge by name, `$HOOK`, the built-in items, the settings panel section and badge.
   Tests in the consumer project: position flags, nested switch-off, a Workbench-only item skipped on
   a plain run with no error, no hook loops.
2. **Phase 57: recordings.** The recorders and levels, the failure folder, `diagnosis.md`
   sections, `diagnose --perf` with the trace engine, the Run view's Diagnosis tab. Measure the demo
   project's 186 tests at `off`, `light` and `full` (4 workers) and set the defaults from the numbers.
3. **Phase 58: audit toggle.** The spike, then timespans by block with pause and resume, the flow
   report, `$audit` on records, the block menu toggle; the old step, its grammar entry and its save
   refusal removed. Workbench e2e on Linux and Windows.
4. **Phase 59: the agents' guide, triage and services (section 8).** `playblocks init` (pointer in
   AGENTS.md and CLAUDE.md, MCP entry), the layered guide shipped in the package with its chapters,
   `triage`, `machine`, the standard health test and its starter command, `data/services.yaml` with
   `services.harvest`, and the dashboard's Services page with Rerun. A test fails when an op is missing
   from the guide.
5. Docs (AGENTS.md with the new principle, design.md, plan.md, README, CHANGELOG), HCR entries, full
   regression, CI.

## 6. Questions for Dan (answered: see section 7)

1. **Default for plain runs.** Recommendation: `diagnosis: auto` means off on plain runs (CI as
   today), light or full in the Workbench; projects can opt CI into light.
2. **Screen recording in light mode.** Recommendation: off; the after-interaction screenshots
   already show each step. Full mode records the last 20 seconds at 5 frames a second.
3. **The `screenshots` and `frozenPages` settings.** Recommendation: keep them as their own settings
   for now (they are on by default and well understood); hooks add extra moments on top. Folding them
   into default hooks can come later.
4. **"Workbench only" means any Workbench run, sandbox or not?** Recommendation: yes, any run the
   Workbench starts.
5. **Audit default snapshot at block end.** Recommendation: on, since a timespan alone gives no
   accessibility checks.
6. **`$audit` in conditions.** May a later step read `{{Checkout.$audit.performance}}`?
   Recommendation: readable for logs and the Run view, but a check on it would silently pass on plain
   runs, so the check step warns when it reads `$audit`.
7. **Failing a hook.** Recommendation: built-in items ignore their own failures; `run` items stop by
   default, like any step, and can be set to soft or ignore.

## 7. Decisions (Dan, voice, 2026-12-03 21:00 to 21:24)

1. **The failure recording is off by default everywhere**, in plain runs (CI) and in the Workbench.
   It is a special tool for rare, hard-to-reproduce failures; screenshots usually say enough. Reasons:
   it records the whole test just in case, so parallel runs pay for every test; on remote browsers
   (a Playwright grid or cloud service) the video frames travel over the network the whole time; and in
   the Workbench an agent can simply rerun a failed step. It can be switched on anywhere (project, test,
   block, step), CI included, since it works on plain Playwright. Parts that can't run (for example
   Chrome's trace on a remote browser) switch themselves off quietly. So `diagnosis` defaults to
   `off`, not `auto`; `light` and `full` stay as the two levels when it is switched on.
2. **Light mode skips the video** (moot by default, as it is off); full adds it.
3. **Screenshots after each interaction and frozen pages become hooks**, for one consistent system:
   two built-in hook items filled in by default (`afterPhrase: screenshot` on page interactions,
   `beforePhrase: freeze page` on element actions), switched off like any other hook. The `screenshots`
   and `frozenPages` settings go (nobody uses PlayBlocks yet, so no compatibility layer). In the
   Workbench's settings panel: a Before and an After section, each a list of rows such as
   "screenshot, on the last phrase".
4. **"Workbench only" means any run the Workbench starts, sandbox or not**; everything else is a
   plain run. The point is the boundary, not a preference (see the principle below).
5. **The audit toggle has a submenu**: performance, accessibility, best practices, SEO, and the
   snapshot at the block's end, all on by default and untickable. A block that switches the audit on is
   audited from its own start to its own end: its own steps and everything nested in it. Nested blocks
   inherit it; they do not start audits of their own unless they set `audit` themselves.
6. **Steps cannot read audit scores.** `$audit` is not a field of a step's record that a template can
   read. Scores go only to the run record, the Run view, the dashboard and agents. A saved script must
   never behave differently because the Workbench ran it.
7. **Hooks: failures follow what the item does, not where it came from.** Two separate questions
   describe every hook item, step and operation:
   - **Where it can run:** everywhere (plain Playwright) or Workbench only.
   - **Whether it affects the test:** passive (only watches, for later analysis: screenshots, frozen
     pages, recordings, audits) or active (part of the test: running a flow, a wait, a check).

   Examples: a screenshot is everywhere and passive; an audit is Workbench only and passive; running a
   flow is everywhere and active. **Anything Workbench only must be passive.** A passive item added by a
   hook never fails the test: its failure is noted in the record. An item written as a step on purpose
   (`log('Cart', { screenshot: true })`, `take a screenshot as "..."`) fails like any step, because
   someone asked for it. Active hook items fail like any step (with "if it fails" to soften them).
   Each item in the hook catalog and each operation carries both flags.

### New guiding principle for AGENTS.md (to add with the next update)

**The Workbench is a tool, never a requirement.** PlayBlocks' library (steps, data, sentences, the
runner's utilities) is part of ordinary Playwright tests, started by plain `npx playwright test`. The
Workbench is a separate application for building, debugging, investigating and working with AI
agents. Nothing saved in a script may need the Workbench to run. Anything only the Workbench can do
(audits, its diagnosis tools) is passive: in a saved script it is a harmless stub that does nothing on
a plain run and is noted once in the record. Every hook item, step and operation is flagged on two
separate axes: where it can run (everywhere or Workbench only) and whether it affects the test
(passive or active).

## 8. Turnkey instructions for consumer projects' agents, triage and services (agreed with Dan, 2026-12-03 21:58 to 22:14)

**Problem.** An agent in a consumer project starts slowly: it doesn't know what PlayBlocks is, which
tools exist, or when to use the Workbench, so the person has to tell it. Today `playblocks agents
guide --write` copies the whole guide into the project's AGENTS.md, where it goes stale when
PlayBlocks is upgraded.

**Pointer, not copy (agreed).** Node.js needs no pulling: the installed PlayBlocks sits in
`node_modules/playblocks`, so its guide always matches the installed version. The consumer's
AGENTS.md (and CLAUDE.md, which Claude Code reads) gets one short block between the existing markers:
"This project uses PlayBlocks. Before working on tests, read `node_modules/playblocks/AGENTS.md`
(or run `npx playblocks agents guide`)." The MCP tools already come from the installed version.
`npx playblocks init` writes that pointer and the MCP server entry (`.mcp.json`) in one go, so
setting up a project is one command.

**What the guide covers (Dan, 22:03): everything.** What PlayBlocks is and how to run it; every
tool and operation; every block and what it does; the Workbench's tools and its API; how to build a
test, with the blocks and as code; how to design tests that read well and stay easy to update; and
testing strategies. It is written in layers so an agent starts fast and still has all of it:

Loading only what is needed (Dan, 22:08) works like an index: the first page is the table of
contents, each chapter is a page the agent opens only when its task needs it, and the full list of
operations is looked up one at a time, as the MCP tools already are.

- **The first page** (about one screen, read every time): what PlayBlocks is, the Workbench boundary,
  and a task → first-tool table (write a test, run tests, a test failed, look at a page, work with
  the person, a slow page, a risky change, many failures at once). Each row names the chapter to read
  next.
- **Chapters**, read only when needed (`npx playblocks agents guide <chapter>`, or the files in
  `node_modules/playblocks/guide/`):
  1. Running tests: `test`, rows, Playwright projects, sandboxes, suites.
  2. Writing tests: the sentence language, flows, data, tables, settings, hooks.
  3. Test design: readable sentences, flows for reuse, data in files, named steps, one idea per test,
     clean starts (principle 15), when to use code instead of a sentence.
  4. Every block in the Workbench and what it writes.
  5. The Workbench's tools and API: sessions, chat, walkthroughs, picture mode, breakpoints, audits.
  6. Debugging a failure: the diagnosis, the watch stream, the failure recording, the Run view.
  7. Testing strategies and the dashboard (below).
  8. Every operation, generated from the registry, so it is never out of date.

**Testing strategies (Dan, 22:03 and 22:05).** Nothing here is automatic: the guide explains the
choices and the agent picks by what it is looking for. No default worker count changes.

- **Looking for a general problem or what failures have in common:** run wide and fast (many tests,
  as many workers as the machine can take, no extra recording), then go to the dashboard. It holds
  the history: whether a test failed before, failures that happened at the same moment with the same
  message (`overlap`), the error scopes (environmental: network, server, browser start; entity: one
  account or record; universal), everything that touched one element (`xref`), and filters by commit,
  tag and time. Many tests failing together usually means the environment, not the scripts.
- **Targeting one test:** run it alone, read its diagnosis, switch on the failure recording if the
  failure is hard to reproduce, try a fix in a sandbox, and in the Workbench use the audit toggle on
  the block when the question is speed or accessibility.
- **Triage of a reported or found failure (Dan, 22:08: "like plumbing: where is the leak, and
  did something change?").** A fixed routine, its own short chapter, reached from one line on the
  first page:
  1. Find the matching test or scenario.
  2. Read its history: when it first failed, every time or only sometimes.
  3. Check what changed around the first failure: the test, its data, the app (each run records its
     commit and uncommitted changes).
  4. Check whether other tests failed at the same moment with the same message (the environment).
  5. Rerun the last passing and first failing versions, then narrow down to the step.
  Proposed tool: `triage <test or message>` does steps 1 to 4 in one call and gives back a few lines
  (history, first failure and its commit, what changed, failures around it), so the agent does not
  page through the dashboard call after call.
  Agreed by Dan (22:10): the `triage` tool is part of the build.
- **Same name is not the same test (Dan, 22:10).** A test with the same title may have changed. Each
  run record keeps the spec as it ran and step ids (file, line, sentence hash), so `triage` compares
  the test then and now and says plainly "same test" or "changed since: these steps, this data", and
  treats history from before a change as history of a similar test, not the same one. The guide
  teaches the idea of difference first: what is the same, what changed, and what lies outside the
  script's control.
- **What the script controls versus what it can't (Dan, 22:10).** The guide separates causes inside
  the test (its steps, data, selectors) from causes outside it (a service outage, the network, the
  test machine, another team's deployment). The error scopes already mark environmental failures;
  `triage` says which side the evidence points to.
- **A service health test (Dan, 22:10).** An ordinary test, built like any other (blocks or code),
  that checks every service the other tests depend on: each service call in `calls/` and any vital
  page or account lookup, tagged `health`. It can run on its own, or first in the regression (an
  ordered suite with `stopAfter`), so a service outage shows up as one clear failure instead of a
  surprise across dozens of tests. `triage` reads its latest result first. The guide's strategy
  chapter explains how to set it up.
- **The health test is a standard part of PlayBlocks, and it feeds a Services page in the dashboard
  (Dan, 22:11).** Not something each project invents: one standard shape. Each check names its
  service (a service call from `calls/`, a vital page, an account lookup) and records a `service`
  entity with its status and time, so the dashboard can read it. A command writes a starting version
  from the project's service calls (it stays an ordinary test the person or agent edits in blocks).
  The dashboard's new **Services** page lists every service and REST call the project uses, which
  tests use each one, when each last passed and last failed, and its history; a **Rerun** button runs
  that service's check again. Rerunning works where the dashboard is live (served by the Workbench or
  the hub); a dashboard published as static pages shows the same page without the button.
- **The services list is a plain, editable file, harvested by agents (Dan, 22:13; confirmed 22:14).** The list behind
  the Services page lives in the project as a data file (`data/services.yaml`: each service's name,
  address, the service calls and checks that cover it, notes), so Git shows every change, as for all
  project data. People add or remove entries by hand, as text or as data blocks in the Workbench.
  Agents fill it: `services.harvest` reads the project's service calls and every server the tests
  talked to in their run records, and proposes entries; the agent or person keeps or drops them. Both
  dashboards (local, and the one published on GitHub Pages) read the same file; the published one is
  read-only, so edits happen in the project and appear after the next publish. A server seen in runs
  but not in the list shows in a small "seen, not listed" section, so nothing slips by unnoticed.
- **Sizing a wide run:** a new `machine` op reports CPU cores, free memory and load, and suggests a
  worker count (roughly cores minus one, capped by free memory at about 1 GB per Chrome worker;
  numbers to be measured). The agent decides whether to use it; `test --workers` stays as given.

The guide is updated in the same build as every new tool, and a test fails when an op exists that
the guide never mentions.

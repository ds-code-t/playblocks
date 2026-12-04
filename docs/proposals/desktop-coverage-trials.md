# Proposal: desktop steps everywhere, tests for everything, and agent field trials

Status: locked (Dan, voice, 2026-12-04 00:12 to 00:24; the decisions are section 7 and win over the
sections before them). Not built yet.

## 0. Why there is a gap at all

Desktop steps were designed in the reusable-steps proposal (section 4.6, "desktop actors": an
actor with `target: desktop` gets a desktop session, and `Ops clicks the "Approve" Button` runs on
it). The overnight build of 2026-12-02 built the sentences on desktop sessions for agents and the
Workbench (the `step` op, `runOnDriver`), but stopped short of saved Playwright tests: a desktop
actor fails there with a message pointing to `playblocks step --session`. It was listed as "not
built yet (open question 8)" in the plan and the review files, but never brought back to Dan as a
decision. The same happened to a handful of smaller items. Section 1 fixes the process, not just
these items.

## 1. Close every written-down gap (and stop new ones)

- A gap audit: every "not built", "pending", "later" and "still to do" in the plan, the design, the
  proposals and the review files, checked against the code, into one list
  (`docs/review/gaps.md`): built since, still missing, or never decided.
- Everything locked but missing is built in this plan. Anything never decided comes to Dan as a
  question, one at a time.
- From now on: a build may not leave a locked item unbuilt silently. If something can't be built in
  a phase, the build report says so in its first lines, with the reason, and asks Dan what to do.
  A unit test reads `docs/review/gaps.md` and fails when a locked item has no status.

## 2. Desktop steps inside Playwright tests (Windows first)

What a desktop test looks like (the same sentences, the context picks the driver):

```ts
test('approve an order in the desktop app', async ({ page, desktop }) => {
  await pb('navigate to the "Orders" Page, then click the "Submit" Button');
  await desktop.open('OrdersAdmin.exe');            // or desktop.attach('Orders Admin')
  await pb('Ops clicks the "Approve" Button');       // an actor with target: desktop
  await pb('in the "Orders Admin" Window, ensure the "Status" Text has text "Approved"');
});
```

- **One runner for sentences on any driver, in the Library.** Today the code that runs a sentence on
  a snapshot (`runOnDriver`) lives in the Workbench side (`agent`). It moves to the Library side, so a
  saved test and the Workbench run the very same code.
- **Ways in:** desktop actors (`actors.yaml`: `target: desktop`, `app` or `window`), a `desktop`
  fixture (`open`, `attach`, `close`), and a context phrase (`in the "Notepad" Window, ...`).
- **Everything the browser steps do, on the desktop where it makes sense:** checks, waits, saves,
  gets, ifs, repeats over elements, keys and the mouse, drag, tabs, dialogs, settings, hooks,
  screenshots, the failure recording (screen frames and the desktop snapshot), frozen desktop
  snapshots for picture mode, named step records, and the run record.
- **Composite snapshots** stay the one format: a desktop window reads like a web page (roles, names,
  states, boxes, visible and reachable levels), the same queries work on both, and a test can mix a
  browser page and a desktop window in one step list.
- **One screen, one mouse:** desktop actors in human mode take turns (the shared-control rule), and
  a desktop test runs in one worker at a time on a machine unless it says otherwise.
- **The Workbench** shows desktop steps as blocks, in picture mode (the window's snapshot) and in the
  Run view, exactly as browser steps.
- **Mac and Linux**: the driver interface is already shared. Each needs a backend: macOS through its
  accessibility API (a small helper, as PowerShell is for Windows), Linux through AT-SPI. Designed
  now; built after Windows is complete (question 2).

## 3. Every feature tested where it runs

- **A coverage map** (`docs/regression/coverage.md`, generated): every feature, with the tests that
  cover it in three places: as a plain Playwright test in the consumer project (everything a saved
  test can use), in the Workbench's end-to-end tests (everything the Workbench does, including the
  shared features driven from its GUI), and in the human collaboration regression (HCR: attended,
  with a person or an agent playing one).
- **Shared features are tested both ways**: once as a plain test in the consumer project, once from
  the Workbench.
- **Desktop**: the same consumer tests have desktop twins against a small Windows test app shipped
  with the repo (built from a WinForms or WPF sample, so CI's Windows machine runs them unattended),
  plus attended checks on Casita PC for what CI can't do (display scaling, elevated windows).
- A test fails when a feature in the map has no test where it runs.

## 4. Agent field trials (consumer projects)

AI agents in a consumer project test PlayBlocks the way its users will, and report back.

- **The trial kit** (`playblocks trial init` writes it into a consumer project): instructions for the
  agent, starting from nothing but the one-line pointer (to measure how well it gets oriented), and
  three trial scripts:
  1. **Human collaboration role-play**: the agent works with a person (or a second agent playing the
     person) through the Workbench: chat, questions, walkthroughs, pointing, shared control, in
     human mode.
  2. **Every tool**: the agent tries literally every operation over MCP and the CLI (the list comes
     from the registry), on the demo site and the desktop test app.
  3. **Real work**: write, run, break and fix tests; triage a planted failure; use the dashboard.
- **Metrics recorded automatically** (`playblocks trial start|stop`): every call's time, reply size,
  errors and retries; round trips on the two-way channels (chat, events, walkthroughs); time to the
  first useful action; the agent's own resource use where it can be seen.
- **The report** (a fixed JSON shape plus a readable page), answered by the agent: how hard it was to
  get oriented from the pointer; per tool: did it know about it, did it work, how fast, was the reply
  the right size and shape; the channels; the syntax and data structures; anything slow, sluggish or
  wasteful; what was missing or unclear in the instructions; what could be shorter; the tools or calls
  it wished existed, with the time each would have saved; an overall score.
- **Where reports go**: `trials/<date>-<agent>/` in the consumer project, and a Trials page in the
  dashboard comparing runs, so improvements show over time. Each trial's findings become items for
  Dan to review, one at a time.
- **Who runs them**: a Claude agent here (cloud, Linux, browser only) and Grok Bot on Casita PC
  (Windows, desktop included).

## 5. Order

1. Gap audit (section 1), built items closed.
2. Desktop steps in Playwright tests on Windows (section 2), with the desktop test app.
3. The coverage map and the missing tests (section 3).
4. The trial kit, metrics and reports (section 4); first trials run.
5. Mac and Linux backends (after Dan's go-ahead).

## 6. Questions for Dan (one at a time)

1. The gap audit's rule: locked items are built without asking; items never decided come to you one
   at a time. Right?
2. Mac and Linux: design now, build after Windows is complete?
3. The desktop test app for CI: a small WinForms app in the repo, built on CI's Windows machine?
4. How a test reaches the desktop (answered: apps are contexts, like browsers; decision 4).
5. Desktop steps take turns per machine (answered: decision 5).
6. The trial's entry point (answered: decision 6).
7. The report's shape (answered: decision 7).
8. Who plays the person (answered: decision 8).

## 7. Decisions (Dan, voice, 2026-12-04)

1. **Gaps and judgment calls (00:12):** locked items are built without asking. Anything undecided
   that comes up, in the gap audit or while building, small or big, is decided by Claude when it has
   a clear view of what it should be, built, and listed for Dan's review afterwards ("we can always
   undo it later"). Only something with no clear answer waits for Dan.
2. **Windows first, Mac and Linux designed (00:13):** Windows is implemented fully and tested to 100%,
   with all its regression. Mac and Linux are designed against the same driver interface; their
   backends are built only if time allows, and where a platform has no equivalent (Linux especially),
   that limitation is accepted and written down. Their regression is not duplicated now. Tech debt:
   Mac and Linux brought to 100% (backends, regression, CI), later.
3. **Test apps (00:15):** both. The built-in Windows apps (Notepad, Calculator and others) are
   tested as they are, and their differences between Windows versions are part of the test: the tests
   branch on the system's properties (`{{$SYSTEM.os.version}}`, or what the window itself shows, such
   as Notepad's tabs on Windows 11), the same way a consumer project would, in plain tests and in the
   Workbench. That also tests conditions on system properties. A small test app in the repo adds the
   control types the built-in apps lack (checkboxes, lists, trees, tables, dropdowns, dialogs) and
   behaves the same on every machine, so CI's Windows machine runs the full desktop regression
   unattended.
4. **Apps are contexts, like browsers (00:19):** a Windows app follows exactly the pattern of a
   browser. It is an entity: opened by a step (`open the "Calculator" App`, owned by the user in
   context, as a browser is), found when it is already open or opening (by title or name), switched
   to (`switch to the "Calculator" App`), closed, and used as the context of the steps that follow
   (`in the "Calculator" App, click the "7" Button`), the same as `in the "Orders" Table` or a
   browser named by its title. `{{$APPS}}` and `{{$APP}}` mirror `{{$BROWSERS}}` and `{{$BROWSER}}`.
   No separate desktop actors and no desktop-only code object: the same sentences, blocks and
   reasoning as the browser, with only the driver underneath different. Things outside any app
   (the taskbar, the Start menu, a notification) have a context of their own: `on the desktop, ...`.
5. **Desktop steps take turns (00:20):** desktop steps use the machine's real mouse and keyboard, so
   they run one at a time per machine (a lock shared by every worker, held for a desktop step and
   released after it), and also wait while the person is using the machine through shared control.
   Browser steps are unaffected (Playwright sends their input straight into the browser) and keep
   running in parallel alongside.
6. **The trial's entry point is the pointer (00:21):** a trial starts a fresh agent session whose only
   lead is the one-line pointer in the project's AGENTS.md and CLAUDE.md (nothing is copied into a
   project any more; the guide is always read from the installed package). An agent that remembers
   earlier sessions says so in its report, so a trial with prior knowledge is told apart from a cold
   start.
7. **The report (00:23):** a fixed JSON shape that compares across runs, plus a readable page, both
   collected on a Trials page in the dashboard. What it holds, measured where possible rather than
   asked:
   - **Time to the first useful action**: how many calls and how much reading (characters of guide
     and replies) before the agent first did something that counted (measured).
   - **Every dead end**: a wrong tool tried, an unclear error, a retry, a reply it had to page through,
     each with the exact call and reply (measured).
   - **Per tool**: calls, time, reply size, errors; slow or wordy ones flagged against budgets
     (measured).
   - **In the agent's own words**: what was missing or unclear in the guide, what could be shorter,
     which tools or calls it wished existed and the time each would have saved, anything that felt
     sluggish, and whether it started cold (decision 6).
8. **One agent plays both sides (00:24):** in the collaboration role-play, the same agent plays the
   person and the agent. As the person it uses only the human-mode tools: the human view (what a
   person could see) and real mouse and keyboard input, which the Workbench must treat as the
   person's own (not marked as agent input). As the agent it uses its usual tools, so one trial checks
   both sides: what each sees, the two-way channels and how responsive they are. Two agents (one per
   side) are supported when a setup allows it, but are not the default. No human plays the person.

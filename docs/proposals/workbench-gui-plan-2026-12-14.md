# Workbench GUI reorganization: plan

Status: proposal for Dan, written 2026-12-14 (MST) by the PlayBlocks bot from the brainstorm with Dan (his messages t207u to t214u, and his direction t219u of 2:53 PM MST and t220u of 2:57 PM MST from his live tour of the new GUI, and his decisions and notes from the agent-driven tour, about 3:10 to 3:20 PM MST (m30, m35), and his direction on the pill editor as a magnifier (voice, about 3:40 PM MST), and his direction on a composite snapshot for every PlayBlocks surface, block info, queries and query parts (voice, about 3:48 PM MST); running notes in `review/gui-plan-notes.md` outside the repo). Part of it is built: `docs/review/grok-gui-test-2026-12-14.md` lists what is built (W0 to W4, W5 slim, W6, W7 element types, part of W9) and what is not. Nothing here is locked by this document. Where Dan decided something it says so and cites his message; where the plan fills a gap with general guidance or a recommendation it says "proposal". Where a point would touch a lock or a guiding principle it is flagged in section 11 and asked in section 12, never settled here.

**Next step (Dan's intent, voice, about 3:48 PM MST).** After this plan update, Claude implements it; next session the PlayBlocks bot controls the Workbench directly and efficiently through the composite snapshot (standing rule D, section 8.9).

Read with: `docs/review/grok-gui-test-2026-12-14.md` (what is built), `docs/regression/hcr.md` (the Human Collaboration Regression), `AGENTS.md` (principles 3, 9, 10, 13, 14, 17, 18, 20, 22 to 24; "Operation tagging"), `docs/design.md` ("Workbench"; batches 10, 11, 15, 32 and 33), `docs/plan.md` (lines 708 to 714: the master block, locked), `src/workbench/README.md`, `guide/workbench.md`, `docs/review/word-inventory.md` (every word category), `src/steps/profiles.ts` and `src/describe/categories.ts` (what a profile holds today).

## 1. Goal and principles

**Goal.** One calm, learnable Workbench in which a person or an agent can see and change every aspect of PlayBlocks: tests, flows, data, and every definition in every profile (all word kinds and their variants), with nothing hidden in a floating dialog and nothing editable only through files.

**Dan's rules for this redesign** (decision log, section 13):

1. **Blockly for every low-level configuration, setting and definition** (t213u): profile entities, element types, value types, verbs, variants, settings, categories and the rest. **The only non-Blockly editor is the tree-view editor for data files.** The Explorer and the tree views only navigate; clicking a leaf opens it as Blockly (or, for a data file, as the data tree editor).
2. **The master block frames the editor** (t213u; locked in `docs/plan.md` 708 to 714 and `docs/design.md` 418): the outermost Blockly block, with the launch block, test, flow, block and step levels nested inside it so the cascade looks the same at every level.
3. **No floating sections of blocks for definitions** (t212u): definitions live in a collapsible tree of profiles and their inheritance; the editor opens only for the one definition clicked.
4. Built-ins are locked and styled so; an edit offers a copy to the profile being edited, or the original behind a firm warning (t210u, t211u).
5. Every panel resizable, collapsible and remembered (t207u).

**Dan's direction from his live tour of the new GUI (t219u, 2:53 PM MST), all marked "Dan's direction (t219u)":**

6. **Block selection persists** when focus moves to another panel or out of the app (4.5.1).
7. **Multi-select:** click selects; Shift+click selects a range; Ctrl+click toggles individual blocks (4.5.1).
8. **Selection is shared and visible** to people and AI agents, so it can point at the blocks being talked about; agents can read and set or highlight the selection directly (4.5.1, 9.2).
9. **Clear run controls:** a highlighted or selected block shows play, pause and stop buttons on mouse hover, for running from that block or running the selection, and for pausing and stopping the run (4.5.2).
10. **The overlay and HTML-injected component tools** used for collaborating on regular DOM pages (`overlay.ts` and friends) are available inside the Workbench GUI itself (9.5).
11. **The chat panel** can be resized, moved anywhere in the Workbench, and can appear or anchor near the control or component it refers to (4.7).

**Dan's direction on learning the blocks (t220u, 2:57 PM MST).** Dan finds many blocks confusing in general: it isn't clear how to build even a simple click step sentence, and the grey file-header block (the folded import lines) isn't self-explanatory. All marked "Dan's direction (t220u)":

12. **A built-in Workbench tutorial** walks a person through the Workbench and building simple tests, starting with a single click step (4.8).
13. **Every block has its own mini tutorial** that walks the person through it (4.8).
14. **Tutorials are predefined and run without an AI agent driving them.** AI agents can trigger a predefined tutorial, but don't author it live (4.8, 8.2).
15. **A scratch work area** for trying out and learning blocks, separate from project tests and not saved into the project (4.8).
16. **The file-header block needs a clear label or explanation** (P13 in 2.1). *Superseded by Dan's decision m30 (item 18): the file header is not on the canvas at all.*

**Dan's decision on the master block (t223u, 3:03 PM MST):**

17. **The master block must not open as a popup or dialog**, because that breaks consistent Blockly use. It is a block, so it must be accessible and editable in the main Blockly editor like any other block: in the main canvas workspace, not a modal and not a separate mini-editor (section 6).

**GUI principle from Dan (t224u, 3:07 PM MST).** Popups or dialogs as special-case exceptions to the Blockly or editor model go against the project's whole guiding philosophy. Everything must be streamlined: **one consistent editing model, no one-off popups.** **Every change cleans up what it replaces:** old paths and dialogs are retired in the same phase as their replacement, and their tests are updated together with the feature, never weakened ("We always want to clean up after changes"). Section 5.1 applies this to every dialog and popup the plan keeps.

**Dan's decision on the canvas content (m30, agent-driven tour, about 3:10 to 3:20 PM MST).** Dan: "Only Playwright Test steps need to be represented in blockly. Not code like imports or any other boiler plate and file headers."

18. **The canvas shows only test steps.** Imports, other boilerplate and file headers are not blocks on the canvas; they are handled invisibly and saved back unchanged. The code stays reachable through the Code view or Files. This supersedes the folded file-header row (W0, 4.5 "Hidden plumbing") and the file-header label item (16 above, P13, and W14 part (e)); the header row is retired in W2, the canvas phase, per the cleanup rule (4.5).

**Notes from Dan's agent-driven tour (about 3:10 to 3:20 PM MST).**

19. **Three distinct highlight kinds** (m35): (a) selected blocks (P15); (b) the existing agent-cue blink, which works as it should; (c) new, an **execution trail**: the currently executing block is highlighted, the previous block a little dimmer, and the one before that dimmer still. All three must be visually distinct from each other (4.5.3).
20. **Names and labels are self-explanatory**: Dan did not know what the canvas tab names and Explorer mode names refer to (P17, 4.8).
21. **Pace of agent-driven tours and tutorials:** one step at a time, and wait for the person after each (4.8, 9.3).

**Dan's direction on the pill editor (voice, about 3:40 PM MST).** Today, clicking any value pill on the canvas, such as "people" in the step `save "{{users}}" as "people"` in `examples/consumer/tests/9-tables-and-rows.spec.ts`, opens the generic pill editor popup (`#pill-dialog`; built in `src/workbench/site/app.js` around lines 230 to 300: a `#pill-kind` select with 12 kinds, then a value field).

22. **Remove the redundant labels:** no "Kind" label on the Kind dropdown and no "Value" label on the input; the dropdown and the field stand alone, with no titles. This still applies inside the magnifier.
23. **Remove the duplicated "value":** the editor shows "Value" as a bold header (`<h3>Value</h3>`) and again as a label over the entry field. Keep one or neither. Inside the magnifier, neither is needed.
24. **Compact by default, larger on request:** the pill shows its compact text, such as "people", until it is clicked; clicking enlarges it in place (item 25).
25. **The pill editor is a magnifier, not a popup and not a separate mini workspace.** Clicking a value pill enlarges the pill itself, in place on the canvas, until it shows its full contents (the kind dropdown and the value field) inside the enlarged pill, instead of only the compact text. There are no OK or Cancel buttons. Editing happens in place like other block edits, and Ctrl+Z undoes it. The magnifier is a styling and UX concept: it enlarges the block's own space to show detail, and it doesn't open a dialog or ask you to commit anything. Simple values may thicken the step in place; complex values (expressions, queries) get the enlarged pill view. Dan's distinction test: "a dialog demands a commit action; a magnifier just shows more." Where the line between simple and complex values falls is still open (Q31, 5.2).

**Dan's direction (voice, about 3:48 PM MST), adding to all prior agreed items:**

26. **New standing rule: a composite snapshot for every PlayBlocks surface.** Every PlayBlocks surface (the Workbench GUI, the dashboard, the ledger and any other workspace control) must expose a composite snapshot, the same mechanism used for the browser target, with unique data attributes or IDs on every element. The snapshot shows nesting, types, values, selection state, cursor position and focus. The goal: the controlling agent (Grok, Claude or Codex) reads the workspace logically by querying the snapshot instead of taking expensive screenshots through Grok Bot tools. No new query tools: the existing composite snapshot tooling is reused. The snapshot must be compact: only the tagged structure and values, no visual rendering, so it doesn't drain context or tokens. Cursor position and the focused element must be in it if they aren't already (standing rule D below, 8.9).
27. **Replace the eye/info icon on blocks, which doesn't work:** hover shows a short name and type tooltip; a click shows detailed info in a side panel (the Inspector). The icon is retired under the cleanup rule (4.5.4).
28. **Blocks and phrases/components inside a query can be selected one at a time but can't be dragged away from their parent query** (4.5.4).
29. **Explore removing parts of long queries in place**, tied to the existing hold "+ adds, × takes away" (`docs/design.md` line 872, Dan, voice, 2026-12-11 01:54: a × on hover takes off a part) (4.5.4).


**Core requirements added by Dan (t214u), binding on everything below:**

A. **No conflict with the guiding principles.** Every proposal was checked against AGENTS.md principles 1 to 24 and the locks it touches (section 11); each tension is flagged there and asked in section 12, never settled by the plan.
B. **The GUI is a thin overlay.** Everything the Workbench can do must also be doable through CLI and MCP calls (principle 9). Every new GUI capability names the op that backs it, or is marked as a gap that needs a new op first; there is no GUI-only logic (section 8.2).
C. **The agent keeps direct control of the Workbench GUI**: it can drive it, chat in it, lock the person out (shared control) and collaborate with them. Every capability of the Human Collaboration Regression (HCR) is kept and mapped to the new layout, and the HCR and e2e tests are never weakened (section 9).
D. **Standing rule (Dan, voice, about 3:48 PM MST): every PlayBlocks surface exposes a composite snapshot** of the same kind as the browser target's, compact and queryable with the existing snapshot tooling, so the controlling agent reads the workspace instead of taking screenshots (8.9).

**Repo principles this plan leans on.** 9 (CLI first: every new view has an operation), 10 (agent efficiency: small replies, lazy trees), 13 and 14 (plain files are the truth; blocks are a view that writes the same text), 17 (the Workbench is never required: nothing the GUI keeps may be needed to run a test; layout and preferences stay in the browser, never in the project), 18 (one block all the way down, one inheritance), 20 (built-ins are references; editing makes a copy), 22 (everything is definable, a default is only a default), 23 (nothing resolves until needed: trees load lazily and previews parse without resolving) and 24 (the grammar is the logic: menus read the one grammar model).

**GUI design rules (proposal).** One pattern per job (a tree to navigate, a canvas to edit, an inspector to inspect); progressive disclosure (a closed fold costs one line); every colour also has a shape or word (never colour alone); every command has a name, a menu place, a shortcut where it earns one, and an operation an agent can call.

## 2. Current state and problems

What exists today (read from the repo on 2026-12-14, `main` at `dcbcb46d`):

- `src/workbench/site/index.html` has a top bar of about 16 flat controls (Steps/Picture, Save, Code, Query, New step…, Project, Map, Master block, Profiles, Machines, Settings, Log: off with two run selectors, Runs, Split…, a rows box, Run test, Dashboard), a left list headed "Specs" with Suites, Data and Categories stacked below it, the Blockly canvas, and a right panel that stacks the page tools, Control, Record, Palette, References and Chat in one scroll. `#layout` is a fixed three-column grid (`14rem 1fr 22rem`); only the chat panel is draggable or resizable.
- The block menu is `TOOLBOX` in `src/workbench/site/blocks.js`: one flat flyout of 19 block types (`pb_phrase, pb_pill, pb_pos, pb_reach, pb_step, pb_group, pb_test, pb_describe, pb_flow, pb_call, pb_run, pb_repeat, pb_screen, pb_loop, pb_if, pb_log, pb_table, pb_data, pb_code`) with no headings or search. The cryptic ones are `pb_pill` (an empty quote), `pb_pos` (`#1`) and `pb_reach` (`( ).name`).
- A spec opens with its import lines as red code blocks (`spec.ts` labels them "imports"), although the editor already adds missing package imports itself when it saves (`spec.ts` around line 1471).
- Definitions are edited in many separate HTML dialogs and panels: the settings dialog (`#settings-dialog`, rows built by `rowsOf` in `app.js`), the master dialog (`#master-dialog`), Profiles (`#profiles-dialog`: the config's Playwright projects and the launch block), the profile effective view (`#profile-view-dialog`), the type dialog (`#type-dialog`), the query dialog, the Categories list, the Data dialog, and the Project view (`projectview.js`, held by Dan on 2026-12-12 03:24 as "an editor for everything, first version"; four lanes on a zoomable map with a side panel for value types).
- Accessibility and layout: `index.html` has a few `aria-label`s; `app.js` sets no ARIA roles. There is a dark Blockly theme (`window.pbTheme`) and no light theme, no `prefers-color-scheme` rule, no width media query (only two `prefers-reduced-motion` rules). Only the hint switches use `localStorage`.

### 2.1 Problems found (from Dan's screenshots and the code)

| # | Problem | Evidence |
| --- | --- | --- |
| P1 | The top bar is a flat mix of unrelated things (file actions, views, run controls, settings, links). | about 16 controls in `index.html` lines 17 to 37 |
| P2 | The right panel mixes page tools, control, record, palette, references and chat in one long scroll. | `#side` |
| P3 | The block menu is an uncategorized strip with cryptic blocks. | `TOOLBOX` above |
| P4 | The spec list shows full paths that wrap mid-word. | `#file-list` shows `examples/consumer/tests/1-references.spec.ts` |
| P5 | Import lines show as blocks on the canvas. | `spec.ts` "imports" |
| P6 | "Specs" mixes tests, flows, suites, data and categories under one noun; tests and flows are not told apart. | `#files` |
| P7 | **Bug.** References lists the same entry several times with growing backslash escaping (`{{page: elements[role=\"checkbox\"]…}}`, then `\\\"`, then `\\\\\\\"`). Cause (read from the code): `pills(model)` in `app.js` (line 4478) runs a regex over `JSON.stringify(model)`, so every quote inside a string that is itself serialized JSON gets one more level of escaping, and each level is a new "name". Fix: walk the model's strings and data names (no stringify) and de-duplicate on the unescaped text. Not fixed here (no code is changed by this plan). |
| P8 | No panel except chat can be resized or collapsed. | `#layout` |
| P9 | Definitions are scattered over seven dialogs and a map; the inheritance is only visible in one modal. | section 2 list |
| P10 | Settings and the master block are HTML forms and a modal, not the framing block the locked design asks for (see 2.2). | `app.js` 3690 to 3740 |
| P11 | No search across tests, flows, data, definitions and steps. | none exists; `search.*` ops search snapshots and logs only |
| P12 | No light theme, no small-width behaviour, almost no ARIA, no command palette, no layout memory. | section 2 |
| P13 | **Usability finding (Dan's direction, t220u).** The grey file-header block that folds the import lines is not self-explanatory: its label ("▸ file header (2 imports, hidden)") and tooltip do not say what it is for or that the editor owns those lines, so a person new to the Workbench cannot tell whether it matters. It needs a clear label or explanation (4.5, "Hidden plumbing"). **Superseded by Dan's decision m30:** the file header is not shown on the canvas, so no label is needed; the row is retired in W2. | `blocks.js` lines 2332 to 2339; Dan's tour |
| P14 | **Usability finding (Dan's direction, t220u).** Many blocks are confusing in general; it is not clear how to build even a simple click step sentence. Addressed by the tutorials and the scratch area (4.8). | Dan's tour |
| P15 | **Usability finding (Dan, live tour, t222u).** The selection highlight is too vague: only the last-selected block is clearly highlighted, and the other blocks in the selection are too subtle. Every selected block needs a clearly visible, equal-strength highlight, with the most recent block or anchor distinguishable but not the only obvious one, and a distinct style for agent-set highlights versus the person's selection (4.5.1, item 6). | Dan's tour |
| P16 | **Gap against Dan's decision (t223u, 3:03 PM MST): the master block is not in the main Blockly workspace.** Today it is drawn in its own small Blockly workspace above the canvas (`frame.js`, `#frame-ws`, injected separately, A57), and it can still be opened in the master dialog (`#master-dialog`, `openMaster` in `app.js`; the Settings ▸ Master block command clicks `#master`), which A52 kept until parity. Neither is the main canvas workspace, so both are gaps against the decision: the master block must be accessible and editable in the main Blockly editor like any other block. | `frame.js`; `index.html` `#master-dialog`; A52, A57 |
| P17 | **Usability finding (Dan, agent-driven tour, about 3:10 to 3:20 PM MST).** Dan does not know what the canvas tab names and the Explorer mode names refer to. Names and labels of tabs, modes and other parts of the Workbench need to be self-explanatory: a plain-language name, and a tooltip or short explanation where the name alone is not enough. The built-in tutorial walks through them (4.8, W14). | Dan's tour |

### 2.2 Gaps from locked design, recorded for Dan's t213u

These are not new ideas; they are locked items that the current Workbench does not yet do. A build adds each as a row in `docs/review/gaps.md` (AGENTS.md: "No locked item is left unbuilt silently"; `src/cli/gaps.test.ts` checks every row has a status).

| Gap | Locked source | Today |
| --- | --- | --- |
| **The master block frames the editor.** "The outermost block, framing the whole editor, with every test nested inside it, so the cascade looks the same at every level. Normally a slim frame round the editor; opening the global settings opens it into a full block header." | `docs/plan.md` 714 (Dan, voice, 14:39, "for the Workbench design pass"; the master block itself is locked at 708 to 709); `docs/design.md` 417 to 418 | `pb_master` exists (`blocks.js` 1906: Playwright config in a fixed top slot, settings in the header, a body slot "every test and flow") but is shown only in a modal dialog with its own empty workspace (`openMaster`, `app.js` 3693). A spec opens on a plain workspace with no frame. |
| **The launch block sits between the master block and every test**, never saved to a file; the Workbench edits the person's choices in it directly. | `docs/plan.md` 709 (locked, 16:23 to 16:33) | A form inside the Profiles dialog (`launch.show`, `launch.set`). |
| **Settings are blocks, with named groups**, inherited values faint with their source, a marker on a group changed on that block, the same groups on every block "out of sight until its settings panel is opened". | `design.md` 418 ("Settings are grouped"); principles 14 and 18; `plan.md` 710 ("No exceptions") | Rows of HTML fields in a dialog (`rowsOf`, `showSettings_` only for the master header). |
| **A profile's effective view is shown as its actual blocks**, inherited ones greyed with their source, copy / delete / conditional / re-point per entry. | `design.md` batch 11 (locked, 2026-12-07) | A modal (`openProfileView`) with a list and buttons. |

## 3. Target layout

Four main panels plus the top bar and a status line. **Explorer** (left), **Canvas** (centre), **Inspector** (right), **Chat** (its own panel, docked bottom-right by default). Every panel has a drag handle, collapses to a 36 px icon rail, restores by click or shortcut, and remembers its size and state (section 8.8).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ◧ PlayBlocks  [File ▾][View ▾][Run ▾][Settings ▾]  🔍 Search…  ● Agent drives  [ ▶ Run ] ◨ │ top bar
├──┬─────────────────────┬───────────────────────────────────────────────┬───────────────┤
│▤ │ EXPLORER            │ Tabs: 7-page-as-data ● │ Pega/Claims defs │ + │ INSPECTOR     │
│▦ │ [Tests][Data][Files]│ ┌ MASTER BLOCK  (slim frame)  ⚙ headline ▾ ──┐│ [Page][Control│
│▥ │ [Definitions]       │ │ ┌ launch  (this run)                       ││  & Record]    │
│◈ │ 🔍 filter…          │ │ │ ┌ test  read values off the page         ││ [Palette &    │
│  │ ▾ Tests             │ │ │ │ step  open the page                          ││  References]  │
│  │   ▾ 7-page-as-data  │ │ │ │ step  click the "Save" Button          ││               │
│  │      read values…   │ │ │ │ step  ensure …                         ││ Snapshot      │
│  │ ▾ Flows             │ │ │ └─────────────────────────────────────────┘│ Audit         │
│  │   Checkout          │ │ └───────────────────────────────────────────┘│ Editor on page│
│  │     used by 3 tests │ └─────────────────────────────────────────────┘ ├───────────────┤
│  │ ▸ Suites            │ [Steps|Picture|Code|Log: off ▾]   [block menu ▤] │ CHAT          │
├──┴─────────────────────┴───────────────────────────────────────────────┴───────────────┤
│ status line: last action · dirty files (1) · session · theme                             │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

The slim vertical rail at the far left holds the four Explorer modes as icons (Tests and flows, Data, Files, Definitions); the mode names also show as tabs above the tree when the Explorer is wide. The block menu opens from a button on the canvas's own toolbar and as a docked flyout (section 4.5). Wireframe symbols are illustrative only.

## 4. Areas in detail

### 4.1 Top bar

Dan accepted the grouping into four menus plus a standalone Run button (t207u, proposal). Each menu item is a **command** with an id (section 8.2); the menus, the command palette and `wb.command` all list the same registry.

| Menu | Items (proposal) |
| --- | --- |
| **File** | Save, Save all; New ▸ Test, Flow, Step or function (today's "New step…", `blocks.write`), Profile, Element type, Value type, Verb, Word… (the same "New" entries as the Definitions tree's "+"); Split… (`#split-dialog`); Open project folder (see Q10); Close tab |
| **View** | Steps, Picture, Code, Log (`Log: off` and its two run selectors move into the canvas toolbar, shown only when a test is open), Map (`flows.map`), Query builder (`#query-dialog`), Runs, Dashboard, Project map (the old zoomable map; see Q5), panels (Explorer, Inspector, Chat), Theme ▸ Light, Dark, System, Reset layout |
| **Run** | Run test, Run all in suite, Rows to run… (replaces the loose rows box), Runs, **Run configurations** (today's "Profiles" button: the config's Playwright projects; renamed because "profile" now means a PlayBlocks profile, see 4.4), Launch settings (the launch block, section 6), Machines |
| **Settings** | Settings (opens the master block's headline settings in the frame), Master block (focuses the frame), Definitions… (focuses the Definitions tree), Keyboard shortcuts, Preferences (theme, density, motion) |

Standalone: the global search box (centre, 4.2), **▶ Run test** (a split button; its arrow opens "Rows to run…", "Run with…" and the run target picker `#run-target`), panel toggles at the right edge, and a **control chip** ("Agent drives", "You drive", "Nobody") with Take and Release, always visible so the lock state never hides with a collapsed panel (section 9.2), next to a **question chip** that shows when the agent is waiting for an answer and Chat is collapsed.

**What the Definitions tree makes redundant (stated as asked):** the **Project** button (its profile and value-type lanes become the Definitions tree; its files lane becomes Explorer Files mode), the **Master block** and **Settings** dialogs as separate modals (the master frame of section 6 replaces them), the **Categories** list (it is Definitions ▸ Element types), the old profile effective-view dialog, and the Value types side panel. **Not redundant:** `Profiles` in the Run menu (Playwright projects and the launch block are run choices, not definitions), Machines, Map, Dashboard.

### 4.2 Search (the overhead box)

A single box in the top bar (shortcut `Ctrl+K`; `/` keeps opening the add-step picker inside a selected step). Dan's requirements (t209u, t210u): search anything, by name, substring, key and tag; toggles that always show which content the search covers; filter by key, name or tag of flows and data files.

- **Scope checkboxes, always visible under the box:** Tests, Flows, Data, Definitions, Files, Steps. Each is a toggle button with a text label and a count of hits, so state never depends on colour. `All` and `None` shortcuts. The set is remembered. (Proposal: Definitions covers names and keys of profiles, element types, value types, verbs, words and variants; Steps covers the sentences inside tests and flows, so "every test that clicks Save" works.)
- **Matching:** the same quoting rules as the repo's search core (`src/search-core/README.md`): plain words match as a folded substring (case and accents ignored), "double quotes" keep case, 'single quotes' ignore it, `/regex/` runs on the raw text. Syntax filters: `tag:smoke`, `key:users.alice`, `name:Save`, `kind:flow`, `in:Definitions` (proposal), combinable; the checkboxes and the syntax stay in step (typing `kind:flow` ticks only Flows).
- **Results:** a grouped list (kind icon + word, name, short path, matched snippet), keyboard first (↑ ↓, Enter opens, Ctrl+Enter opens in a new tab, Esc closes), at most 200 shown with the real count, streamed as they arrive. Opening a result sets the Explorer to the right mode and expands to the item.
- **Tags:** use only the tags the project already has (test tags from Playwright's `tag` option or `@tag` titles, suite selection by tag in `data/suites/` via `suite.list`, and the tags on definitions from batch 32). Phase W3 starts by reading `spec.ts` and `suite.*` to list exactly which exist; it adds no new tag syntax.
- **Built as a thin adapter (principle 21).** One new read op, `project.search` (proposed name; check `ops` first), maps each scope to the generic search-core inputs: text lines for steps and files, a tree for data and definitions. Files are scanned on demand with an in-memory cache keyed by modification time; there is no index file (matching `src/search`'s "no full-text index").

### 4.3 Explorer (one panel, four modes)

Dan: tests are the root items, separate from flows (t209u); the data tree matters most and is a separate mode from the project tree (t210u); one panel with modes (t210u). Dan named three modes; the **fourth, Definitions**, is a proposal (see Q4) that holds the profile inheritance tree of 4.4. Each mode keeps its own expansion, scroll and filter. Every tree is a virtualized tree (section 8.7) with roving focus (`role="tree"`, ← → expand and collapse, Home and End, type-ahead).

**Mode 1, Tests and flows** (default)

- **Tests** is the top section and the root of work: a tree of folder › file › test (a spec file holds one or more tests). Names are short: the file name without `.spec.ts` (and its numeric prefix kept as the sort key), the folder path as a breadcrumb or tooltip, never a wrapped full path. Fixes P4 and renames "Specs" to Tests (proposal accepted by Dan's t207u question; "specs" is Playwright's word for the files).
- **Flows** is a separate section, reusable parts only. Each flow row has a "used by N" badge; expanding it lists the tests and flows that run it (derived from `flows.map`'s graph; a new small op or an option on it, see 8.2). Flows that tests run as top-level tests (`flows.tests` marks) show a Test badge.
- **Suites** (`suite.list`, `suite.run`; today under "Specs") sit under Tests as collections picked by name, tag or folder, each with a Run button. Calls (`calls/`) show under Flows with a Call badge.
- Row actions on hover and in the context menu: Open, Open beside (Split), Run, Rename, Duplicate, Reveal in Files, Copy key. "Categories" leaves this panel (it is Definitions ▸ Element types).

**Mode 2, Data** (Dan's priority; the one non-Blockly editor, t213u)

- A single nested tree of everything under the data root (`data.files`, `data.tree`, `keys.*`). **Folders and files show without suffixes, exactly as the key path reads** (`data/users/admin.yaml` appears as `users › admin › name…` and is referenced `{{users.admin.name}}`); a file that declares `$key` shows under that key. The file name is just another property name in the path (principle 13: what an entry means comes from the step that uses it, so no "user" or "destination" labels are invented).
- **Colour coding with a second cue:** folders (amber, folder icon), files (blue, file icon), properties inside files (neutral, a small type glyph: text, number, true/false, null, map, list). The legend sits in the panel menu. Hover shows the real file path (a display detail only; references stay by key).
- **Editing happens here, in place, as a tree editor** (this is the exception to "Blockly for everything"): click a value to edit; add, remove, rename and reorder keys; a list of records with simple fields as a table; irregular or deep data as its JSON in a small editor; "Show as text" as today. Keep the existing safeguards: opens locked, unlocking warns first, a copy cannot keep a `$key`, "Rename everywhere…" lists every place first (`keys.rename`), saving patches only what was edited (`src/data/patchtext.ts`) so comments and layout stay byte for byte, secrets stay masked. This is today's Data dialog (Phase 48) moved into the panel and the Canvas.
- Context menu: Copy reference (`{{users.admin.name}}`), Used by (`keys.where`), Rename everywhere, Drag onto the canvas to make a reference pill.
- Applying Dan's rule narrowly: the tree edits data **files** only. Everything about how data is read or referenced (key rules, the pill editor, data patterns) stays in Blockly or in the pill's own field editor (Q9).

**Mode 3, Files**

The whole project directory (`project.files`: folders first, then files by name; the existing skip list for `node_modules`, `.git`, `dist` and so on). Each file has a kind icon (test, flow, call, data, types, profile, code, other). Opening a test or flow goes to the Canvas as Blockly; a data file goes to the data tree editor; a project's own `blocks/` code opens through `code.definition` read-only unless the existing code editor applies; anything else opens read-only as text. This replaces the Project view's files lane.

**Mode 4, Definitions** is the inheritance tree of 4.4.

### 4.4 Definitions: the profile inheritance tree

This is Dan's newest requirement (t212u, refined by t213u). The tree **navigates**; every node it opens is **Blockly** nested in the master frame (section 6). There are no floating blocks: the Canvas holds one nested structure, and the tree decides which part of it is open.

#### What the repo's profiles and lexicon are (the structure the tree must show)

- A **profile** is a folder `profiles/<Name>/` that holds anything looked up by name (`design.md` batch 11, `src/steps/profiles.ts`). Its **settings block** is an ordinary block, `profiles/<Name>/profile.ts` (principle 18): `includes` (by reference: a project folder, `builtin:pega`, a pinned built-in version), `ordered`, `winners`, plus any inherited setting (for example `attributes: { trust, distrust }` and `learned` evidence from `profile.learn`). Profiles **nest** (`Pega/Claims`), each narrowing the one above.
- **Built-in profiles** ship with PlayBlocks (the word is "built-in profiles", not "packs", G146): the tree `profile.tree` shows: global, then browser (a profile per browser, the platform profiles such as Pega or Salesforce under it) and desktop (Windows, Mac, Linux).
- **Order of precedence** (batch 10, G156): how specific first (variant over type over the default element), then source: PlayBlocks' default profile, the project's default profile (`profiles/default/`), a loaded profile (built-in ones too), nested profiles, the project's edits. The profile in force is the inherited setting `profile`.
- **What a profile holds today** (`ProfileSections` and `EffectiveEntry` in `profiles.ts`; `profile.effective` returns every entry with `section`, `key`, `value`, `from`, `own`, the profile's own `entry` (deleted, re-pointed, conditional), and every layer that defines it): **types** (element types, from the `*.selectors.yaml` files in the folder: roles, css, `query`, `unrestricted`, `variants`, `where`, `aliases`, `plural`, `states`, `waitFor`, `hiddenNames` and more, `src/describe/categories.ts`), **verbs**, **shortcuts**, **programs**, **icons**, **services**, **causes** (possible causes) and **secretFields**. Per-entry changes go through `profile.entry` (`copy`, `delete`, `conditional`, `repoint`, `reset`).
- **The lexicon** (`docs/review/word-inventory.md`, generated from `src/inventory/words.ts`: 23 categories, 187 words): *vocabulary* (element-type, value-type, state, action-verb, outcome-verb, data-verb, flow-verb) and *grammar words* in fixed slots (comparison, relation, how-many, position, adverb, failure-mode, condition, actor, joiner) and structure words (reference, context, negation, naming, mark, delimiter, member). Principle 22 makes every one a definition with a shipped default that a type, variant or profile may override. **Today** only element types, verbs and the other profile sections are stored as profile data; value types are project-wide (`valuetypes.selectors.yaml`, `valuetypes.*` ops); the other words and the comparison modifiers, couplings, quantifiers and acting words are defined in code (`defineWord`, `defineDefinition` with a `DefScope` of type, variant and profile in `src/lexicon/`) and read through `words.list` and `grammar.lookup`.
- **Variants** (batches 15, 33, 34): a variant is a named sub-definition nested under its type, accepted wherever the parent is and mapping to it (the "contract"); there is no "builds on" (dropped in batch 33), no variant syntax, and no scopes inside definitions. A value type's formats (hex, RGB, US-date, on-off) are variants too. Element and value **members** (`text`, `content`, `value`) and `original` are part of a value type's definition.

#### The tree

Rows are lazy (a node's children are fetched when it opens) and virtualized.

```
Definitions
├─ ⚙ Master block (project settings)                       opens the master frame (section 6)
├─ 📖 Grammar (locked law, read only)                       categories, coupling rules (batch 32)
├─ 🔒 PlayBlocks built-in profiles
│   ├─ global
│   │   ├─ browser ▸ chromium / firefox / webkit ▸ Pega, Salesforce …
│   │   └─ desktop ▸ Windows / Mac / Linux
└─ 📁 Project profiles
    ├─ default                       (profiles/default/)
    ├─ Pega                          includes: builtin:pega@0.4.0, ordered
    │   └─ Claims                    ◀ selected: the chain reads default › Pega › Claims
    │       ├─ Settings block        includes, ordered, winners, attributes, other settings
    │       ├─ Element types   (12 own · 3 overriding · +141 inherited)
    │       │   ├─ Button            ⇄ overrides PlayBlocks
    │       │   ├─ Dropdown          ↑ inherited from Pega
    │       │   │   └─ searchable    variant (own)
    │       │   └─ Order-Row         ✎ own
    │       ├─ Value types ▸ number ▸ colour ▸ …  (hex, RGB … are variants)
    │       ├─ Verbs ▸ action · check · data · flow
    │       ├─ States · Comparison words and adverbs · Relations · Quantifiers
    │       ├─ Positions · Other grammar words · Tags
    │       └─ Shortcuts · Programs · Icons · Services · Possible causes · Secret fields
    └─ + New profile…
```

**Groups under a profile** (proposal for the grouping; the contents are the real entities above):

| Group | Holds | Stored today as | Editable now |
| --- | --- | --- | --- |
| Settings block | includes, ordered, winners, attributes, any inherited setting | `profiles/<Name>/profile.ts` block (`readBlockFile`, `profile.settle`, `profile.include`, `settings.*`) | yes |
| Element types ▸ variants | every element type, its variants nested under it | `*.selectors.yaml` in the profile folder (`categories.*`, `types.family`, `types.confirm`) | yes |
| Value types ▸ variants | types, their formats, recognise, convert, entry, default, examples, generator, consistency | `valuetypes.selectors.yaml` (`valuetypes.*`); project-wide, not per profile | yes at project level; per profile after Q6 |
| Verbs (action, check, data, flow) | each verb done the profile's way, and verbs inside types and variants | `verbs:` in the settings block (`profile.entry`) | yes (profile level) |
| States, Comparison words and adverbs, Relations, Quantifiers, Positions, Other grammar words (failure-mode, condition, actor, joiner, reference, context, negation, naming, mark, delimiter, member) | every shipped word and project word, per category | shipped words in `src/inventory/words.ts`; project words and definitions in code (`defineWord`, `defineDefinition`) | **view now; edit after Q6** |
| Tags | the tag library a profile offers (batch 32) | element types' tags; library per profile not found as a section | view now; Q6 |
| Shortcuts, Programs, Icons, Services, Possible causes, Secret fields | the keyed sections | `ProfileSections` | yes |
| Template functions | the project's own steps and functions | `blocks/` (`defineStep`, `defineFunction`; `blocks.list`, `blocks.write`, `code.definition`) | yes (existing builder) |

**Honest limit.** Today the GUI can only *write* what has plain-file storage. For every other group the tree still shows the shipped definitions (read through `words.list`, `grammar.lookup`, `grammar.inventory`) as locked, read-only Blockly, so Dan's "view all aspects" holds from the first phase, and each group becomes editable when its storage decision (Q6) is made. The GUI never invents a storage format.

#### Row anatomy and provenance marks

Each entry row: icon, name, **provenance badge with a text label and a shape** (never colour alone), a source chip, and counts on groups. Marks (all also in the Inspector's "Defined in" list and in `wb.state`):

| Mark | Meaning | Source in `EffectiveEntry` |
| --- | --- | --- |
| 🔒 locked | shipped with PlayBlocks (a built-in profile or default); muted style, lock icon | `from` is PlayBlocks or a built-in profile |
| ↑ inherited | defined by a profile above this one; greyed, source chip "from Pega ▸" jumps to the defining node | `own: false` |
| ✎ own | defined here and nowhere above | `own: true`, one layer |
| ⇄ overrides | defined here and above; the chip names the layer overridden | `own: true`, several `layers` |
| ⏸ conditional | its value holds only while a `when` template is true | `entry.when` |
| ✕ removed here | deleted so it is not there at all | `entry.delete` |
| ⤴ re-pointed | inherits from a chosen layer, skipping others | `entry.from` |
| ⚠ clash | two includes define it and no winner is settled (`clashes`) | `showProfile` |

A group row shows "12 own · 3 overriding · +141 inherited". By default the tree lists **own and overriding** entries only (so a profile reads as its own contribution); a per-profile toggle "Show inherited" adds the inherited ones, greyed, so the tree can show the full effective set when wanted. A filter box narrows by name or mark ("overrides", "conflicts").

#### What selecting a node does

1. **Select a profile** (or its Settings block): the Canvas shows the chain as nested frames, each a Blockly block, outermost first inside the master block: master ⊃ PlayBlocks default ⊃ project default ⊃ Pega ⊃ **Claims** (the selected one, open). Outer frames are collapsed to a one-line header ("Pega · includes builtin:pega@0.4.0 · 12 definitions") and open on click, so the cascade is visible without being loud. The selected frame shows its settings block (`includes`, `ordered`, `winners`, attributes, other settings, each setting's inherited value faint with its source and a marker when set here) and its groups as collapsed blocks with the counts above. The Inspector's Definitions tab shows the clash list, the include order and "what changed since the pinned version" (the upgrade check's wording).
2. **Select a group:** the frame opens that group's block, listing its entries as one-line collapsed blocks (own first, then overriding, then inherited if shown).
3. **Select a leaf** (an element type, a variant, a value type, a verb, a word, a shortcut…): the definition **expands in place** inside its profile frame as the definition map block (section 7), scrolled into view and focused. It is the *only* thing opened to full size. A "Focus" toggle hides its siblings for big profiles.
4. **Inherited leaf:** opens greyed and locked inside the selected profile's frame, with a reference block showing the original's real blocks ("exactly as they will run", batch 11), a source chip, and the first-edit dialog of section 5 on any attempt to change it.

Pointers: every node has a stable pointer, proposal: `defs:Pega/Claims/types/Dropdown/variants/searchable`. The tree, search results, `wb.open` and `wb.state` all use it, so an agent can address exactly what a person sees.

### 4.5 Canvas and the block menu

- **Tabs** for open items (a test or flow, a data file, a profile or a definition node, the master frame), each with a dirty dot, a close button and a middle-click close; reopening restores. The view switch (Steps, Picture, Code, Log) is a segmented control in the canvas's own toolbar, with the log's run selectors beside it, shown only for a test. **Split…** keeps its meaning (a second spec beside the first, drag steps across).
- **Imports, boilerplate and file headers are not on the canvas** (Dan's decision, m30). The canvas shows only test steps. Imports, other boilerplate and file headers are handled invisibly and saved back unchanged (byte for byte when nothing in the file's steps changed). The code stays reachable through the Code view or Files. Fixes P5. *Superseded:* the folded "file header" row built in W0 ("2 imports, hidden"), which collapsed those lines into one closed row, and the label question P13 (t220u; Q22); the row is retired in W2 per the cleanup rule (t224u), with its tests updated together with the change, never weakened.
- **The block menu** replaces the flat strip. It is a categorized flyout with a search box at the top, opened by a toolbar button and docked beside the canvas; recent blocks on top; every block has a plain-language name and a one-line tooltip, and the cryptic ones are renamed in the menu only (a code-visible label stays in the block's tooltip): "text value" (`pb_pill`, the empty quote), "pick by position" (`pb_pos`, `#1`), "reach into a value" (`pb_reach`, `( ).name`). Proposal: adjust the categories to the real blocks:

| Category | Blocks (type) | Note |
| --- | --- | --- |
| Steps | a sentence step (`pb_phrase`), a typed step (`pb_step`) | the verb menu inside the sentence holds the action, check, data and flow verbs; Dan's "Actions" and "Checks" are verb groups there, not separate blocks |
| Structure | test (`pb_test`), group of tests (`pb_describe`), step group (`pb_group`), on-the-screen (`pb_screen`), log container (`pb_log`) | |
| Flows and calls | flow definition (`pb_flow`), call (`pb_call`), run a flow or test (`pb_run`) | "Services" (Dan's proposal) are the calls from `calls/`; confirm the `pb_call` label in W2 |
| Control | if (`pb_if`), loop (`pb_loop`), repeat (`pb_repeat`) | |
| Values and data | text value (`pb_pill`), pick by position (`pb_pos`), reach into (`pb_reach`), table (`pb_table`), data (`pb_data`) | |
| Code | raw code (`pb_code`) | read-only when unrepresentable (principle 14) |

- **Pickers inside a block are not redesigned.** The slot menus follow the locked **menu tree** of batch 33 (References, element tag groups, Other elements, Value types, Counts, States, Relations, Order, Quantifiers, Group; empty groups hidden; order follows the slot) and the typed add-step box (`+`, `/`, Enter) stays the fastest way to add a step. This plan changes only the toolbox of whole blocks.
- **Context toolbar** on the selected block: Settings… (opens that block's settings groups in its frame, section 6), Table…, Pause here, Run in the background, Info. The existing right-click entries stay.

#### 4.5.1 Block selection (Dan's direction, t219u)

**What exists today.** Blockly selects one block at a time, and Blockly 13 ties that selection to focus (`app.js`: "The selected step (Blockly 13 tracks selection through focus)"), so the selection is lost when focus leaves the canvas. Separately, **picked blocks** exist (Dan, voice, 2026-12-04 17:10, locked at the time): Shift+click picks or unpicks several blocks, they get a dashed blue outline (`pb-picked`), and agents read them from `wb.state` (`picked`, each block's text and styles; `selected` is the selected step). `wb.select <text or #n>` selects one block, scrolls to it and flashes it. **Dan's decision (t222u, 3:02 PM MST):** Ctrl+click toggles individual blocks in or out of the selection and Shift+click selects a range; this replaces the Shift+click pick behaviour, and picked blocks and the selection become **one shared selection** (Q16 resolved).

**Requirements.**

1. **The selection persists** (t219u): it stays drawn and readable after focus moves to another panel, to the chat, or out of the application window, until the person or an agent changes or clears it. The selection is the Workbench's own state, held apart from Blockly's focus-based selection, and is redrawn from that state after focus changes and after a tab switch or a re-render. It is view state and is never saved in a spec.
2. **Multi-select** (t219u; keys decided by Dan, t222u):
   - **Click** selects that one block and replaces the selection.
   - **Shift+click** selects the range from the anchor block (the last block clicked without Shift) to the clicked block.
   - **Ctrl+click** toggles that block in or out of the selection.
   - Keyboard (proposal, following the tree pattern of 4.3): Shift with the arrow keys extends the selection; Esc clears it; Ctrl+A is left to the browser and Blockly as today.
   - What "range" means is not settled: block order in the file (top to bottom, the order a person reads steps) is the proposal; Q18 asks Dan. Nested blocks and a selection that spans containers are part of the same question.
3. **One shared selection, seen by both** (t219u): the selection is one set of blocks that people and agents both see and both can change. The drawing differs from Blockly's own focus ring by a clear, labelled style, so "selected" is never confused with "focused". Picked blocks are merged into this one selection (Dan, t222u): there is no separate picked set, and agents see the one selection in `wb.state`. Selected blocks are listed in the status line ("3 blocks selected") and in the Inspector's Block info.
4. **Agents read and set it directly** (t219u): `wb.state` reports the whole selection (not only one selected block); the agent sets it, adds to it, clears it, and highlights (flashes) blocks in it. See the op table in 8.2 for what exists and the gaps. A change to the selection by the agent or the person is a person-visible cue like the other agent cues (A53: an outline and a status-line note), and is reported as an event so the other side learns of it (`events.wait`, section 9).
5. **Pointing while collaborating** (t219u): a person or an agent can select the blocks they are referring to in chat; the chat message can name them ("the 3 selected blocks"). A selection made by an agent looks different from one made by the person only by a small "by agent" or "by you" label, never by colour alone.
6. **Every selected block is clearly highlighted** (finding P15, Dan's live tour): every block in the selection gets a clearly visible highlight of equal strength; today only the last-selected block is highlighted enough and the others are too subtle. The most recent block, or the anchor of a range, is distinguishable (for example by an extra marker or label) but is not the only obvious one. A highlight set by an agent has its own distinct style, told apart from the person's selection by more than colour (a label, a line style or a badge). The styles are entries in the style dictionary (`wb.styles`), so agents and the block info explain them the same way.

#### 4.5.2 Run controls on a block (Dan's direction, t219u)

**What exists today.** ▶ Run test runs the open file (`test` with `workbench: true`, rows and breakpoints). "Pause here" on a step sets a breakpoint (Dan, 2026-12-03, locked; never saved in the test file); at a breakpoint the pause bar (`#pause-bar`: Continue, Step, Stop) appears, backed by `pause.state` and `pause.resume` (continue, step, stop). There is no way to pause a run that is not at a breakpoint, and no way to run from one block or to run only the selection.

**Requirements.**

1. **Hover buttons** (t219u): hovering a highlighted or selected block shows three buttons on it: **play**, **pause** and **stop**. The buttons are also reachable by keyboard (they are focusable and named for screen readers, 8.6), so hover is not the only way to them.
2. **Play** runs from that block, or runs the selection (t219u: "run from that block or run the selection"). Which of the two a single Play does, and how the other is reached, is not settled: Q19.
3. **Pause** pauses the run; **stop** stops it (t219u). Resume after a pause continues. What pause means for a run that is between steps is a build question tied to the ops below.
4. **Mapping to ops.** Play uses `test` (the run op; a "from block" or "selection" scope is a gap, ✚, until an option exists). Pause and stop at a breakpoint use `pause.resume` (continue, step, stop). Pausing a running test that is not at a breakpoint, and stopping a running test from outside, are gaps (✚): no such op exists today. The hover buttons call only these ops, through commands in the command registry (8.2), so the agent can do the same.
5. The existing pause bar and "Pause here" stay; the hover buttons are the same commands shown on the block.

#### 4.5.3 Three highlight kinds (Dan's note, m35)

Dan named three highlight kinds, which must all be visually distinct from each other (by more than colour: a label, line style, badge or motion):

| Kind | Meaning | State |
| --- | --- | --- |
| (a) Selection | the blocks the person or an agent selected (4.5.1, P15) | required by t219u and t222u |
| (b) Agent cue | the existing agent-cue blink that shows where the agent is acting | works as it should (Dan, m35); unchanged |
| (c) Execution trail | the currently executing block is highlighted, the previous block a little dimmer, and the one before that dimmer still (m35) | **new**; W11 |

**Execution trail (c).** While a test runs, the canvas shows where execution is: the current block at full strength, then two earlier blocks fading. It follows the run, so it also shows a run paused at a breakpoint. It is view state and is never saved in a spec. Agents can read which block is executing now and the two before it (8.2), so an agent touring the Workbench can say what is running. When a block is both selected and executing, both styles stay recognisable. The styles are entries in the style dictionary (`wb.styles`). How long the trail stays after a run ends is not decided (Q29).

#### 4.5.4 Block info, query parts and removing parts (Dan's direction, voice, about 3:48 PM MST)

1. **Block info instead of the eye/info icon.** Today each action row of a sentence step has an info icon (`blocks.js` about line 1284, `INFO_SVG`), which shows the action's help from the schema in the status line (`pbShowHelp`, `app.js` about line 913); Dan reports that it doesn't work. Hovering a block shows a short name and type tooltip; clicking the block shows detailed info in the Inspector's Block info tab (4.6). The icon is retired in the same phase as its replacement (cleanup rule, t224u), and its tests are updated together with the feature, never weakened.
2. **Parts inside a query.** Blocks and phrases or components inside a query can be selected one at a time, but they can't be dragged away from their parent query. Selection follows 4.5.1.
3. **Removing parts of long queries in place (explore).** The hold "+ adds, × takes away" (`docs/design.md` line 872, Dan, voice, 2026-12-11 01:54, "let's try that"; built in the sandbox) already gives a part added to a block in place a small × on hover that takes off just that part, and a wrapper its own × that removes it while keeping what is inside. **Left to explore:** whether that × covers every part of a long query (filters, comparisons, relations, positions, groups) in the Workbench as it is today; how it works together with item 2 (parts are selectable but not draggable); and how an agent removes a part through an op. Nothing here changes the held design.

## 4.6 Inspector (right, with tabs)

Replaces the long scroll (P2). Tabs (Dan accepted the split, t207u):

- **Page:** session list and the open/start box, Snapshot, Audit page, Editor on page, the outline.
- **Control and Record:** who drives, Take and Release, Start recording, Insert steps, the recorded list.
- **Palette and References:** picked elements and the references in the open file (with the P7 fix; deduplicated, grouped by source, "Used in" count).
- **Definitions** (proposal; shown when a definitions node is selected): "Defined in" layers, clashes, the Try box (`valuetypes.try`, `valuetypes.generate`, `find.explain` on the live session), the possible-causes lines, history and version stamp.
- **Block info** (the existing style dictionary, `wb.styles`) for the selected block.

Tabs keep their state; the active tab is remembered; a tab with something that needs attention shows a dot (a pending question, a clash).

### 4.7 Chat

A panel of its own (not squeezed under the references), docked bottom-right by default, dockable to the right column, the bottom strip, or popped out (the existing pop-out of Phases 36 and 37 stays: Picture-in-Picture, the chat window, `chat.dock`). Unread count on its rail icon; questions from the agent (`ask`) show above the input and are never lost when collapsed; Enter sends, Shift+Enter adds a line; the input keeps its text across panel moves.

**Dan's direction (t219u): the chat can be resized, moved anywhere in the Workbench, and can appear or anchor near the control or component it refers to.**

- **Resize and move:** the Chat panel is dragged by its title bar and resized from its edges, anywhere inside the Workbench window, and can be docked back to its default place (bottom-right) with one command. This extends the existing dragged, resized and popped-out chat of the in-page overlay (Phases 36 and 37) to the Workbench window's own Chat panel. Its place, size and docked state are remembered in browser storage like the rest of the layout (8.8), never in the project.
- **Anchor near what it refers to:** the chat can appear next to the block, control or panel a message is about. An anchor is a block, an Explorer or Definitions node, or a control named by its command id. The chat follows the anchor when the canvas scrolls or zooms, and never covers the thing it points at (it takes the side with room). The person can unpin it and drag it away.
- **Ops:** `wb.layout` (built) holds the chat's size and collapsed state; moving and anchoring need more of the same layout state, and a way for the agent to place or anchor the chat (gap, ✚, 8.2). The in-page chat window (`chat.open`, `chat.dock`) is unchanged.
- The chat keeps its ids (`#chat-text`, `#chat-send`), its unread count and the question chip, so HCR 07 to 14 and 62 keep passing wherever it sits.

### 4.8 Tutorials and the scratch work area (Dan's direction, t220u)

**Requirements.**

1. **Built-in Workbench tutorial** (t220u): a tutorial that walks a person through the Workbench and through building simple tests, starting with a single click step. It is started from the Workbench (a Help entry; where it sits is not decided here).
2. **A mini tutorial for every block** (t220u): each block kind in the block menu and each block on the canvas offers its own mini tutorial that walks the person through that block.
3. **Predefined, no agent needed** (t220u): tutorials are written in advance and shipped with PlayBlocks. They run on their own, with no AI agent driving them. An AI agent can **trigger** a predefined tutorial, but does not author it live. The person's progress is kept for them (browser storage, as the layout is, 8.8), never in the project.
4. **Scratch work area** (t220u): a place to try out and learn blocks, separate from the project's tests, and **not saved into the project**. It is where the tutorials can have the person build a step without touching a project test. Its lifetime (kept across reloads or cleared) is not decided here (Q23).
5. **Names and labels (P17).** Names and labels of the canvas tabs, the Explorer modes and other parts of the Workbench are self-explanatory. The built-in tutorial walks a person through the tabs and Explorer modes and says what each refers to (W14).
6. **Pace (Dan, agent-driven tour).** An agent-driven tour, and a tutorial, goes one step at a time and waits for the person after each step (also 9.3).
7. **How a tutorial shows itself** can reuse the collaboration tools (highlights, labels, walkthrough steps, 9.5) once those work in the Workbench window; the plan does not decide the drawing.


**Ops.** None exists for tutorials today. Gaps (✚): `tutorial.list` (the predefined tutorials and their steps' titles), `tutorial.start <id>` (start one, for the person or triggered by an agent), `tutorial.state` (which tutorial and step is current), `tutorial.next`, `tutorial.back`, `tutorial.stop`; and for the scratch area `scratch.open`, `scratch.state`, `scratch.clear` (names proposed; check `ops` first). Each tutorial is data shipped with the package, so an agent can list and start it but has no op to write one.

**Relation to existing parts.** The sandbox ops (`sandbox.*`, Phase 51) make throw-away branches of the project's files kept in `.playblocks/sandboxes/` inside the project folder, and `promote` writes them back; they are not the scratch area as Dan describes it, which is separate from project tests and not saved into the project. `guide.walkthrough` guides a person through a page one step at a time, driven by whoever calls it; a tutorial differs in being predefined and self-running.

## 5. The editing model: built-ins, copies and originals

Dan's rules (t210u, t211u): built-ins are read-only by default, styled so; the first edit stops and offers a choice, with a firm warning on the original, which may affect many flows that inherit from it; **a copy goes only to the profile currently being edited.** Batch 11 and principle 20 already say the same about copies (`profile.entry --action copy` stamps where it came from).

**Who is "the profile being edited"?** The profile whose frame holds the leaf in the Canvas (the selected profile node, or the nearest profile ancestor of the opened node). It is always named in the leaf's header chip ("Editing in: Pega/Claims") and in the dialog.

**Where a definition comes from (three classes):**

| Class | Look | First edit |
| --- | --- | --- |
| Shipped with PlayBlocks (built-in profile, default profile, shipped word) | muted, lock icon, "built in" chip, version stamp | dialog with **Copy to Pega/Claims and edit** (default button) and, per Q1, "Edit the original" **disabled** with the reason |
| Inherited from a project profile above | greyed, "from Pega" chip | dialog with **Copy to the current profile and edit** (default), **Edit the original…** (opens the defining node; firm warning), Cancel |
| Own, or an override | normal style, ✎ or ⇄ | edits directly; ⇄ rows have "Reset" (`profile.entry --action reset`) |

**The first-edit dialog** (modal, focus on the default button, Esc cancels; text is a proposal):

> "<Dropdown> comes from <Pega>. Editing it here makes your own copy in <Pega/Claims>; <Pega> and everything else stays as it is. [Copy to Pega/Claims and edit] [Edit the original…] [Cancel]"

**"Edit the original…"** shows a second, firm warning, naming the count: "This changes <Dropdown> for **N profiles** that include <Pega>, and may change **M flows and K tests** that run under them. [Show the list] [Edit the original anyway] [Cancel]" (red button, never the default, never the first focus). The count is computed by a new read op (`defs.usage`, section 8.2): profiles whose chain includes the node without overriding it, and the flows and tests that run under those profiles (best effort: counted as "at least" where a step's profile is decided at run time). Core words (`every`, `any`, `no`, `ensure`, `verify`, reported by `coreOverrides` in `src/lexicon/definitions.ts`) add one more line: "this changes every test that uses it" (principle 22).

**After a copy:** the leaf now shows ✎ or ⇄ in the current profile, the copy keeps a short history as metadata in the saved file (copied from which definition, which version, when; principle 20) shown in the Inspector, and the original is untouched and always usable. A reference to a built-in is stamped with the PlayBlocks version and can be pinned (principle 20); the tree shows the pin on the profile's include row.

**Other operations** (each a context-menu command and an op): New (profile, element type, value type, verb, word, variant; "Create a variant" starts as a greyed copy of the whole original, batch 15), Duplicate, Rename (lists every place first, like `keys.rename`; proposal), Delete (a project entry is removed; an inherited one becomes "removed here", `profile.entry --action delete`), Conditional (`when`), Re-point (`repoint`), Reset.

**Saving.** A leaf's edit writes the plain file through the op that already owns it (`profile.entry`, `categories.set`, `valuetypes.save`, `settings.set`, `launch.set`, `pwconfig.set`, `blocks.write`). A grammar problem cannot be built in the blocks (principle 24); text typed or imported outside the blocks is checked on save and shown as an error on the leaf. Every save is one undo step in that tab; a saved edit also appears in the changelog-of-the-session list in the status line (proposal).

### 5.1 Cleanup and one editing model: dialogs and popups revisited (Dan, t224u)

**Distinction test (Dan, voice, about 3:40 PM MST):** "a dialog demands a commit action; a magnifier just shows more." A magnifier enlarges the block's own space in place to show detail; it opens no dialog and asks for no commit. Applied where it obviously fits: the first-edit prompt, the "Edit the original" warning, the unsaved-change guard and "Rename everywhere" ask for a choice or a commit, so by this test they are dialogs (whether t224u covers such confirmations is still Q27). The pill editor is a magnifier (5.2). The other rows are not reclassified by this test here.

Dan's GUI principle (section 1, t224u): one consistent editing model, no one-off popups, and every change cleans up what it replaces. This table revisits every place the plan or the current Workbench keeps a dialog or popup. "Retire in the same phase" means the old path goes when its replacement works, in that phase, with its tests updated together with the feature and never weakened.

| Dialog or popup | What it is today | Verdict under t224u |
| --- | --- | --- |
| Master dialog (`#master-dialog`) and the separate master workspace (`frame.js`) | modal, and a mini-editor apart from the main workspace | **Retire in W5**, as soon as the master block works in the main workspace (Q25 resolved yes, Dan t224u). |
| Settings dialog (`#settings-dialog`) | HTML rows for the settings | Exception to the editing model (settings are blocks, section 6): **retire in W5**, in the same phase as the settings groups as blocks. |
| Profiles dialog (`#profiles-dialog`): Playwright projects and the launch block | HTML form | The launch block is a block (section 6): the launch part is an exception and is **retired in W5**. The Playwright-projects part is a run choice; whether it stays a dialog is not decided (Q26). |
| Profile effective-view dialog (`#profile-view-dialog`) | modal list with buttons | Exception: **retire in W6**, in the same phase as the Definitions tree and profile frames. |
| Type dialog (`#type-dialog`), Categories list, query dialog's definition role, Project view's value-type panel | separate editors for definitions | Exceptions: **retire in W7**, in the same phase as the Blockly leaf editors. |
| Data dialog (`#data-dialog`) | data as blocks in a dialog | Replaced by the data tree editor (the one non-Blockly editor, t213u): **retire in W4**. |
| Builder (`#builder`, "New step…") | dialog with its own small workspace | A separate editor for a definition: an exception; **retire in W7** when own steps open as Blockly leaves. |
| Pill editor (`#pill-dialog`) | generic value popup: a Kind dropdown with 12 kinds, then a value field, with OK and Cancel | **Magnifier (Dan's direction, voice, about 3:40 PM MST):** clicking the pill enlarges it in place on the canvas to show its contents, with no dialog and no OK or Cancel; edits are in place and Ctrl+Z undoes them (5.2). The popup `#pill-dialog` is retired in W2, the same phase as its replacement (cleanup rule, t224u). Fits t223u and t224u: no popup, no mini editor. |
| Table dialog (`#table-dialog`), phrase dialog (`#phrase-dialog`), "Make into" (`#make-dialog`) | editors inside a block | Field editors of a block; Q9 already asks whether they must be Blockly. Not decided here. |
| Query builder (`#query-dialog`) | blocks in a dialog | Blocks in a dialog: whether it becomes a view in the main editor is not decided (Q26). |
| Split dialog (`#split-dialog`), run target (`#run-target`), shortcuts list, picker (`#picker`, the add-step box) | choosing a file, a target, a shortcut list, adding a step | Choosers and lists, not editors of content; the plan does not change them. |
| Audit, diagnosis, flip-book, picture options dialogs | views of results | Views, not editors; the plan does not change them. |
| **First-edit prompt** and **"Edit the original" warning** (section 5) | modal choice, then a firm warning | **Genuine confirmations that Dan himself asked for** (t210u, t211u): they stop an edit and ask what to do. Whether a confirmation of this kind counts as a one-off popup under t224u is **not decided**; flagged as Q27. |
| Unsaved-change guard, conflict banner, "Rename everywhere" list (8.4, 4.3) | confirmations before losing or changing things | Confirmations, not editing surfaces; the same question applies (Q27). |
| Parity gate (9.4) and A52 ("dialogs stay until parity") | old dialog and its test stay until the new test passes | Keeping the old path reachable after its replacement works contradicts "clean up after changes". Under t224u the replacement and the removal happen in the same phase; the tests move with the feature. See 9.4 and section 11. |

### 5.2 The pill editor is a magnifier (Dan's direction, voice, about 3:40 PM MST)

**Today.** Clicking a value pill on the canvas, such as "people" in the step `save "{{users}}" as "people"` in `examples/consumer/tests/9-tables-and-rows.spec.ts`, opens `#pill-dialog`: a heading "Value", a `#pill-kind` select with 12 kinds labelled "Kind", and, for the text kinds, an input labelled "Value", then Cancel and OK. It is a plain form in a popup, and a popup demands a commit.

**Dan's direction.**

1. **A magnifier, not a popup and not a separate mini workspace.** Clicking a value pill enlarges the pill itself, in place on the canvas, until it shows its full contents (the kind dropdown and the value field) inside the enlarged pill, instead of only the compact text such as "people".
2. **No OK or Cancel buttons.** Editing happens in place like other block edits, and Ctrl+Z undoes it.
3. **A styling and UX concept.** The magnifier enlarges the block's own space to show detail; it doesn't open a dialog or ask you to commit anything. Distinction test: "a dialog demands a commit action; a magnifier just shows more."
4. **Simple and complex values.** Simple values may thicken the step in place; complex values (expressions, queries) get the enlarged pill view. Where the line falls is open (Q31).
5. **Labels.** No "Kind" label on the dropdown and no "Value" label on the field; "Value" is not shown twice (section 1, items 22 and 23). Screen-reader names for the controls stay (8.6).

**Cleanup (t224u).** The popup `#pill-dialog` is retired in W2, in the same phase as the magnifier, with its tests updated together with the feature, never weakened.

**Ops (thin overlay).** The pill's value is saved through the spec save path (`spec.save`, as today). An agent enlarging a pill in place, reading and setting its contents, and shrinking it again need ops if none exist; the build checks `ops` first and names any gap (principle 9).

**Phase.** W2 (canvas and block menu), because the pill is on the canvas.

## 6. The master block frames the editor (Dan, t213u; locked design)

**Rule.** The master block is the outermost Blockly block. The launch block, the test or flow, any block and any step nest inside it, so the settings cascade reads the same at every level. Profiles, which are looked up by the inherited `profile` setting, appear in the same structure (4.4).

**Today (gap, section 2.2).** `pb_master` is a real block, but only in a modal; the spec workspace has no frame; settings are HTML rows.

**Dan's decision (t223u, 3:03 PM MST).** The master block must **not** open as a popup or dialog, because that breaks consistent Blockly use. Because it is a block, it must be accessible and editable in the main Blockly editor like any other block: **in the main canvas workspace**, not a modal and not a separate mini-editor.

**Current behaviour against that decision (P16):**

- `frame.js` draws the master block as a collapsed Blockly block, but in **its own small workspace** above the canvas (`#frame-ws`, injected separately; A57). That is a separate mini-editor, not the main canvas workspace.
- The master dialog (`#master-dialog`, opened by `openMaster` in `app.js`, reached from the Settings ▸ Master block command) is a **modal**. A52 kept the dialogs until parity.
- The settings dialog (`#settings-dialog`) is an HTML form for the same settings.

All three are gaps against t223u. The target below already puts the master block in the main canvas workspace as its root; t223u makes that the required form and rules out the separate workspace and the modal as the way to reach or edit it.

**Target.**

- **The master block lives in the main canvas workspace** (Dan, t223u): it is selected, opened, collapsed, edited and undone there like any other block, with the same block menus, fields and keyboard. The Canvas workspace always has the frame chain as its root: **Master block ⊃ Launch block ⊃ test (or flow) ⊃ blocks ⊃ steps**. For a profile node the chain is master ⊃ profile frames (4.4); for a test the launch and test levels follow the master; both can be on the same tab bar.
- **Slim by default** ("a slim frame round the editor"): the master frame is one header line (name, count of settings changed from the defaults, the profile in force); the launch frame is a second thin line ("this run: headed, base address …"). "Settings ▸ Master block" or a click opens the master header to full size: the Playwright config in its fixed top slot (`pwconfig.show`, `pwconfig.set`; values worked out in code are shown read-only), the headline settings, the **named groups** (Intrusiveness and diagnosis, Network and certificates, Visibility cut-offs, Reveal …) as collapsed sub-blocks with a marker when anything inside differs from what is inherited, and the hooks, triggers and conditions slot.
- **Same shape at every level.** A test, flow, log, repeat or step block has the same settings groups, collapsed and out of sight until its "Settings…" command opens them (design.md 418). An inherited row is a faint read-only **reference** field with its source ("from master", "from launch", "from the test"); "Set here" turns it into the block's own row (an override); "Pin" marks it so nothing above wins. The levels are exactly the cascade the code already computes (`app.js` comment: defaults, master, launch block with the environment's `PLAYBLOCKS_*` values then the person's Workbench choices, then each enclosing block).
- **The synthetic frames are never part of the saved file.** The opened spec saves only its own blocks, byte for byte when unchanged (principle 14, `spec.ts`). Each frame writes to its own home: master header to `pb_settings/master.ts` and the Playwright slot to `playwright.config.ts` (existing ops), the launch frame to `launch.set` (never a file, lock of `docs/plan.md` 709), the profile frames to their profile blocks. Frame edits apply when committed (field blur or Enter) and say where they were written ("saved to pb_settings/master.ts") in the status line, as the master dialog's edits do today.
- **Replaces** (retired in the same phase as their replacement, Dan t224u; Q25 resolved yes): `#master-dialog`, the separate master workspace in `frame.js`, `#settings-dialog` and its `rowsOf` rows, the launch part of `#profiles-dialog`, and `#profile-view-dialog`. The master dialog and the separate master workspace are removed as soon as the master block works in the main workspace.
- **A called flow sits under the master block, not under its caller** (plan.md 708); its tab shows master ⊃ launch ⊃ flow. "Show what it runs" stays a read-only side view.

**Risks to settle in W5 before building** (listed so the build does not discover them late): the frame blocks must be non-deletable, non-draggable roots that the serializer skips; undo must not rewrite files behind the person's back (frame edits are idempotent sets, each one undo step that writes the previous value); Split view needs one frame chain per pane; large profiles must stay collapsed so the workspace renders in a few hundred milliseconds.

## 7. Leaf editors: every entity opens as Blockly

One rule for every leaf: **a definition map block** (batch 10, 09:46): the keys are the slots, the values are a plain value, a query or a small flow where logic is needed; known slots are listed and labelled, typos are caught; inherited slots show greyed as live references with per-slot Copy, Conditional, Delete, Re-point; a variant is a nested map inside its type. The only non-Blockly editor is the data tree (4.3).

| Kind | Leaf opens as (slots) | Replaces | Write op today |
| --- | --- | --- | --- |
| Profile settings block | includes, ordered, winners, attributes, other settings | Profiles dialog, effective-view dialog | `profile.include`, `profile.settle`, `settings.set` |
| Element type | find query (human) and unrestricted query, roles, css, where to look, aliases, plural (+ confirm), states (map), waitFor, hiddenNames, mouse path, verbs and word meanings inside it; **variants** nested | `#type-dialog`, Categories list and query dialog | `categories.set`, `categories.reset`, `types.confirm` |
| Variant of an element type | its own find rule and the slots it overrides; maps to its parent | same | same (inside the type) |
| Value type | name, recognise, convert, members (text, content, value; original is fixed), word meanings, entry, default, examples, generator and consistency; **variants (formats)** each with the mapping to the parent | Project view value-type panel | `valuetypes.save`, `valuetypes.remove` |
| Verb (action, check, data, flow) | the sentence or `run <key>` it stands for, per type or variant | HTML list | `profile.entry` (`verbs`) |
| State, comparison word / adverb / modifier, relation, quantifier, position, other grammar words | slots as the shipped definition has them (read only until Q6) | none today | view: `words.list`, `grammar.lookup`; edit: Q6 |
| Tags | name, "shown in menus" switch, hidden built-ins locked | none today | Q6 |
| Shortcuts, programs, icons | name → per-system keys / paths / icon names | list in the effective view | `profile.entry` |
| Services (health checks) | the service entry as in `data/services.yaml` | `services.*` | `services.*`, `profile.entry` |
| Possible causes, secret fields | when / cause / replaces; field definitions | list | `profile.entry` |
| Template function, own step | the `defineStep` / `defineFunction` builder blocks | `#builder` | `blocks.write`, `code.save` |
| Master / launch / test / flow / block / step settings | the settings groups of section 6 | settings dialog | `settings.set`, `launch.set`, `pwconfig.set`, spec save |
| Attention rules (project) | the rules of `attention.json` as blocks | none | `attention.rules` (read; write op to be checked in W7) |
| Machines (remote machine settings) | settings as blocks; the state and stats view stays a dashboard | `machines.html` | Q9 |
| Grammar law | categories, subcategories, coupling rules: **view only** | none | none by design (batch 32; Q3) |

Each leaf has a **Try** box in the Inspector so a definition is tested where it is edited: a value type on sample text (`valuetypes.try`, `valuetypes.generate`), an element type or query on the live session (`find.explain`), a word with `grammar.lookup`.

## 8. General polish, thin overlay and agent control

### 8.1 Consistency and visual hierarchy

- **Tokens, not one-offs.** One set of CSS custom properties (colour roles, a 4 px spacing grid, a type scale, radii, elevation, one accent colour) shared by the page chrome and the Blockly theme pair. New files, not edits to the 1,825-line `style.css`, so each area is replaceable (principle 1).
- **Three levels of emphasis:** structure (frames, tabs, headers), content (blocks, trees, forms), assist (hints, badges, tooltips). Destructive actions are the only red buttons; the default button of every dialog is the safe one.
- **One verb vocabulary** across menus, context menus and the palette (Open, Open beside, Rename, Duplicate, Copy key, Reveal, Reset), each with the same icon.
- **Progressive disclosure:** closed folds cost one line (outer frames, settings groups, inherited entries); detail opens on demand and re-closes when the selection moves away unless pinned.
- **Density setting** (comfortable, compact) for the trees and menus.

### 8.2 The Workbench is a thin overlay: the op behind every capability

**Core requirement (Dan, t214u; principle 9).** Everything the Workbench can do must also be doable through CLI and MCP calls. The GUI is a view and a set of forms over registry operations; it contains **no logic the operations do not have**. Concretely:

1. **One command registry.** Every menu item, shortcut, context-menu entry and palette entry is a *command* (id, title, menu place, shortcut, enabled-when, and the **op name and arguments it calls**). The Workbench holds no command whose handler is page-local logic. A unit test (`src/workbench/commands.test.ts`, proposed) fails when a command has no `op` or names an op the registry does not have (principle 9's check, made mechanical).
2. **View state is state too.** Panel sizes, which tab is active, the Explorer mode, expanded nodes, the search box and its scopes, the theme: all settable and readable through ops (`wb.*`), so an agent can arrange the window it shares with a person. View-only ops carry no side effects beyond the window.
3. **Replies stay small** (principle 10): trees and results are paged by pointer, `wb.state` stays under about 1 KB, and the `ops` index grows by at most the new group lines (its size today is about 2.2 KB; the MCP default tool list from A46 does not change: the new ops live in the groups).
4. **Tags** follow "Operation tagging": new `wb.*` steering ops are tagged like the existing ones (`COLLAB`: input human and control, view human and full, on cli, mcp, gui, host session) so a human-mode agent keeps them (HCR 01, 06, 30); new data ops are `read` or `write` with human input where they only touch the project's plain files.

**The op behind each new GUI capability** (⊕ exists today; ✚ gap: a new op or option is needed before the GUI part is built; the GUI phase for it starts with the op, its CLI, its tests and its `ops` entry):

| GUI capability | Backing ops | Status |
| --- | --- | --- |
| Panel layout: size, collapse, tab, reset, theme, density | `wb.layout` (get and set, view-only), extended `wb.state` | ✚ new (names proposed; check `ops` at build time) |
| Command palette and every menu command | `wb.command` (list, run) over the registry | ✚ new |
| Explorer: mode, filter, expand, collapse, reveal | `wb.explorer` (view state); data: `project.files`, `flows.map`, `suite.list`, `data.files`, `data.tree` | ⊕ data, ✚ view op; ✚ lazy children (`project.files --at <dir>`, depth-limited; today it returns the whole tree) |
| "Used by" for flows and definitions | `flows.map` for flows; a usage query for definitions | ⊕ flows, ✚ `defs.usage` |
| Search with scopes, `tag:`, `key:` | `project.search` (over `src/search-core` adapters); `wb.search` drives the box and its scopes | ✚ new, both |
| Data tree editor | `data.files`, `data.tree`, `data.set`, `data.names`, `keys.list\|show\|where\|explain\|write\|rename`, `project.file`, `project.save` | ⊕ (check that every edit the tree offers, add, remove, rename, reorder, table cell, is reachable by `data.set` / `keys.write` / `project.save`; any that is not is a ✚ in W4) |
| Definitions tree and nodes | `profile.list`, `profile.tree`, `profile.show`, `profile.effective`, `profile.entry`, `profile.include`, `profile.settle`, `profile.learn`, `profile.map`, `words.list`, `grammar.lookup`, `grammar.inventory`, `categories.list\|show`, `valuetypes.list` | ⊕ reads; ✚ `defs.tree` (one lazy aggregator that returns pointers, marks and counts so a client does not stitch seven ops together) |
| Leaf editors (writes) | `profile.entry`, `categories.set\|remove\|reset`, `types.confirm`, `valuetypes.save\|remove`, `settings.set`, `services.*`, `blocks.write`, `code.save` | ⊕ for element types, value types, verbs, shortcuts, programs, icons, services, causes, secret fields, own steps; ✚ for states, comparison words, relations, quantifiers, positions, tags and the other grammar words (storage decision Q6) |
| Built-in copy / edit the original | `profile.entry --action copy` stamps the origin | ⊕ copy; ✚ the guard: a write that would change a definition the named profile does not own is refused unless it says so (`--original`) and the refusal returns the usage count; ✚ `defs.usage` (Q13, Q14) |
| Master block frame and settings groups | `settings.show\|set`, `pwconfig.show\|set`, `launch.show\|set`; `wb.open` with a master pointer | ⊕ ops; ✚ `wb.open` accepts pointers (additive). **Dan (t223u):** agents reach and edit the master block through the same block ops as any other block in the main workspace (`wb.open`, `wb.select`, `wb.state`, and the spec and block save path), not through a dialog or a separate editor; `settings.show\|set` stay the reads and writes behind its fields. ✚ check that those block ops can address the master block (a master pointer) and that `wb.state` reports it |
| Open anything (test, flow, data, definition) | `wb.open <file>` today; pointers `defs:…`, `data:…` | ⊕ files, ✚ pointers |
| Tabs, dirty state, unsaved guard | `wb.state` (adds open tabs and dirty files); saves go through `spec.save`, `project.save`, the leaf ops | ✚ extend `wb.state` |
| Block menu (whole blocks) | blocks are added by `spec.emit`, `spec.parse`, `spec.save` and typed steps (`step`); the menu's contents come from one read op so agents can discover block kinds | ✚ `wb.blocks` (read: categories and block kinds, generated from the grammar model, see 8.2 note) |
| Views (steps, picture, code, log, map, dashboard, query) | `wb.view`, `wb.dashboard`, `wb.query` | ⊕ (additive: `wb.view` keeps `blocks\|code\|log\|log-templates` and may gain `picture`, `map`) |
| Chat, questions, pointing, record, palette | `chat.*`, `ask`, `events.wait`, `point`, `record.*`, `palette.*` | ⊕ unchanged |
| Control chip, Take and Release | `control.take\|release\|status` | ⊕ unchanged |
| Session and page tools in the Inspector | `session.*`, `snap`, `audit`, `overlay.inject` | ⊕ unchanged |
| Block selection: persists, multi-select (Dan's direction, t219u) | read: `wb.state` (`selected`, `picked`; one shared selection after Dan's t222u, so `picked` and the selection are the same set, and the field names stay readable for existing clients); set one block: `wb.select <text or #n>` (selects, scrolls, flashes) | ⊕ one block; ✚ the whole selection: `wb.state` needs a list of the selected blocks with who selected them; ✚ setting a set or a range (for example `wb.select` with several blocks and `--add`, `--toggle`, `--clear`, `--range`; names proposed, check `ops` first) |
| Agent highlight of blocks (t219u) | `wb.select` flashes the one block it selects | ⊕ flash on select; ✚ highlighting without changing the selection, and highlighting several blocks (a `wb.highlight` gap, proposed name); the agent highlight has its own style, distinct from the person's selection (P15) |
| Run controls on a block: play, pause, stop (t219u) | `test` (Run test), `pause.state`, `pause.resume` (continue, step, stop) | ⊕ run the file, and continue, step or stop at a breakpoint; ✚ run from a block or run the selection (a scope on `test`); ✚ pause a running test that is not at a breakpoint; ✚ stop a running test from outside |
| Overlay and HTML-injected component tools in the Workbench window (t219u) | page side: `overlay.inject`, `guide.place`, `guide.clear`, `guide.list`, `guide.catalog`, `guide.walkthrough`, `point`, `demo`, `ask`, `chat.*` | ⊕ on the page under test; ✚ the same tools aimed at the Workbench window: placements and question cards on blocks and controls, and a target for the Workbench window (9.5) |
| Chat panel moved, resized, anchored (t219u) | `wb.layout` (chat size, collapsed); `chat.open`, `chat.dock` (the chat window) | ⊕ size and collapsed; ✚ the chat's position, floating or docked, and its anchor |
| Built-in tutorial and per-block mini tutorials (Dan's direction, t220u) | none | ✚ `tutorial.list`, `tutorial.start`, `tutorial.state`, `tutorial.next`, `tutorial.back`, `tutorial.stop` (proposed names); an agent may start a predefined tutorial, never write one |
| Scratch work area (t220u) | none (`sandbox.*` is a different thing, see 4.8) | ✚ `scratch.open`, `scratch.state`, `scratch.clear` (proposed names) |
| File-header label (t220u, P13) | superseded by Dan's decision m30: the file header is not on the canvas | no op; the code stays reachable through the Code view (`wb.view code`) or Files |
| Execution trail (m35) | reads of the run: `pause.state`, run events | ✚ the current executing block and the two before it, readable by an agent (`wb.state` or the run events; name to check against `ops`) |
| Composite snapshot of every PlayBlocks surface (standing rule, Dan, voice, about 3:48 PM MST) | `snap` and `snap.diff` on a browser session; `snapshot.outline`, `snapshot.query`, `select`, `snapshot.node`, `snapshot.at`, `snapshot.focus`; the search core | ⊕ for the browser target; ✚ the Workbench window, the dashboard, the ledger and other surfaces expose the same snapshot, reached through the existing tooling (8.9) |
| Block info: hover tooltip and Inspector (Dan, voice, about 3:48 PM MST) | `wb.styles` (the style dictionary the Block info shows); `wb.select`, `wb.state` | ⊕; ✚ the detailed block info readable by an agent if `wb.styles` and `wb.state` do not give it |
| Canvas without imports, boilerplate and file headers (m30) | `wb.view code`, `project.file` for the code; spec save keeps the hidden lines | ⊕ reads; check that `wb.state` and `wb.blocks` do not list a header block once the row is retired |

**Agent-control gaps found while an agent drove the GUI (Dan's agent-driven tour, about 3:10 to 3:20 PM MST).** Each is a capability a person has in the window that an agent cannot reach by an op today, or an op that does not do what its name suggests. Under principle 9 and the thin-overlay rule each needs an op (or a fix to an existing one) before an agent can rely on it. The ops named are proposals; check `ops` first.

| # | Gap | Op needed (proposed) |
| --- | --- | --- |
| G1 | `wb.command` runs a menu item and closes the menu, so no op can open a menu and hold it open to show it to the person. | ✚ open a menu and keep it open, and close it (for example `wb.command <menu> --open` / `--close`, or a menu part of `wb.layout`); `wb.state` reports which menu is open |
| G2 | `wb.search ">"` runs a project search instead of showing the command list; and `""` does not clear the box (a single space does). | ✚ fix: `>` enters command mode as typing it does; an empty text clears the box |
| G3 | `wb.command settings.master` opens the old master dialog, and no op opens or collapses the new master block. | ✚ open, expand and collapse the master block in the main workspace (a master pointer on `wb.open`, or the frame's slim and open state), consistent with t223u; the old dialog is retired in W5 |
| G4 | No op closes dialogs such as the shortcuts list or the master dialog. | ✚ close an open dialog (for example `wb.dialog --close`); `wb.state` reports open dialogs. Dialogs that the cleanup rule retires (5.1) need this only while they exist |
| G5 | No op toggles "Follow the agent" (it is stored in browser storage). | ✚ read and set "Follow the agent" (a part of `wb.layout` or its own op) |
| G6 | No op adds a block, opens a new tab or a scratch tab, or opens an element type's editor from Definitions (`wb.explorer --reveal` only focuses a row). | ✚ add a block (a block op or `spec.emit` path reachable from the window); ✚ open a new tab and a scratch tab (`scratch.open`, 4.8); ✚ open a definition's editor by pointer (`wb.open defs:…`) |
| G7 | `defs.tree` lists only profile names for built-in profiles, with no element types, and `defs.tree --find button` returns nothing. | ✚ fix `defs.tree`: built-in profiles list their element types and other entries; `--find` matches them |
| G8 | `wb.blocks click` returns nothing, because the click block is called "sentence step", so the catalogue search misses words that appear only in the step text. | ✚ fix `wb.blocks` search to also match verbs and words in the step text (or say which block kind holds them) |
| G9 | `wb.explorer --mode data` returned 0 rows once (unconfirmed). | re-check; if confirmed, ✚ fix |

*Note on the block menu and principle 24.* The categories in 4.5 are a **proposal for Dan's reading**; the build derives the menu from the one grammar model and the block registry (word categories, verb groups), never from a second hand-written list in `app.js`, so the grammar stays the logic. The category names are labels over groups the model already has.

**Documents.** Each phase rewrites `guide/workbench.md` and `src/workbench/README.md` in place (docs describe only what is built), adds the new ops to `src/cli/catalog.ts`, and records history in `CHANGELOG.md`.

### 8.3 Keyboard, shortcuts and the command palette

A command palette fits and costs nothing extra: it is the search box in command mode (type `>` first, as in many editors), reading the command registry. Proposed defaults (all in one table so they can be overridden, principle 22; chosen to avoid Chrome's reserved keys and Blockly's own): `Ctrl+K` search / palette; `Ctrl+S` save, `Ctrl+Shift+S` save all; `Ctrl+Z` and `Ctrl+Shift+Z` (and `Ctrl+Y`) undo and redo in the focused editor; `Alt+1` to `Alt+4` focus Explorer, Canvas, Inspector, Chat; `Alt+Shift+1` to `4` collapse or restore that panel; `F6` / `Shift+F6` cycle panels; `Ctrl+Enter` run the test; `Esc` closes a menu or dialog then returns focus to the canvas; `?` lists shortcuts. Existing keys stay: `/`, `+` and Enter for the add-step picker, `Tab` for word completion. Every tree supports arrows, Home, End, type-ahead, Enter (open), Space (select), and the context-menu key.

### 8.4 Undo, redo, dirty state and guards

- Each tab has its own undo stack (Blockly's for blocks; the tree editor's for data). A save is one undo step. Undo never rewrites files behind the person's back: it changes the tab and marks it dirty.
- **Dirty dot** on the tab, the Explorer row and the window title; "Save all" lists what it will write.
- **Unsaved-change guard** on closing a tab, switching projects, reloading the page (`beforeunload`) and on agent navigation (9.4): the person is asked Save, Discard, Cancel. An agent op never discards edits: it opens a new tab instead (9.4).
- **Conflict guard:** if a file changed on disk since it was opened (an agent or Git changed it), the tab shows a banner with Reload, Keep mine, Compare.

### 8.5 Empty states, help and errors

- Every panel and tree has a designed empty state: one sentence and one action ("No flows yet. New flow…", "Nothing picked yet. Pick elements on the page").
- Tooltips with the command name, shortcut and a one-line reason when a command is disabled. The existing ⓘ help and the style dictionary (`wb.styles`) stay.
- **Errors where they happen:** a red badge and message on the node or block, plus a list in the status line; the existing "Possible cause:" lines are shown as a cause, never an order. No `alert()`. Failures from an op show its message and its candidates ("did you mean").
- Long work shows progress with a cancel (the ops already report progress).

### 8.6 Accessibility

- Contrast at least 4.5:1 for text and 3:1 for controls and focus rings in both themes; a visible 2 px focus ring everywhere; nothing conveyed by colour alone (marks have a shape and a text label, 4.4).
- Roles and names: `role="tree"` / `treeitem` with `aria-expanded`, `aria-level`, `aria-selected`; menus as `menubar` / `menu`; panels as `region` with labels; splitters as `separator` with `aria-valuenow` and keyboard resize; tabs with `tablist`; live regions for status, search results count and agent activity.
- Blockly: use its built-in keyboard and screen-reader support at the vendored version; any plugin is vendored like Blockly and must pass `npm run check:licenses`. Where the version cannot do something, the tree and the Inspector offer the same action by keyboard (the leaf's slots are also listed as a plain form-free outline in the Inspector).
- Respect `prefers-reduced-motion` (already honoured), `prefers-contrast` and zoom to 200% without loss of function.

### 8.7 Performance with large projects

- **Virtualized trees** (render only visible rows plus a buffer; fixed 24 px rows) for Explorer, Definitions and Data; **lazy children** by pointer; no tree ever fetches or renders a whole project.
- **Blockly:** definitions and groups are collapsed blocks until opened; only the open leaf is a full workspace render; large data goes to the tree editor, never Blockly.
- **Search:** debounce 120 ms, results streamed, capped at 200 shown with the true count, scans cached by modification time.
- **Budgets to test** (Windows and Chrome, generated fixture with 5,000 files, 2,000 properties in one file, a profile with 300 element types): open a tree node under 50 ms, first search results under 150 ms, panel drag keeps 60 frames per second, first paint of a 300-entry profile under 400 ms.

### 8.8 Persistence, themes and small widths

- **Persistence.** Layout, panel sizes and collapse, Explorer mode, expansion, search scopes, open tabs, theme and density are remembered per project in browser storage under a versioned key; they are **never written into the project** (principle 17: a test run never depends on them). `wb.layout` reads and sets the same state. A "Reset layout" command clears it. A bad or old stored value falls back to the defaults.
- **Themes.** Light, dark and system (`prefers-color-scheme`); the dark theme exists today (`window.pbTheme`), light is new; Blockly gets a matching theme pair; switching is instant and remembered.
- **Small widths.** At under 1100 px the Inspector and Chat collapse to overlays opened from the rail; under 800 px the Explorer becomes a drawer and the canvas takes the width; targets stay at least 32 px; nothing requires hover.

### 8.9 A composite snapshot for every PlayBlocks surface (standing rule, Dan, voice, about 3:48 PM MST)

**The rule.** Every PlayBlocks surface (the Workbench GUI, the dashboard, the ledger and any other workspace control) exposes a composite snapshot, the same mechanism used for the browser target, with unique data attributes or IDs on every element. The snapshot shows nesting, types, values, selection state, cursor position and focus.

**The existing mechanism.** The composite snapshot is built by `src/snapshot/` from the page readings (`src/driver/capture.ts` in the page, or DevTools' DOMSnapshot through `src/driver-browser/domsnap.ts`). For a browser session, `snap` (`src/agent/ops.ts`) returns a compact outline. Saved snapshots are queried with the existing reads: `snapshot.outline` (compact outline), `snapshot.query` (CSS, XPath, `role=`, `text=`, ref or an element description), `select`, `snapshot.node`, `snapshot.at`, `snapshot.focus` (a mini composite of one element or region) and `snap.diff`. The search core (`src/search/`: `find`, `narrow`, `exact`) searches composite snapshots as the universal form. Nothing in the Workbench window, the dashboard or the ledger is snapshotted this way today; an agent reads the Workbench through `wb.state` and the other `wb.*` reads.

**Requirements.**

1. **Every surface:** the Workbench GUI (including its canvas, panels, menus, popups that remain, pills and their magnifiers, and the open editor), the dashboard, the ledger and any other workspace control.
2. **Unique data attributes or IDs on every element**, so a query can name any element.
3. **Content:** nesting, types, values, selection state, cursor position and focus. Cursor position and the focused element are included if they aren't already.
4. **No new query tools:** the existing composite snapshot tooling is reused to query the surfaces' snapshots.
5. **Compact:** only the tagged structure and values, no visual rendering, so it doesn't drain context or tokens.
6. **Goal:** the controlling agent (Grok, Claude or Codex) reads the workspace logically by querying the snapshot instead of taking expensive screenshots through Grok Bot tools.

**Relation to `wb.state` and the agent gaps.** `wb.state` reports the open file, view, selection and layout, but today it can't see popups, pills or the open editor. The composite snapshot of the Workbench window gives the agent those. The agent-control gaps G1 to G9 (8.2) are about acting and reading view state (open menus, dialogs, the master block, "Follow the agent", adding blocks, `defs.tree`, `wb.blocks`); the snapshot lets the agent see the result of each, but it does not replace the ops those gaps need (principle 9).

**Success criterion.** An agent can do the tour of the Workbench, or an edit, using only snapshot reads (no screenshots).

**Size and performance budget.** Baseline from `docs/review/gui-test-2026-12-14.md` (TPHS, Chrome): `wb.state` median 6 ms, 501 to 502 B with nothing open and 3.5 to 3.6 KB with tabs and rows. The snapshot of a surface should stay in the same compact range where it can; the budget itself is not set here (Q32). It supports change-only reads where `snap --since` already does.

**Ops.** Whether a surface's snapshot is reached by `snap` with a surface target, by a `wb.*` read, or by saving it for the `snapshot.*` reads is a build choice that reuses the existing tooling (no new query tools). The build checks `ops` first and names any gap.

## 9. Human collaboration (HCR): what must keep working, and where it lives

The **Human Collaboration Regression** (`docs/regression/hcr.md`; its chats, questions, placements, pointing, recording, shared control and Workbench-driving tests; the attended Windows part in `docs/regression/attended.md`; automated cover in `src/workbench/*.e2e.ts` such as `channel`, `workbench`, `overlay`, `panel36`, `tools37`, `gui38`) proves that a person and an agent can work in the same Workbench and page. **Dan's rule (t214u): the AI agent keeps direct control of the Workbench GUI: it can drive it, chat in it, lock the person out (shared control), and collaborate with them.** The redesign must keep every HCR scenario passing, and **no HCR or e2e test is weakened, skipped or deleted** (AGENTS.md, standing rules).

### 9.1 Two surfaces, one stays as it is

- The **in-page overlay** (`src/workbench/overlay.ts`: the panel on the page under test, banner and "Take control" `#pb-take`, shield, placements, pointing, walkthroughs, magnifier, pretend cursor) is **not touched** by this plan. HCR 04, 07 to 23, 26 to 29, 31 to 34, 41 to 48 are page-side and stay as they are. Nothing in this plan changes what the overlay injects, what snapshots leave out, or how input is marked as the agent's or the person's.
- The **Workbench window** is what is reorganized: its Chat, its control status and buttons, the agent-driven views (`wb.*`), the settings, the categories and data lists, the palette and references.

### 9.2 Where each HCR capability lives in the new layout

| HCR capability (tests) | Today in the Workbench window | In the new layout | Backing ops (unchanged unless marked) |
| --- | --- | --- | --- |
| **Agent chat** (07, 08, 09, 52) | right panel, bottom: `#chat`, `#questions`, `#chat-text`, `#chat-send`; chat window `chat.html` | **Chat panel** (4.7), same element ids kept; unread count on its rail icon and a dot when a question waits; the window pop-out and `chat.dock` unchanged | `chat.send\|wait\|read\|open\|dock\|share\|person\|answer\|seen`, `events.wait` |
| **Questions from the agent** (11 to 14) | question cards in `#questions` | cards stay in the Chat panel; a collapsed Chat shows a pinned "1 question waiting" chip in the top bar and the status line so no question is missed | `ask`, `chat.questions` |
| **Lock indicator and lock-out** (28, 29, 30, W07) | right panel Control section: `#control` ("agent drives" / "person drives" / "nobody drives"), `#take`, `#release` | **Control chip in the top bar, always visible** ("Agent drives", "You drive", "Nobody"), with Take and Release in its menu; the same `#control`, `#take`, `#release` ids kept; the Inspector's Control tab keeps the detail and the person's "Take control" | `control.take\|release\|status` (the page shield and banner `#pb-take` are overlay-side, untouched) |
| **Agent-driven focus and selection** (49, 50, 51, 52) | `wb.open`, `wb.view`, `wb.select` (flash), `wb.dashboard`, `wb.query`, `wb.state` | same ops; the canvas toolbar's view switch is what `wb.view` drives; a selected block flashes as today; `wb.dashboard` still opens the dashboard **beside the blocks** (a side panel of the Canvas) with ↗ to its own tab; `wb.query` opens the query builder from View; **additive** extensions: pointers for definitions and data, panel and Explorer state in `wb.state` | `wb.*` |
| **Collaboration cues** (agent activity, who has the floor) | one status line ("Agent: view code") | status line keeps it; plus a transient "Agent is driving" cue on the panel it acts in, the target row or block flashed (`wb.select` style, motion-reduced aware), a polite live-region announcement, and the control chip; the Explorer reveals and flashes the node an agent opens | `wb.done` reports completion as today |
| **Pointing and palette** (22, 46, 48) | right panel Palette section | **Inspector ▸ Palette and References**; clicking an entry still fills the selected step's first row | `point`, `palette.list\|add\|clear` |
| **Record and insert** (24, 25, 27) | right panel Record | **Inspector ▸ Control and Record** (`#rec`, `#insert` kept) | `record.start\|stop\|list` |
| **Try a step, session, snapshot, editor on page** | right panel top | **Inspector ▸ Page** | `session.*`, `step`, `snap`, `overlay.inject` |
| **Settings and categories edited by the person** (54, 56) | Settings dialog; Categories and Data lists | master frame and block settings groups; Definitions ▸ Element types; Data mode (6, 4.3, 4.4) | `settings.set`, `launch.set`, `categories.*`, `data.set` |
| **Watching what the person does** (57) | none in the GUI | unchanged (CLI/MCP) | `watch --human` |
| **Human mode** (01, 06, 30) | n/a | every new `wb.*` op keeps the `human` input tag; the human MCP server lists them | surface filter |
| **Windows desktop guide from the floating chat** (W04, W05, W06) | chat window | unchanged | `chat.*`, `guide.mode` |
| **Shared block selection** (Dan's direction, t219u) | `wb.select` selects and flashes one block; `wb.state` reports `selected` and `picked` | selection drawn on the canvas and listed in the status line and Block info; the agent reads and sets it; agent and person changes are cued | `wb.select`, `wb.state` (⊕ one block; ✚ set and read the whole selection, ✚ `wb.highlight`) |
| **Run controls on a block** (t219u) | Run test, pause bar, "Pause here" | play, pause and stop on hover of a highlighted or selected block | `test`, `pause.state`, `pause.resume` (⊕; ✚ scopes and pause or stop outside a breakpoint) |
| **Placements, question cards and pointing in the Workbench window** (t219u) | only on the page under test (`overlay.ts`) | the same tools in the Workbench window, on blocks and controls (9.5) | `guide.*`, `ask`, `point`, `demo` (⊕ page; ✚ Workbench target) |
| **Chat moved and anchored** (t219u) | Chat panel docked bottom-right; popped out with `chat.open` | dragged, resized, moved anywhere, anchored near what it refers to (4.7) | `wb.layout` (⊕; ✚ position and anchor) |
| **Tutorials and scratch area** (Dan's direction, t220u) | none | Help entry for the built-in tutorial; a mini tutorial on every block; the scratch area as its own tab or place, marked as not saved | ✚ `tutorial.*`, `scratch.*` |

### 9.3 Agent control of the new GUI

- **Drive.** Every new view (4.2 to 4.7, 6) has a `wb.*` op (8.2). The agent can open a test, a data property or a definition by pointer, switch Explorer mode, search, collapse or size a panel, switch theme, and read all of it back.
- **Chat.** The Chat panel is first-class and always reachable (rail icon, Alt+4, `wb.layout`). The agent can write to it, ask questions, and read the person's answers whether it is collapsed or not.
- **Lock out.** Shared control keeps its meaning exactly: the agent takes control (`control.take`), the page shield holds the person's input on the page under test, and the control chip shows it. *Flagged (Q8; A48 left it as today, page only):* today control covers the page session and the input to it, not the Workbench window's own editing. If Dan wants "lock out humans" to also freeze editing in the Workbench window (canvas, trees), that is a **new capability** (a scope on `control.take` plus a visible read-only state), not something this plan assumes. Dan's t219u asks for the page's overlay tools inside the Workbench window (9.5); the page's shield and banner are among the overlay's parts, so that direction bears on Q8, and the plan does not decide it.
- **Pace (Dan, agent-driven tour).** When an agent drives the Workbench to show it to a person, it goes one step at a time and waits for the person after each step.
- **Collaborate.** The agent never silently overrides the person's work in the window. If the person has unsaved edits in the tab an agent op would replace, the agent's `wb.open` opens a **new tab** instead and says so in its reply; dialogs the person opened are not closed by an agent op; the agent's navigation flashes and announces itself (cues above); the person can say "follow the agent" (the tab and tree follow agent navigation) or not (the agent's opens are shown as tab badges only). A person's explicit act always wins over an agent's view op.
- **No GUI-only decisions an agent cannot make.** The first-edit dialog (section 5) and the "edit the original" warning are *views of op arguments*: an agent chooses `copy` (the default) or `--original` with the returned usage count directly; nothing waits on a click only a human can make.

### 9.4 Keeping the HCR and e2e tests passing through the redesign

1. **Selector migration table (first thing each phase does).** Many e2e tests reach controls by id. Today these ids appear in tests: `#settings` (`settings44.e2e.ts`), `#master` (`ui2026.e2e.ts`), `#profiles` (`profiles.e2e.ts`), `#project` (`projectview.e2e.ts`), `#cat` (`categories46.e2e.ts`, `profileview.e2e.ts`), `#save` (many), `#run`, `#log`, `#mode-…` (`picture.e2e.ts`), `#side` (`markers.e2e.ts`), `#chat-text` and `#chat-send` (`browserui.e2e.ts`). The plan **keeps the id on any element that survives** (`#save`, `#run`, `#log`, `#mode-steps`, `#take`, `#release`, `#control`, `#chat-text`, `#chat-send`, `#rec`, `#insert`…). Where a control is replaced (the settings, master and profiles dialogs; the Categories and Data lists; the Project view), the phase adds the new UI and a **new test with the same assertions** (same files changed, same values read) *before* the old UI is removed. The old dialog and its test stay in place until the new test passes (the **parity gate**); only then are the old test's locators updated or the test moved, never its assertions. **Dan's cleanup direction (t224u):** the replacement and the removal of the old path happen in the same phase, so the gate is a check inside that phase (the new test with the same assertions passes, then the old path and its locators go in the same phase), not a reason to keep an old dialog reachable after its replacement works. Assertions are never weakened.
2. **HCR text.** Steps that name the old layout are updated to the new location in the same commit as the phase, with the **same pass criteria**: 54 (Settings: now the master frame and a block's settings groups; also note the step names `playblocks.settings.yaml`, which `plan.md` already replaced with `pb_settings/master.ts`), 56 (Categories and Data: Definitions ▸ Element types, and Data mode's tree editor instead of "data as blocks"; the criterion "the data file changes only in that cell, comments and spacing unchanged" stays), 55 (blocks are found in the block menu by search), 49 to 52 (unchanged ops). Each change is listed in the phase's report.
3. **Run.** Per AGENTS.md and `hcr.md`: the full HCR runs only when Dan asks. Each phase runs, targeted and on Windows and Chrome only, the e2e files its change touches plus the single HCR tests it may affect and records why (W2: 49, 50, 55; W3 and W4: 56; W5: 54; W6, W7: 56; W9: 07, 11, 28, 29, 41 to 44, 52). No full regression (it is on hold, Dan 2026-12-14).
4. **New HCR cases (proposals), added when built:** PB-HCR-59 the agent arranges the window (`wb.layout`: collapse, resize, reload, layout restored); PB-HCR-60 the control chip follows `control.take|release` within a second and survives a collapsed Inspector; PB-HCR-61 the agent opens a definition node while the person has unsaved edits (new tab, nothing lost); PB-HCR-62 a question waits while Chat is collapsed (chip shown, answer returns to the agent); PB-HCR-63 the agent's search and its scopes are visible and readable (`wb.search`, `wb.state`); PB-HCR-64 first-edit dialog and its op equivalent give the same result (copy default; original needs the explicit argument).

### 9.5 The page's collaboration tools inside the Workbench window (Dan's direction, t219u)

**Requirement.** The same overlay and HTML-injected component tools used for collaborating on regular DOM pages are available inside the Workbench GUI itself: highlights, labels, arrows, spotlights, badges, comments, checklists and the pretend cursor (`guide.place`, `guide.clear`, `guide.list`, `guide.catalog`), walkthroughs (`guide.walkthrough`), question cards (`ask`), pointing (`point`), demonstrations (`demo`), and the chat.

**What exists today.** These tools draw in the overlay that `overlay.ts` puts into the session's page (and, on a desktop app, the chat window). They aim at page elements by a step's description (`target`). The Workbench window itself is driven by the `wb.*` ops and shows agent cues (A53), but it has no placements, question cards drawn next to a control, or pointing.

**What the plan asks for (thin overlay).**

1. The tools keep their ops, their names and their behaviour; the only addition is a **target that names something in the Workbench window**: a block (by the same text or `#n` as `wb.select`, or a selection), an Explorer or Definitions node (by pointer), or a control (by its command id). A call with no target kind stays as today, aimed at the page.
2. The drawing in the Workbench window uses the same placement kinds and the same catalogue (`guide.catalog`), so an agent learns one set of tools. Where a placement in the Workbench cannot be drawn (a collapsed panel, a closed tab), the reply says so, as page placements report a lost or hidden target.
3. Placements in the Workbench window never change the test, the spec or the selection's meaning, and are cleared by `guide.clear`. They are not saved anywhere in the project (principle 17).
4. Nothing about the page overlay changes: HCR 04, 07 to 23 and 41 to 48 stay as they are, and the Workbench window's placements stay out of page snapshots because they are not on the page.

**Relation to the lock-out question (Q8).** The page's overlay also carries the shared-control shield and the "Take control" banner. If the overlay tools come into the Workbench window, a shield for the Workbench window becomes possible, which is the capability Q8 asks about. Whether it is wanted, and who may take control of the Workbench window, is Dan's call; A48 left lock-out as the page only. The plan flags this and does not decide it.

**Agent control.** With these tools the agent can point at, label and walk a person through the Workbench window itself, ask a question next to a control, and see the person's answer through `events.wait`, the same way it does on a page. The person can point at a block for the agent (`point` with a Workbench target).

### 9.6 New HCR cases for Dan's direction (proposals, numbered after the highest existing: 64)

- **PB-HCR-65 Block selection persists (P, A).** P selects a block, clicks into the Explorer, then the chat, then outside the browser window, and returns. Pass: the block stays drawn as selected each time; `wb.state` still reports it.
- **PB-HCR-66 Multi-select, shared and set by the agent (P, A).** P clicks one block, Shift+clicks another, Ctrl+clicks a third. A reads `wb.state`. A sets a selection and highlights blocks. P changes the selection. Pass: the range and the toggles are as in 4.5.1; A's read matches what P sees; P sees A's selection and highlight, with the "by agent" label; A learns of P's change through `events.wait` or `wb.state`. Pass also: Shift+click is a range and Ctrl+click a toggle (Dan, t222u); there is one shared selection, so `wb.state` shows the same set for `picked` and the selection; every selected block is clearly highlighted at equal strength, the most recent block or anchor is distinguishable, and an agent-set highlight looks different from the person's selection (P15).
- **PB-HCR-67 Run controls on a block (P, A).** P hovers a selected block: play, pause and stop appear. P plays from that block, pauses, resumes, stops. A does the same through the ops. Pass: the run starts at that block or runs the selection as Q19 decides; pause and stop behave as the pause bar does; the agent's calls give the same result.
- **PB-HCR-68 Overlay tools in the Workbench window (A, P).** A places a highlight and a label on a block, a question card next to a control, and asks P to point at a block. Pass: P sees each on the Workbench window; the answer and the pointed block reach A; the page under test is unchanged; page-side placements still work.
- **PB-HCR-69 The chat moved and anchored (P, A).** P drags and resizes the chat, anchors it near a block, scrolls the canvas, reloads. A moves or anchors it through the op. Pass: the chat keeps its place and size after reload, follows the anchor, stays reachable, and chat, questions and ids work as in 07, 11 and 62.
- **PB-HCR-70 Lock-out and the Workbench window (A, P).** Only if Dan decides Q8 and Q20: the agent's control covers the Workbench window. Pass: to be written from his decision.
- **PB-HCR-71 The built-in tutorial without an agent (P).** P starts the built-in tutorial and follows it to a single click step. Pass: each step is shown and checked without any agent call; the project's tests are unchanged (`git status` clean).
- **PB-HCR-72 An agent triggers a predefined tutorial (A, P).** A runs `tutorial.list`, then `tutorial.start` for the built-in tutorial and for one block's mini tutorial; P follows them. A tries to change a tutorial's content. Pass: the tutorials run as predefined; `tutorial.state` shows the step P is on; there is no op that lets A write a tutorial.
- **PB-HCR-73 The scratch work area (P, A).** P opens the scratch area, builds and runs a click step, reloads; A reads `scratch.state`. Pass: the area is separate from project tests, nothing is saved into the project, and A's read matches what P sees.

### 9.7 Finding: the old settings file name

On current `main`, `src/steps/master.ts` saves the master block as `pb_settings/master.ts`, and `docs/plan.md` (line 708) says `playblocks.settings.yaml` goes away. Two places still name the old file: HCR 54's pass criterion in `docs/regression/hcr.md` ("`playblocks.settings.yaml` holds the pause") and step 3 of the test brief `docs/review/grok-gui-test-2026-12-14.md` ("`playblocks.settings.yaml` must change the same way the dialog changes it"). This plan does not change those files; the finding is for their owners.

### 9.8 Agent-control gaps from the agent-driven tour

The gaps G1 to G9 in 8.2 are gaps against Dan's rule that the agent keeps direct control of the Workbench GUI (t214u): each is something the person can do or see in the window that the agent cannot do or read through an op. They belong to the phases that own the part: G1 and G2 to W1 (commands) and W3 (search); G3 to W5 (master block); G4 to the phases that retire or keep each dialog (5.1); G5 to W9 (follow the agent); G6 to W2, W6 and W14 (scratch tab); G7 to W6 (`defs.tree`); G8 to W2 (`wb.blocks`); G9 to W4 (Data mode), after a re-check. A proposed new HCR case:

- **PB-HCR-74 The agent shows the window to the person (A, P).** A opens a menu and holds it open, shows the command list through the search box, opens and collapses the master block in the main workspace, toggles "Follow the agent", opens an element type's editor from Definitions, and closes a dialog that is still there. Pass: each is done by an op, P sees it, and `wb.state` reports it; A goes one step at a time and waits for P after each.

## 10. Phased implementation

Every phase: Windows and Chrome only, targeted tests only (no full regression), documents rewritten in place, a `CHANGELOG.md` line, the board rules (claim, small commits, fetch and rebase, never force-push), a gap row for anything not built, and the HCR selector migration and parity check of 9.4. **Cleanup (Dan, t224u):** each phase retires, in the same phase, every old path and dialog that its replacement makes redundant, and updates their tests together with the feature, never weakened; there is no separate later step that retires dialogs. Code goes in new files under `src/workbench/site/` and `src/workbench/` (the `app.js` of 4,946 lines is split as areas are touched: layout, commands, explorer, search, definitions, frames, theme), keeping each module replaceable (principle 1).

**W0. Fixes and bookkeeping**
- Features: fix P7 (References de-duplicated from the model's strings); rename "Specs" to "Tests" in the list heading and short names; fold imports and plumbing into a header row (built; superseded by Dan's decision m30 and retired in W2); plain-language names and tooltips for `pb_pill`, `pb_pos`, `pb_reach`; add the gap rows of 2.2 to `docs/review/gaps.md`.
- Ops: none new. Docs: `guide/workbench.md` wording. Tests: unit test for the references walk (`app.js` logic moved to a testable module), `spec.test.ts` keeps byte-for-byte save of an untouched file with the header folded, e2e for "no duplicate references" on `7-page-as-data`.
- HCR: 49, 56 smoke.

**W1. Shell: panels, top bar, commands, themes, accessibility baseline**
- Features: the four panels with splitters (resize, collapse, remember, reset), top bar menus, control chip, status line, command registry and palette, light and dark themes, tokens, keyboard map, small-width behaviour, ARIA roles for the shell.
- Ops: `wb.layout`, `wb.command`, extended `wb.state` (layout part); parity test for the command registry. Docs: `guide/workbench.md`, `src/workbench/README.md`. Tests: unit (layout state, commands), e2e `shell.e2e.ts` (drag, collapse, reload restores, keyboard, theme), selector-migration check.
- HCR: 07, 11, 28, 29, 49, 50, 52; new 59, 60.

**W2. Canvas and block menu**
- Features: tabs with dirty dots and guards, the canvas toolbar (view switch, log selectors), the categorized block menu with search and recents (derived from the grammar model and block registry), context toolbar. **Dan's decision m30:** the canvas shows only test steps; retire the folded file-header row in W2 (cleanup rule, t224u), with imports, boilerplate and file headers handled invisibly and saved back unchanged, and the code reachable through the Code view or Files. Also plain-language names and labels for the canvas tabs (P17), and the `wb.blocks` search fix (G8).
- **Pill editor as a magnifier (Dan's direction, voice, about 3:40 PM MST; 5.2):** clicking a value pill enlarges it in place on the canvas to show the kind dropdown and the value field, with no dialog and no OK or Cancel; edits are in place and Ctrl+Z undoes them; simple values may thicken the step in place, complex values get the enlarged pill view; no "Kind" or "Value" labels and no duplicated "Value". Retire the popup `#pill-dialog` in W2 (cleanup rule, t224u).
- Tests for the pill editor: e2e that clicks the pill "people" in `9-tables-and-rows.spec.ts`, checks that the pill enlarges in place and shows its contents, that no dialog opens (`#pill-dialog` is not shown) and that there are no OK or Cancel buttons; edits the value and checks Ctrl+Z undoes it; checks that no visible "Kind" or "Value" label sits on the dropdown or the input; the pill's saved text is unchanged when nothing is edited.
- Ops: `wb.blocks` (read), fixed to match words in the step text (G8); an op that adds a block from the window (G6, ✚). Tests: e2e (menu, search, add block, view switch, `wb.view` still drives it); e2e that no header row or import block is on the canvas and that an untouched file saves byte for byte (`spec.test.ts` assertions carried over, never weakened); Code view still shows the imports.
- HCR: 49, 50, 51, 55.

**W3. Explorer (Tests and flows, Files) and search**
- Features: Explorer with modes 1 and 3, virtualized lazy trees, used-by, suites, `project.search` with scope checkboxes and `tag:` / `key:` syntax, results list, quick open.
- Ops: `wb.explorer`, `wb.search`, `project.search`, `project.files --at`, a flows used-by read. Tests: unit (search adapters, quoting, syntax), e2e (open from results, scopes), performance budget test on the generated fixture.
- HCR: 49, 56; new 63.

**W4. Data mode and the data tree editor**
- Features: the Data tree (names without suffixes, colour plus icon, hover path), the tree editor in place of the Data dialog, table view, locked-by-default, rename everywhere, copy reference, used-by.
- Ops: verify every edit is reachable by existing data ops; add any missing (✚ listed in 8.2). Tests: `data48.e2e.ts`'s assertions carried to the tree (cell edit keeps comments and spacing byte for byte; a copy cannot keep `$key`), unit for tree-to-patch.
- Cleanup (t224u): the Data dialog (`#data-dialog`) is retired in W4, with `data48.e2e.ts`'s assertions carried to the tree.
- HCR: 56 (updated text).

**W5. The master block frames the editor**
- **Dan's decision (t223u, 3:03 PM MST):** the master block is in the main canvas workspace, like any other block; not a modal and not a separate mini-editor. W5 therefore moves the master block out of its own workspace (`frame.js`) and out of the master dialog, and retires both as ways to reach it (P16). **Dan's answer to Q25 (t224u, 3:07 PM MST): yes.** The master dialog and the separate master workspace are removed as soon as the master block works in the main workspace, in W5 itself; their tests are updated together with the feature, never weakened.
- Features: the frame chain (master, launch, test or flow, blocks, steps), slim and open states, settings groups as blocks with change markers and inherited reference rows (Set here, Pin), the Playwright slot, hooks and conditions, per-block settings in place; retire the settings and master dialogs, the separate master workspace and the launch part of Profiles in W5 (t224u).
- Ops: `wb.open` with a master pointer (additive); the same block ops as other blocks for selecting and editing it (t223u). Docs: `design.md` is updated only if Dan locks anything new; the gap rows are closed, and P16 is closed when the master block is in the main workspace. Tests: e2e that the master block is in the main canvas workspace (one Blockly workspace holds it and the test), that no dialog or separate workspace opens it, and that an agent reaches it through `wb.open` and `wb.select`;  e2e carrying `settings44` and `ui2026` assertions; unit that synthetic frames are never serialized and that an untouched spec saves byte for byte.
- HCR: 54 (updated text), 49.

**W6. Definitions tree and profile nodes**
- Features: the Definitions mode, `defs.tree`, provenance marks, filters, profile node opening as the nested frame chain (4.4), inherited entries as greyed reference blocks, first-edit dialog and its op guard, `defs.usage`, copy to the current profile, reset, delete, conditional, re-point; view-only grammar and word groups; retire the profile effective-view dialog in W6 (t224u).
- Tests: e2e carrying `profileview.e2e.ts` and `profiles.e2e.ts` assertions; unit for the guard (copy default; original needs the argument; counts).
- HCR: 56, 61, 64.

**W7. Leaf editors in Blockly, for what has storage**
- Features: definition-map blocks for element types (with variants), value types (with formats), verbs, shortcuts, programs, icons, services, causes, secret fields, own steps, attention rules; the Try box; retire the type dialog, the Categories list and query dialog's definition role, the builder dialog and the Project view's value-type panel in W7 (t224u).
- Tests: carry `categories46`, `projectview`, `builder` assertions; unit for round trips (open, change nothing, save: file unchanged).
- HCR: 56.

**W8. The remaining word kinds (blocked on Q6)**
- Features: states, comparison words and adverbs, relations, quantifiers, positions, other grammar words and tags become editable at the leaf, in whatever plain-file storage Dan and the build lock; until then they stay view-only.
- Tests: round trips per kind; the grammar proof (`npm run backbone`) unchanged.

**W9. Inspector, Chat panel, polish and retirement**
- Features: Inspector tabs and the Definitions tab, the dedicated Chat panel with the question chip, agent-activity cues and follow-the-agent, remaining accessibility and performance budgets, check that no old dialog or path is left from earlier phases (each phase retired its own, t224u), the Project map (Q5), final selector cleanup.
- Tests: the accessibility checks (roles, focus order, contrast tokens), budgets, e2e for cues; the HCR cases 07, 11, 28, 29, 41 to 44, 52, 59 to 64.

**New phases for Dan's direction (t219u).** They come after the phases above; each starts with its ops, CLI, tests and `ops` entry, so the GUI part is never built before the op that backs it.

**W10. Block selection: persistent, multi-select, shared with agents**
- Features: the selection as the Workbench's own state (4.5.1); persists across focus changes, tab switches and re-renders; click, Shift+click range, Ctrl+click toggle; keyboard extension; drawn with a labelled style distinct from focus; picked blocks merged into the one shared selection (Dan, t222u); every selected block highlighted at equal strength, the most recent block or anchor distinguishable, and a distinct style for agent-set highlights (P15); count in the status line; Inspector Block info; "by agent" or "by you" label; events when the selection changes.
- Ops: extend `wb.state` (the selected blocks, who selected them); extend `wb.select` to a set or range, with add, toggle, clear and range (✚); `wb.highlight` (✚, proposed name) to flash blocks without changing the selection.
- Docs: `guide/workbench.md`, `src/workbench/README.md`, the style dictionary entry for the new selection style.
- Tests: unit for the selection model (range, toggle, persistence after focus loss, tab switch); e2e (click a block, click into the Explorer and into the chat, blur the window: selection still drawn; Shift+click range and Ctrl+click toggle; agent reads `wb.state`; agent sets and highlights). **Targeted test for P15:** select three or more blocks by Shift+click and by Ctrl+click, and check that each selected block carries the equal-strength selected style (computed outline or class on every selected block, not only the last), that the most recent block or anchor is marked as such, and that an agent-set highlight has its own style; check in both the light and the dark theme.
- Docs and tests of picked blocks: the build updates the picked-blocks wording in the docs, the tests and the HCR to the one shared selection, together with the feature; no test is weakened, and the old lock text in other documents is not edited by this plan.
- HCR: 49 (agent selects a block, still passes with one block), new 65 and 66.
- Settled: Dan decided Q16 (t222u, 3:02 PM MST): Ctrl+click toggles, Shift+click selects a range, and picked blocks merge into the one shared selection.

**W11. Run controls on a block**
- Features: play, pause and stop buttons on hover of a highlighted or selected block, and by keyboard; play runs from that block or runs the selection (Q19); pause and stop the run; the pause bar stays.
- Ops: `test` with a scope for a block or a selection (✚); `pause.resume` (continue, step, stop) at a breakpoint (⊕); pause and stop a running test outside a breakpoint (✚).
- Docs: `guide/workbench.md`, the agents' guide entry for running.
- Tests: unit for the command registry entries; e2e (hover shows the buttons; play from a block runs from there; pause and resume; stop) on a scratch project.
- **Execution trail (Dan, m35):** while a test runs, the currently executing block is highlighted, the previous block a little dimmer, and the one before that dimmer still (4.5.3). The trail is visually distinct from the selection highlight (a) and the agent-cue blink (b), which stays as it is.
- Ops for the trail: ✚ the current executing block and the two before it, readable by agents (`wb.state` or the run events).
- Targeted test for the trail: run a test of at least four steps and check that the executing block, the previous one and the one before carry the three fading trail styles in that order; pause at a breakpoint and check the trail stays; select a block and trigger an agent cue, and check the three kinds are drawn differently (computed style or class) in both the light and the dark theme.
- HCR: 55 (block menu and blocks, unchanged), new 67.

**W12. The page's collaboration tools in the Workbench window**
- Features: 9.5: placements, question cards, pointing, walkthroughs and demonstrations aimed at blocks, nodes and controls of the Workbench window; same catalogue and kinds; lost or hidden targets reported; cleared by `guide.clear`.
- Ops: a Workbench target on `guide.place`, `ask`, `point`, `demo`, `guide.walkthrough` (✚, additive), and a read of what is placed in the window (`guide.list` with the window, ✚).
- Docs: `guide/workbench.md`, `guide/tools.md`.
- Tests: e2e (place a highlight on a block and on a control; a card next to a control; the person answers; the reply reports a hidden target when the panel is collapsed); page-side overlay tests unchanged.
- HCR: 15, 16, 18, 22 (page side, unchanged), new 68 and 70.

**W13. The chat panel: moved, resized, anchored**
- Features: 4.7: drag by the title bar, resize, move anywhere in the Workbench, dock back, anchor near the block, node or control a message refers to, follow on scroll and zoom, unpin.
- Ops: `wb.layout` extended with the chat's position, floating or docked, and anchor (✚, additive); `chat.open` and `chat.dock` unchanged.
- Docs: `guide/workbench.md`.
- Tests: e2e (drag, resize, reload restores, anchor follows a scrolled block, ids kept); small-width behaviour (8.8).
- HCR: 07, 11, 62 (chat reachable wherever it is), new 69.

**W14. Tutorials and the scratch work area (Dan's direction, t220u)**
- Features: the built-in Workbench tutorial that starts with a single click step; a mini tutorial for every block; predefined tutorial data shipped with the package, running with no agent; an agent can start one; the scratch work area, separate from project tests and never saved into the project; self-explanatory names and labels, and the built-in tutorial walking through the canvas tabs and Explorer modes (P17); tours and tutorials go one step at a time and wait for the person (Dan). The file-header label (P13) is superseded by Dan's decision m30 and is not built.
- Ops: `tutorial.list`, `tutorial.start`, `tutorial.state`, `tutorial.next`, `tutorial.back`, `tutorial.stop`; `scratch.open`, `scratch.state`, `scratch.clear` (✚, proposed names). Tutorials that point at things in the Workbench window depend on W12.
- Docs: `guide/workbench.md`, `src/workbench/README.md`, a guide page for the tutorials.
- Tests: unit (tutorial data is valid, every block kind in the block catalogue `wb.blocks` has a mini tutorial, the scratch area writes nothing under the project); e2e (start the tutorial with no agent, walk to the first click step, open a block's mini tutorial, use the scratch area and check `git status` shows no change in the project, the tutorial names each canvas tab and Explorer mode).
- HCR: new 71, 72 and 73.

**W2 additions (Dan's direction, voice, about 3:48 PM MST).** W2 owns the canvas, so these go there:
- **Block info:** hover shows a short name and type tooltip; a click shows detailed info in the Inspector's Block info tab; retire the eye/info icon on blocks in W2 (cleanup rule, t224u), with its tests updated together, never weakened. Targeted test: hover a block and check the tooltip shows its short name and type; click it and check the Inspector shows its detailed info; check that no info icon remains on the blocks.
- **Query parts:** blocks and phrases or components inside a query can be selected one at a time but cannot be dragged away from their parent query. Targeted test: select each part of a query in turn (each is selected alone), then try to drag a part out of its query and check it stays in its parent query and the file is unchanged.
- **Removing parts of long queries in place (explore):** check the × on hover from the hold "+ adds, × takes away" (`docs/design.md` line 872) against the parts of long queries, and record what is left to explore (4.5.4). Targeted test: hover a part of a long query, click its ×, and check that only that part is removed and Ctrl+Z restores it.

**W15. A composite snapshot for every PlayBlocks surface (standing rule, Dan, voice, about 3:48 PM MST)**
- Features: 8.9: unique data attributes or IDs on every element of the Workbench GUI, the dashboard, the ledger and any other workspace control; a compact composite snapshot of each showing nesting, types, values, selection state, cursor position and focus; queried with the existing snapshot tooling, with no new query tools.
- Ops: reuse `snap`, `snap.diff` and the `snapshot.*` reads; the way to aim them at a surface is a build choice (8.9); any gap is named.
- Relation: closes the read side of what `wb.state` can't see today (popups, pills, the open editor) and lets an agent see the result of the G1 to G9 actions.
- Docs: `guide/workbench.md`, `src/workbench/README.md`, the agents' guide.
- Tests: unit (every element of each surface has a unique data attribute or id; the snapshot holds no visual rendering); targeted test on Windows and Chrome: open a test, a popup that remains, a pill magnifier and the Inspector, and check that the snapshot shows each, with the selection, the cursor position and the focused element; measure its time and size against the `wb.state` baseline (median 6 ms, 0.5 to 3.6 KB). **Success test:** an agent does the tour, or an edit, using only snapshot reads, with no screenshots.
- HCR: 49 to 52 (agent-driven views) still pass; the full HCR only when Dan asks.

## 11. Check against the guiding principles and locks (Dan, t214u)

Every proposal was read against AGENTS.md principles 1 to 24 and the locked batches it touches. **Tension** means a point that needs Dan, not a decision made here.

| # | Principle | Result |
| --- | --- | --- |
| 1 | Modular, decoupled | Consistent: new areas are separate modules over ops (8.2, 10); no GUI module reaches into Library internals. |
| 2 | Turnkey | Consistent: no new setup. Any new dependency (virtual list, Blockly keyboard plugin) must be vendored and MIT, Apache-2.0, BSD or ISC. |
| 3, 4, 17 | Finished tests never need the Workbench; the Workbench only produces finished tests; it is never required | Consistent: layout and prefs stay in the browser (8.8); frame edits write ordinary files; the folded file header is a view of unchanged text. |
| 5, 6, 19 | Human mode, full access, tiers | Consistent: new `wb.*` ops keep the `human` input tag so human-mode agents keep collaboration (HCR 01, 06, 30); no op widens a tier. |
| 7, 8 | Composite optional; pickleball concept only | Not touched. |
| 9 | CLI first; GUI thin | The plan's core requirement (8.2). **Gaps** (✚ rows) are named, none is built GUI-first. |
| 10 | Agent efficiency | Lazy, paged trees; small replies; the `ops` index and MCP default list barely change (8.2). |
| 11, 12 | One linked record; plain runs independent | Not touched. |
| 13 | Plain files are the truth; reference by key | Consistent: the data tree shows key paths and hover shows the file path as display only; no type labels invented; saving patches text. |
| 14 | Blocks for everything practical (data included) | **Tension (Q2):** Dan's t213u makes data files the one non-Blockly editor (a tree). Principle 14 lists data among the things viewable and editable as blocks. The plan follows Dan's newer instruction and keeps `docs/design.md`'s "text editor stays the main view" spirit; AGENTS.md's wording needs his change. Text the blocks cannot represent stays a read-only code block. |
| 15, 16 | Clean tests; decoupled entities | Not touched. |
| 18 | One block all the way down; one inheritance | Realized by section 6 (the plan closes the gap). Profiles nest in the same frame structure. Question Q11 asks where profile frames sit relative to the master frame. |
| 20 | Built-ins are references; editing makes a copy | **Tension (Q1):** Dan's t210u offers "Edit the original". For project-level originals this is not a built-in edit. For definitions shipped in the package it contradicts "editing never changes the original" and cannot write to the installed package. The plan **disables** it for shipped built-ins and enables it, behind the firm warning, only for definitions a project profile owns. Copy goes only to the current profile (t211u); history and version stamps kept as principle 20 asks. |
| 21 | Cores take generic inputs | Consistent: search is a thin adapter over `src/search-core`. |
| 22 | Everything definable; a default is only a default | **Tension (Q3):** the grammar law (batch 32: categories, subcategories, coupling rules) is fixed and not overridable, so "edit all aspects" cannot include it; the GUI shows it read-only. Core words (`every`, `any`, `no`, `ensure`, `verify`) get the extra warning. Keyboard shortcuts and menus are defined in one overridable table. |
| 23 | Nothing resolves until needed | Consistent: trees load lazily; previews parse without resolving; "Try" is an explicit action. |
| 24 | The grammar is the logic | Consistent only if the block menu and the verb groups are derived from the grammar model (8.2 note), not hand-listed. Definitions editing uses the same connection checks as step blocks. |

**Locks and holds that the plan touches.**

- `docs/plan.md` 708 to 714 and `design.md` 418 (master block, launch block, no exceptions, grouped settings): implemented by section 6; the plan records today's non-conformance as gaps (2.2).
- Batch 11 (effective view with copy, delete, conditional, re-point): kept and moved into the tree (4.4, 5).
- Batch 32 and 33 (menu tree, tags, "builds on" dropped, variants as the contract, grammar law fixed): followed. Nothing in the plan shows "builds on". **Tension (Q7):** batch 32 says the toolbox "never hides anything" (it greys what cannot attach); a search box that narrows the menu hides things by the person's request. The plan proposes: search only filters when text is typed, and categories never drop blocks that are valid at the selection.
- The Project view (**held**, Dan 2026-12-12 03:24, "an editor for everything, first version"): its lanes are superseded by the Definitions tree and Explorer; the plan keeps the map as View ▸ Project map until parity (Q5).
- `plan.md` "no `.selectors.yaml` file type" (locked, 14:50, named selectors): the code still stores element types in `*.selectors.yaml`. The GUI reads and writes through ops and does not depend on the file name, so a storage change needs no GUI change.
- The guiding rule "nothing locked is left unbuilt silently": the gap rows of 2.2 and the ✚ ops of 8.2 become `gaps.md` rows.
- HCR rule (9): no test weakened, skipped or deleted.

**Dan's direction t219u, checked against the principles and locks.**

| Item (t219u) | Result |
| --- | --- |
| Persistent selection, multi-select | **Was a conflict with a lock; resolved by Dan (t222u, 3:02 PM MST).** Picked blocks (Dan, voice, 2026-12-04 17:10, locked then) used **Shift+click** to pick or unpick several blocks, and agents see them in `wb.state` (`picked`). Dan has now changed it: **Ctrl+click** toggles individual blocks and **Shift+click** selects a range, and picked blocks and the selection merge into **one shared selection**, which agents still see in `wb.state`. The build updates the picked-blocks docs, tests and HCR wording to match, tests changed only together with the feature and never weakened; the old lock text in other docs is left as it is. |
| Shared selection visible to agents | Principle 9: the selection must be readable and settable by ops (8.2, gaps named). Principle 10: `wb.state` stays small; the selection list is short. Consistent if the gaps are filled. |
| Run controls on a block | Consistent with the locked breakpoints ("Pause here", 2026-12-03) and the pause bar; the buttons are the same commands. Principle 19: a run's tier is unchanged. No conflict found. Gaps in 8.2. |
| Overlay tools in the Workbench window | Principle 9: needs ops with a Workbench target (gaps named). Principle 17: placements are never saved. Principles 5, 6 and 19: the collaboration ops are tagged `human`, so a human-mode agent keeps them. **Bears on Q8** (lock-out scope), see 9.5; not decided here. HCR page-side tests must keep passing (9.1). |
| Chat moved, resized, anchored | Principle 17: place and anchor are browser state, never in the project. HCR 07 to 14 and 62 must keep passing wherever the chat sits. No conflict found. |

**Dan's decision t223u (master block in the main Blockly editor), checked against the principles and locks.**

| Item (t223u) | Result |
| --- | --- |
| The master block is not a popup or dialog; it is edited in the main Blockly editor like any other block | **Reinforces the locked design:** the master block is the outermost block, framing the whole editor, with every test nested inside it (`docs/plan.md` 714; principle 18, one block all the way down; principle 14, blocks for everything practical). Consistent with t213u. |
| Current separate workspace and dialog | Gaps against the decision (P16). |
| **Tension with A52** | A52 (build call, 1:50 PM MST) kept the old dialogs, the master dialog among them, until the new frame reaches parity. Dan's t223u says the master block must not open as a popup or dialog, and his answer to Q25 (t224u) is yes: the master dialog and the separate master workspace are removed as soon as the master block works in the main workspace. Resolved by Dan. |
| Agents | Principle 9: agents edit the master block through the same block ops as any other block (8.2 row). |

**Dan's cleanup and one-editing-model direction t224u, checked against the principles and locks.**

| Item (t224u) | Result |
| --- | --- |
| One consistent editing model, no one-off popups | Consistent with principle 14 (blocks for everything practical) and principle 18 (one block all the way down); it generalises t223u. |
| Every change cleans up what it replaces, in the same phase | Consistent with the rule that docs describe only the current design. Tests of a retired path are updated with the feature and never weakened (standing rule). |
| Parity gate (9.4) and A52 | Tension noted above, resolved for the master block by Q25. For the other dialogs the plan now says each phase retires its own (5.1). |
| First-edit and edit-original confirmations | Dan asked for these himself (t210u, t211u). Whether t224u covers confirmations is not decided (Q27). |
| Data dialog versus the data tree editor | The data tree is the one non-Blockly editor (t213u); retiring the dialog is consistent. |
| Field editors inside blocks (pill, table, phrase) | Q9 is still open. |

**Dan's pill editor magnifier direction (voice, about 3:40 PM MST), checked against the principles and locks.**

| Item | Result |
| --- | --- |
| Remove labels and the duplicated "value" | No conflict found. Visible labels removed; screen-reader names stay (8.6). |
| The pill editor is a magnifier: enlarged in place, no dialog, no commit, Ctrl+Z | **Fits t223u and t224u:** no popup and no mini editor; editing stays in the main workspace, in place, like other block edits. It also fits principle 14 (Blockly in the main editor). |
| Retire the popup `#pill-dialog` in W2 | Cleanup rule (t224u): retired in the same phase as its replacement, tests updated together, never weakened. |

**Dan's direction (voice, about 3:48 PM MST), checked against the principles and locks.**

| Item | Result |
| --- | --- |
| Composite snapshot for every surface | Principle 7: composite snapshots are shared but optional for tests; the rule makes them available for the surfaces, and does not make a test depend on them. Principle 9 and thin overlay (t214u): the snapshot is a read of the window through the existing tooling, so an agent can read what it drives. Principle 10: compact, no visual rendering. Principle 13: the snapshot is a view, not a source of truth. |
| Principles 22 to 24 | Principle 22 (everything is definable): the snapshot reports what the surface shows, and definitions stay a separate layer that matches against it (`design.md`, "The composite records only what sources report"). Principle 23 (lazy): a snapshot is taken when asked. Principle 24 (the grammar is the logic): types and values in the snapshot come from the grammar model and block registry, not a second list. No conflict found. |
| Lock-out and human mode | Principle 5 and the lock "in human mode, what is not shown is not there": a snapshot of the Workbench for a human-mode agent should follow the same rule for what a person can see. Flagged for the build to check; not resolved here. |
| Size and performance | Budget flagged: baseline `wb.state` median 6 ms, 0.5 to 3.6 KB (`docs/review/gui-test-2026-12-14.md`); budget not set (Q32). |
| Block info replaces the info icon | Cleanup rule (t224u): the icon is retired in the same phase. Consistent with the Inspector's Block info (4.6). |
| Query parts selectable but not draggable | Consistent with 4.5.1 selection. No conflict found. |
| Removing query parts in place | Tied to the held "+ adds, × takes away" (`design.md` line 872); explore only, no change to the hold. |

## 12. Open questions for Dan

Each is a question; nothing is decided here. The plan's recommendation is in brackets.

1. **Edit the original (principle 20).** For a definition shipped in the PlayBlocks package, should "Edit the original" exist at all? [No: disabled, copy only; enabled for definitions a project profile owns.]
2. **Principle 14 and the data tree editor.** Confirm data files are the one non-Blockly editor (t213u) and that AGENTS.md principle 14 and `design.md`'s data-blocks text (Phase 48) should be reworded when this is built. [Yes.]
3. **Grammar law view-only.** "View and edit all aspects" cannot include the locked grammar law (batch 32). Show it read-only? [Yes.]
4. **Definitions as a fourth Explorer mode**, plus Settings ▸ Definitions… and File ▸ New entries, or a separate top-level Definitions menu (a fifth menu) and/or its own panel? [Fourth mode plus the menu entries.]
5. **The Project map** (held 2026-12-12): keep as View ▸ Project map until the Definitions tree has parity, then retire? [Yes.]
6. **Storage for the other word kinds** (states, comparison words and adverbs, relations, quantifiers, positions, grammar words, tags, value types per profile): what plain files hold them in a profile, so the GUI can edit them? Today they are code (`defineWord`, `defineDefinition`) or project-wide (value types). Until locked they stay view-only (W8).
7. **Toolbox "never hides anything" (batch 32) versus search in the block menu.** OK to filter only when the person types? [Yes.]
8. **Lock-out scope.** Should the agent's control also freeze the Workbench window's own editing (canvas and trees), or only the page under test as today (9.3)? [Needs your call; it is a new capability.]
9. **Non-Blockly field editors inside blocks** (the value pill editor, the table editor, pickers) and the **Machines** page: allowed as parts of a block, or must they be Blockly too? [Pill and table editors stay as block field editors; machine settings become blocks, its state dashboard stays a view.]
10. **File ▸ Project / Open project folder:** does the Workbench switch projects (`projects.list` exists), or stay bound to its folder?
11. **Where profile frames nest** in the master frame (proposal: master ⊃ profile chain), and whether master-frame edits keep writing immediately as the master dialog does today.
12. **Tags:** confirm which tags exist for tests and flows (the search needs them); W3 checks `spec.ts` and the suites first and adds no new tag syntax.
13. **Usage count:** is "at least N" (best effort, where a profile is chosen at run time) acceptable in the edit-original warning?
14. **Op guard:** adding an explicit `--original` argument (and a returned usage count) to writes that would change a definition the named profile does not own: agreed?
15. **HCR upkeep:** may the build update the location wording of HCR 54, 55 and 56 (same pass criteria) in the same commits, and add the new cases 59 to 64?

16. **Shift+click (t219u versus the picked-blocks lock of 2026-12-04). Resolved by Dan (t222u, 3:02 PM MST):** Ctrl+click toggles individual blocks in or out of the selection, Shift+click selects a range, and picked blocks and the selection merge into one shared selection that agents still see in `wb.state`.
17. **Selection scope.** Does the persistent selection also apply to blocks in the definition editors and the master block, or only to the test and flow canvas?
18. **Range.** Is a Shift+click range the blocks in file order between the anchor and the clicked block, and does it include nested blocks inside them?
19. **Play.** On a block with a selection, does Play run from that block, run the selection, or offer both (a menu on the button)?
20. **Overlay tools in the Workbench window and lock-out (Q8).** Should the overlay's shield and "Take control" banner come into the Workbench window with the other tools, so the agent's control can cover the window?
21. **Chat anchor.** Who decides the anchor: the person, the agent (through an op), or both, and does the chat follow the anchor or only appear there once?
22. **File-header label (P13). Superseded by Dan's decision m30:** the file header is not on the canvas, so no label is needed.
23. **Scratch area lifetime and place.** Is the scratch area kept across reloads, cleared when the Workbench stops, or cleared by the person? Where does it live, given it is not saved into the project?
24. **Tutorials.** Who writes and maintains the predefined tutorials and the per-block mini tutorials, and may a project add its own?
25. **Master dialog until parity (A52) versus t223u. Resolved by Dan (t224u, 3:07 PM MST): yes.** The master dialog and the separate master workspace are removed as soon as the master block works in the main workspace ("We always want to clean up after changes").
26. **Remaining dialogs that are not clearly editors:** the Playwright-projects part of the Profiles dialog and the query builder (blocks in a dialog). Should they move into the one editing model, and in which phase?
27. **Confirmations.** The first-edit copy and "Edit the original" prompts, the edit-original warning, the unsaved-change guard and "Rename everywhere" are confirmations that Dan asked for or that guard against loss. Does "no one-off popups" cover confirmations, or only editing surfaces? If it covers them, where should the choice and the warning appear instead (in the leaf, the Inspector, or the status line)?
28. **Hidden boilerplate (m30).** Does "only Playwright Test steps" leave raw-code steps inside a test as blocks (they are steps), and is any boilerplate that changes behaviour ever hidden? Principle 14 says unrepresentable text opens as a read-only code block.
29. **Execution trail (m35).** How long does the trail stay after a run ends or stops?
30. **Names (P17).** Which names should the canvas tabs and Explorer modes use? (Not proposed here.)
31. **The pill editor. Resolved by Dan's magnifier direction (voice, about 3:40 PM MST):** the pill editor is a magnifier, enlarged in place on the canvas, not a popup and not a mini workspace, so it needs neither a block canvas in a dialog nor a commit. **Still open:** where the line between simple values (which may thicken the step in place) and complex values (expressions, queries, which get the enlarged pill view) falls. Related to Q9.
32. **Composite snapshot budget (standing rule, voice, about 3:48 PM MST).** What size and time budget should a surface's composite snapshot meet? (Baseline: `wb.state` median 6 ms, 0.5 to 3.6 KB.)
33. **Removing parts of long queries in place (voice, about 3:48 PM MST).** After the exploration, does the × on hover from "+ adds, × takes away" cover every part of a long query, or is more needed?

## 13. Decision log

Dan's decisions (his message ids; all 2026-12-14, MST) and what the plan does with them.

| When | Decision | Where in the plan |
| --- | --- | --- |
| t207u | Hide the import blocks; rename "Specs"; keep tests separate from flows; categorized block menu; regroup the top bar; every main panel resizable and collapsible | 4.5, 4.3, 4.5, 4.1, section 3 |
| t209u | Tests are the root items, distinct from flows; overhead search by name, substring, key, tag; project tree panel with no suffixes and colour coding; a separate place to edit profiles, element types, value types, verbs and everything editable | 4.3, 4.2, 4.4 |
| t210u | Search covers anything with toggles showing the scope; one panel with modes; the data tree is especially important; built-ins read-only and styled; first edit stops with copy or original and a firm warning | 4.2, 4.3, 5 |
| t211u | A copy goes only to the profile currently being edited | 5 |
| t212u | View and edit all aspects, every profile entity and all word types and variants; no floating blocks; a collapsible tree of the scoped inheritance; the editor appears only at the specific definition | 4.4, 7 |
| t213u | Blockly for every low-level configuration, setting and definition; only the data tree is non-Blockly; the master block is the outermost block framing the editor with launch, test, flow, block and step nested; reconcile the tree with it | 1, 4.4, 6, 7 |
| t214u | No conflict with the principles (section 11); the GUI stays thin, with an op for every capability or a named gap (8.2); the agent keeps direct control and the HCR scenarios keep passing (section 9) | 8.2, 9, 11 |
| t219u (2:53 PM) | Dan's direction from his live tour: persistent block selection; multi-select (click, Shift+click range, Ctrl+click toggle); selection shared and visible to people and agents, agents set or highlight it; play, pause and stop on hover of a highlighted or selected block; the page's overlay and HTML-injected tools inside the Workbench GUI; chat resized, moved anywhere, anchored near what it refers to | 1, 4.5.1, 4.5.2, 4.7, 8.2, 9.2, 9.3, 9.5, 9.6, 10 (W10 to W13), 11, 12 |
| t220u (2:57 PM) | Dan's direction: many blocks are confusing; a built-in Workbench tutorial starting with a single click step; a mini tutorial for every block; tutorials predefined and run without an agent, agents may trigger but not author; a scratch work area not saved into the project; the file-header block needs a clear label | 1, 2.1 (P13, P14), 4.5, 4.8, 8.2, 9.2, 9.6, 10 (W14), 11, 12 |
| t222u (3:02 PM) | Dan's decision, answering Q16: Ctrl+click toggles individual blocks in or out of the selection; Shift+click selects a range. This replaces the Shift+click pick behaviour of the 2026-12-04 17:10 lock; picked blocks and the selection merge into one shared selection that agents still see in `wb.state`. Also his finding that the selection highlight is too vague (P15) | 2.1 (P15), 4.5.1, 8.2, 9.6 (HCR 66), 10 (W10), 11, 12 |
| t223u (3:03 PM) | Dan's decision: the master block must not open as a popup or dialog, because that breaks consistent Blockly use; as a block it must be accessible and editable in the main Blockly editor like any other block, in the main canvas workspace, not a modal and not a separate mini-editor | 1, 2.1 (P16), 6, 8.2, 10 (W5), 11, 12 (Q25) |
| t224u (3:07 PM) | Dan's answer to Q25: yes, the master dialog and the separate master workspace are removed as soon as the master block works in the main workspace ("We always want to clean up after changes"). Broader direction: popups or dialogs as special-case exceptions to the Blockly or editor model go against the guiding philosophy; everything must be streamlined, one consistent editing model, no one-off popups; every change cleans up what it replaces | 1, 5.1, 6, 9.4, 10, 11, 12 (Q25 to Q27) |
| m30 (about 3:10 to 3:20 PM) | Dan's decision: "Only Playwright Test steps need to be represented in blockly. Not code like imports or any other boiler plate and file headers." The canvas shows only test steps; imports, boilerplate and file headers are handled invisibly and saved back unchanged; code stays reachable through Code view or Files. Supersedes the folded file-header row (W0) and P13 | 1 (18), 2.1 (P13), 3, 4.5, 8.1, 8.2, 10 (W0, W2), 11, 12 (Q22, Q28) |
| m35 (about 3:10 to 3:20 PM) | Dan's note: three distinct highlight kinds: selected blocks (P15), the existing agent-cue blink (works as it should), and a new execution trail (current block, previous dimmer, the one before dimmer still) | 1 (19), 4.5.3, 8.2, 10 (W11), 11, 12 (Q29) |
| tour notes (about 3:10 to 3:20 PM) | Dan does not know what the canvas tab names and Explorer mode names refer to (P17); agent-control gaps G1 to G9 found while the agent drove the GUI; pace: one step at a time, wait for the person after each | 1 (20, 21), 2.1 (P17), 4.8, 8.2, 9.3, 9.8, 10 (W14), 12 (Q30) |
| voice (about 3:33 PM) | Dan's earlier direction on the pill editor (labels, duplicated "value", compact, explore a miniature Blockly workspace). Superseded by his magnifier direction of about 3:40 PM | replaced in place |
| voice (about 3:40 PM) | Dan's direction: the pill editor is a magnifier, not a popup and not a separate mini workspace; clicking a value pill enlarges it in place to show its contents; no OK or Cancel; edits in place, Ctrl+Z undoes; simple values may thicken the step in place, complex values get the enlarged pill view; distinction test: "a dialog demands a commit action; a magnifier just shows more." | 1 (22 to 25), 5.1, 5.2, 10 (W2), 11, 12 (Q31) |
| voice (about 3:48 PM) | Dan's direction, adding to all prior agreed items: new standing rule that every PlayBlocks surface (Workbench GUI, dashboard, ledger, any other workspace control) exposes a composite snapshot like the browser target's, with unique data attributes or IDs, showing nesting, types, values, selection, cursor position and focus, compact, reusing the existing snapshot tooling, so the agent reads the workspace instead of screenshots; replace the eye/info icon on blocks (hover: short name and type; click: detailed info in the Inspector) and retire it; query parts selectable one at a time but not draggable away from their parent query; explore removing parts of long queries in place ("+ adds, × takes away"); next, Claude implements the plan and the bot controls the Workbench through the composite snapshot | 1 (26 to 29, D), status, 4.5.4, 8.2, 8.9, 10 (W2, W15), 11, 12 (Q32, Q33) |
| (proposals, accepted or not objected to by Dan) | Folded import header; Tests naming; block menu categories (adjusted to the real blocks); four menus plus Run button; four panels; three Explorer modes; scope checkboxes with `tag:` and `key:`; built-ins locked with the copy-first dialog | 4, 5 |
| (proposals made in this plan, not yet seen by Dan) | A fourth Explorer mode (Definitions); command palette and shortcut map; control chip in the top bar; light theme; the tab and follow-the-agent behaviour; the new ops and HCR cases | marked "proposal" where they appear; questions 4, 8, 14, 15 |

## Appendix A. Real files and ops this plan refers to

- GUI: `src/workbench/site/index.html`, `app.js`, `blocks.js`, `projectview.js`, `pills.js`, `lexrows.js`, `style.css`, `chat.html`; `src/workbench/ops.ts` (the `wb.*` ops, `COLLAB` tags), `projectops.ts`, `collab.ts` (control), `overlay.ts` (in-page panel and shield), `spec.ts` (spec as blocks).
- Definitions: `src/steps/profiles.ts` (`ProfileSections`, `effectiveProfile`, `changeEntry`), `src/steps/ops.ts` (`profile.*`, `categories.*`, `words.list`), `src/describe/categories.ts` and `catalog.ts`, `src/lexicon/definitions.ts` and `words.ts`, `src/inventory/words.ts`, `docs/review/word-inventory.md`.
- Data and search: `src/data/` (`patchtext.ts`, `tree.ts`), `src/template/ops.ts` (`data.tree`, `data.files`), `src/search-core/`, `src/search/`.
- Docs: `AGENTS.md`, `docs/design.md` (batches 10, 11, 15, 32, 33, 34; "Workbench"), `docs/plan.md` (lines 708 to 714), `docs/regression/hcr.md`, `docs/regression/attended.md`, `src/workbench/README.md`, `guide/workbench.md`.

## 14. Dan's answers in the review of this plan (voice, 2026-12-14, about 4:00 to 4:36 PM MST)

Recorded by chat `review-1214`. The held text is in `docs/design.md`, last section ("Held in the review of the GUI plan"); this section maps it onto the questions and corrects what the plan says is open but is already built.

**Answered (held):**

| Question | Answer |
| --- | --- |
| Q17 | The shared selection works in every Blockly editor, the definition editors and the master block included; play shows only where there is something to run. |
| Q19 | Play on the top selected block runs only the selection, top to bottom, stopping after the last (a selected parent counts its children; Ctrl+click skips one; one selected step plays alone). A playhead on the left is a vertical timeline by step: pause, resume, drag, "Put the playhead here". Skipped steps leave the page as it is. Inside a loop a start runs as if in that iteration. |
| Q27 | Confirmations are not modals: the choice and the warning show inside the definition or the Inspector. |
| Q31 | Replaced by one rule for opening any part (one click magnifies in place, a second opens its own canvas tab, clicking elsewhere collapses it) and by **fused definitions**: a line ending in `:>` passes its context to the next sibling step, one starting with `<:` attaches to the step before; for now only definitions; each adds one key to that step's step map, lazily; shown as a thick top or bottom of the step, not a block of its own. |
| Q32 | Light by default: a hidden change counter first, a snapshot only when it moved, deeper on request; the snapshot is for debugging PlayBlocks surfaces and knowing what the person sees, never a replacement for the ops (principle 9). Budgets measured in Grok's next run first. Agents are told its main purpose is knowing exactly what the person sees when that matters (above all when there is confusion), also debugging PlayBlocks and when the person asks; not for routine reads, so not by default. The guide, the MCP instructions and the tool description say so, and it stays out of the default MCP list (Dan, 4:37 PM). |

**New phase, before the GUI work that needs it (held):** `spec.tree` (a test's or flow's block structure before it runs, one level at a time, with block ids shared with the run log) and `spec.scope` (everything in force at one block, each value with its layer; also as it stood in a run). CLI and MCP first, for everyday debugging; the Workbench shows the same. In the same phase (Dan, 4:43 PM): `grammar.card` (the whole grammar in about 2 KB, with a version code in the MCP connect instructions) and `grammar.suggest` (rough words in, the exact words and sentence shapes out, from the inventory's aliases; never reads a step).

**Asked and pending:** Q1 (no "Edit the original" for shipped built-ins; recommended no).

**Already built, so no longer open (corrections to this plan):**

- **Q6** is built: every word kind and value types live in profiles (`profiles/<Name>/grammar.json` with words, remove and meanings, proved for each chain; `valuetypes.* --profile`; judgment calls A54 and A56). The "view only until Q6" rows in 4.4 and 7, the "Honest limit" paragraph and phase W8 are out of date.
- **Q8 and Q10** were left as today by judgment call A48 (control covers the page only; one folder per Workbench).
- **Q15** is done: HCR 54 to 56 reworded and cases 59 to 64 added.
- **9.7:** `playblocks.settings.yaml` in HCR 54 and in `docs/review/grok-gui-test-2026-12-14.md` is wrong; the file is `pb_settings/master.ts`. Fixed with this section.

**Found while recording (a question for Dan, Q34).** Dan asked that `where` be marked as freed, since the fused definitions replace the `where` block. The repo says: the `where` block was renamed the `given` block on 2026-12-12 01:45 (locked), and `given` lines already stand before the step they serve, stacking as strips above it (`docs/design.md`, the hold of 2026-12-13 that changed the 01:45 lock). The word `where` itself is locked for comparing a part (`the Cell where the text is "Ann"`). So the fused-definition syntax would replace the **`given`** word, not `where`. **Q34, answered (Dan, voice, 4:40 PM):** `given` is retired and free; the design docs say so now, and the code, the guide and the READMEs drop it in the fused-definition build. `where` is not touched; whether it duplicates `with` is tech debt to investigate after the GUI and direct-use testing (`docs/open-items.md`).


# Phase 6, the one runner: the design

Chat build-runner-1219, 2026-12-19, for Dan to read when he is back. `docs/plan.md` says the chat that builds phase 6 writes its design here first, posts it on the board and builds it; this page is that design. Dan may redirect any part of it. Main at `5e6ef4e`.

It builds on the roadmap (`docs/review/2026-12-18-build-roadmap.md`, phase 6) and the held calls (`docs/review/2026-12-18-held-calls.md`, 12 and 67). Where those leave a call open, the call made here is marked **J** and is also a line in `docs/open-items.md`.

## What is there today

One sentence, two runners, three writers.

- **The Playwright runner**, `src/steps/run.ts` (7,706 lines). `runAction` switches on the plan's own verb names (`dblclick`, `overwrite`, `assert`, `dialog`, `mouse`, `network`, `end` …, 57 of them) and finds, waits and reads through Playwright locators and 41 `evaluate` calls in the page.
- **The driver runner**, `src/steps/ondriver.ts` (1,245 lines). The same verb names again (about 60 cases), acting by ref on a fresh snapshot. Desktop apps in saved tests and the Workbench's `step` run through it. Its header says a phrase "means the same thing in both places"; that is kept true by hand.
- **The writers**: `writeAction` in `src/steps/grammar.ts`, the steps module's `write.ts`, and the lexicon's tree writer, with `formatDescription` for things. Each writes a plan back as text from the runner's fields, so each must know every field.

The binder (`src/steps/bind.ts`) is already the shape the runner should have: one function per word of the grammar, looked up by the word's key (`defineBinder('double-click', …)`), replaceable by a project. It then throws the word away and names the action with a runner verb.

## The design in one paragraph

What a word does is written once, on the word: the binder says what the word means (already), and a **doer** says how it is done. Doers are keyed by the word, exactly as binders are, and are written against a small **surface** that knows no verbs: find candidates in the frame, wait, take a last look, give input, read a value. Two **adapters** implement the surface: the Playwright page (its locators, at the level "an isolated script") and a driver acting by ref (at the level "from outside"; desktops, remote machines and the Workbench's `step`). The plan keeps the grammar's names all the way down, and keeps the reading it came from, so writing a plan back is writing its reading back, with one writer in the grammar.

## 1. What a verb's definition holds

A verb is one word of the grammar. Its parts live in three places by layer, all keyed by the word's key, and nothing else names the word:

| Part | Where | Example for `double-click` |
| --- | --- | --- |
| What it is: key, forms, what it takes (`uses`), its group, `needs` (the tag the thing must carry), `ends` (the state an outcome verb ends in), `gives` (what it gives back), its tags (`mouse`), its explanation and example | the grammar's definitions (`src/backbone/definitions.ts`, or a project's `grammar.json`) | `verb('double-click', [does('Thing')], 'input', { tags: ['mouse'] })` |
| What it means: the binder, from the reading to the plan's action | `defineBinder(word, …)` in `src/steps/bind.ts` | `{ word: 'double-click', target }` |
| How it is done: the doer, on the surface | `defineDoer(word, …)` in the runner's files, one file per family of verbs | press twice on the target's point with the mouse |

- **Words that act alike share code, each keeps its name** (held 12). `click`, `double-click`, `right-click`, `middle-click` and the four modifier clicks are one doer function given a button, a count and the keys held; each word registers it under its own key.
- **A type's or a tag's own way** of doing a word (an outcome verb on a Dropdown, a menu item's horizontal path, a desktop's way to close a window) is what it is today: a part of the element type, found nearest first. The doer asks for it; the adapter never decides it. A platform is a tag (held 67): "a desktop closes a Window with its title bar" is the `windowed` tag's way of `close`, not a branch in an adapter.
- **A project may replace a shipped doer** with `defineDoer` (principle 22), as it can a binder.
- **The guard** (roadmap: "the plan's verb is typed as a key of the grammar's words"). The plan's word has the type `Word`, a string only the binder makes, from the reading's own key. `defineDoer` takes a `Word` too, made by `grammarWord('double-click')`, which fails as the runner loads when the shipped grammar has no such word. A unit test asks that every verb of the shipped grammar has a binder and a doer, and that every doer's word is a verb. **J1**: a project's own verb (its `grammar.json`) gets its doer from the project's blocks folder in the same way; until it has one, a line that uses it is refused when read, as a verb with no binder is today.

## 2. The plan keeps the grammar's names

The plan's action loses `verb` and keeps `word`, which the binder already sets on verb actions:

- A verb action: `word` is the verb's key (`double-click`, `hover over`, `navigate to`, `accept`). What the runner did differently under one runner name is now said by the word itself or by the action's fields: `enter` with no target types at the focus; `accept` on a Dialog answers it and on anything else clicks it, because that is what the binder read.
- A check: `word` is its mode word, `ensure` or `verify` (the plan's `check` field goes, it said the same thing again); `try` stays the failure slot.
- A condition and a loop: `if`, `else`, `repeat`, `whenever`, `given`, `in` (a context), each the key of the word that opens it. `else if` is `else` holding an `if`, as it is read.
- **J2**: a group of actions (parentheses, a mode word with a colon, `in the last 5 seconds,`) has no word of its own. It keeps the one name the plan adds, `group`, and the design says what it adds: an ordered list run as one, with its own failure slot.
- Comparing: the plan keeps the comparing word's key (`starts with`, `greater than`) and the adverb's key (`loosely`, `literally`, `alphanumerically`). What each means is the lexicon's (`src/lexicon`, the meanings of comparison words), asked by both adapters' doers through one function. The 12 codes (`starts`, `gt` …), `OP_OF_WORD` and the stored ways of comparing (`ignore-case`, `exact`, `letters`) go.
- The runner's lists keyed by its own names (`INPUT_VERBS`, `ELEMENT_VERBS`, `GESTURE_VERBS`, `VALUE_VERBS`, `TEXT_VERBS`, `PAGE_VERBS`, `makeinto.ts`'s `VALUE_VERBS`) become questions to the word: its group (`input`, `outcome` …) or its tags (`mouse`, `typeable`), asked through the grammar in force.
- The old schema `VERBS` in `src/steps/grammar.ts` (42 forms with `drivers: ['browser', 'desktop']`, read by nothing that reads a line) goes. Where a word can run is what the adapter in force supports, never a fact of the word (the roadmap, "where a verb runs").

## 3. The surface and the two adapters

The surface is the only thing a doer touches. It has no verb in it: a doer for `double-click` cannot be written inside an adapter, because the adapter is given only mechanics.

```ts
interface Surface {
  /** How far this adapter reaches into the app; checked against the level in force (principle 19). */
  readonly level: Level;
  /** The tags of where it runs (`browser`, `desktop`, `windows` …), for a tag's own way of a word. */
  readonly tags: readonly string[];
  /** The latest frame: the one stored tree of phase 5. Every read of a step comes from here. */
  frame(): Promise<Frame>;
  /** Candidates for a thing in the frame, in order, by the one engine (the snapshot's query). */
  find(thing: Description, within?: Hit): Promise<Hit[]>;
  /** Wait until a test of the frame holds, or the time runs out; true when it held. */
  wait(until: (f: Frame) => boolean, ms: number): Promise<boolean>;
  /** A last look before input: the same element still there, by the one "same element". */
  lastLook(hit: Hit): Promise<Hit | undefined>;
  /** Give input as a person does: pointer, keys, text, files, scroll. */
  input(at: Hit | undefined, gesture: Gesture): Promise<void>;
  /** Read one value of an element that the frame does not hold (a field's typed value). */
  value(hit: Hit, part: ValuePart): Promise<string | undefined>;
  /** The browser's own controls, where the surface has them (go to an address, back, forward, reload). */
  page?: PageControls;
}

type Gesture =
  | { pointer: 'press'; button?: 'left' | 'right' | 'middle'; count?: 1 | 2; keys?: string[]; path?: string }
  | { pointer: 'down' | 'up' | 'move'; path?: string; by?: { x: number; y: number } }
  | { keys: string; times?: number }
  | { text: string; how: 'type' | 'paste' | 'replace' }
  | { files: string[] }
  | { scroll: { dx: number; dy: number } }
  | { choose: string[] };
```

- **The Playwright adapter**, level `isolated`. It finds with its locators, which run PlayBlocks' query engine as an isolated script, gives input with Playwright's real input, and reads from the frame. It is what `pb()` in a test uses.
- **The driver adapter**, level `outside`. It finds in the frame by ref and acts by ref through `Driver.act` and `Driver.drag`; desktops, remote machines and the Workbench's `step` use it. A browser run from outside only (6d) is this adapter on a browser, built only if call 11 asks for it.
- **Asking more than the surface has** (`navigate to` on a desktop, whose surface has no `page`) fails by the general rule with the word and what it needs ("navigate to needs a browser page"), from one place in the core, not from each doer.
- The driver's own `ActionName` (`dblclick`, `rightclick`, `check` …) becomes the gesture: the driver acts on mechanics, so the last list of verb-like names below the runner goes too.

## 4. The order, and what each step deletes

Each step ends with main working, the checks passing and the targeted e2e files run. Each removal is a line in "Second pass" of `docs/open-items.md`.

**6a. The plan keeps the grammar's own names** (lane A's files and the runner).

1. `word` on every action; `verb` deleted from the plan, the binder, both runners, the writers, the hints, the Workbench and the dashboard's readers of a plan. Both runners switch on the word for now. The guard of section 1.
2. Comparing words and adverbs in the plan; `CheckOp`, `OP_OF_WORD`, the stored ways of comparing and the runner's `compare` and the driver runner's `opHolds` go, both asking the lexicon.
3. The lists keyed by runner names become questions to the word (its group, its tags). The old `VERBS` schema and its `drivers` go, with the patterns in `src/steps` that name a grammar word inside a regular expression (the roadmap counts 37), each replaced by a question to the reading or the grammar.

**6b. One core, two adapters; a step's reads come from the frame.**

1. The surface and the two adapters, in new files of the runner; the driver's gestures.
2. The doers, one file per family (`input.ts` for the pointer and the keys, `fields.ts`, `outcome.ts`, `page.ts`, `checks.ts`, `values.ts` for save, get, log and return, `flow.ts` for run, call, end), each word moved from both runners at once, and its two copies deleted in the same commit.
3. The core: the loop over a plan's actions (contexts, groups, conditions, loops, each-item, the failure slot, `or`), one for both adapters. `runOnDriver` becomes the core given the driver adapter; `runSentence` and `pb()` the core given the Playwright adapter.
4. Reads from the frame: the 41 `evaluate` calls of the runner, the live-page state switch (`checkState`, `candidates`, `seeksHidden`, the presence codes `exists`, `none` and `count`) and the browser-only and desktop-only ways of finding an element again (`src/element-types/refind.ts`, `restsOnTrusted`) go. The steps' default level becomes `isolated` (4c's note "steps need scripts in the page" goes).
5. A bare reference's need asked when it resolves (open item: `dismiss it`): the core asks the word's `needs` of the element found, once, for both adapters.

**6c. One writer.**

1. The plan keeps the reading it came from (the reading node and its line); the raw phrases and joiners go, since the reading already holds where every piece stands.
2. The backbone writes a reading back from its templates: a node is written by filling its template's pattern with its children, so an unedited reading gives its line exactly and an edited one gives the grammar's wording. An edit in the Workbench changes the reading, never the plan's runner fields.
3. Goes: `writeAction`, the steps module's `write.ts`, the lexicon's tree writer (`writeOperand`, `writeCheck`, `writeLoopHead`), `formatDescription`, `ROUND_TRIP_GAPS` (every sentence form's example comes back as itself, by construction). The one-master audit's last line (the writer) is deleted.

## 5. What is not done here

- **6d**, a browser run from outside only: call 11 is still open, and the roadmap builds it only when a real site asks.
- The held calls 13 to 20 and 26 to 51 (saving and flows, custom steps, value types' tree): held, not locked. A doer is written so that they slot in (`run` and `save` are doers like any other) and goes no further.
- The Windows run of desktop steps through the one core is attended; it is listed in "Waits on a Windows run".

## Judgment calls made here (for Dan)

- **J1** A project's own verb gets its doer from the project's blocks folder; a verb with no doer is refused when read.
- **J2** A group keeps the name `group`, the one name the plan adds, since parentheses are no word.
- **J3** Doers are a table of their own beside the binders, both keyed by the word, rather than one definition holding both: the binder belongs to the grammar's lane and reads the reading; the doer belongs to the runner and needs the surface. A test holds them in step (every verb has both).
- **J4** The driver's action names become gestures in 6b, not 6a, because the driver adapter is where they are read.
- **J5** The order inside phase 6 is the roadmap's, 6a, 6b, 6c, with 6b before 6c because the writer's tests run plans and a plan's shape settles in 6b.

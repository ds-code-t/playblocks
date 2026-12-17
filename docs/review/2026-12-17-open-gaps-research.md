# Every open item: what is decided, and how it fits

Research for Dan, 2026-12-17 (chat research-1217). Nothing is built here. It covers every item of `docs/open-items.md`, starting with the gaps left by definitions as blocks (sections 1 to 4). For each item it says:

- what the repo already decides;
- how that fits what is built;
- what is left, with a rough size (small: an hour or two; medium: a session; large: several);
- **needs Dan**, only where the repo does not settle it.

The judgment-call lists in open items wait for Dan's review; research cannot settle them, so they are not repeated here.

## 1. A value type's parts that are code today

**What it is.** The value type editor lists these read only: its check, reading, writing, comparing, distance, tolerance, "about", precision, units, making one up, its parts. Example: `money` compares two amounts and knows that "$12.50" and "12.50 USD" are the same. That logic lives in `src/lexicon/valuetypes.ts`.

**What is decided.**

- Every definition is overridable, with a shipped default; generators and consistency rules included (principle 22).
- Blocks for everything practical (principle 14).
- A variant reads its own writing into its parent's plain form, so siblings compare through the parent (`ValueTypeDef.read`).
- One comparison rule for every order word: the value type's format and tolerance (principles, "The grammar").
- Units are variants of their type: `2 hours` is a duration written in hours. This is built (`DURATION_UNITS`, `unitFamily`).
- `about` is built: 5% by default, and a type can say its own.

**How it fits.** These parts are of two sorts.

- **Plain data**: tolerance (a number), "about" (`{ fraction, by }`), precision (`step`, a number), the unit of a bare number (`unit`, a word), units (a map of names to sizes).
  - These are data already. A project file cannot set them only because the file loader reads six keys and ignores the rest (`defineValueTypesFrom`, `src/steps/session.ts`).
  - The fit: the loader reads them, `valuetypes.save` writes them, and the editor gets a block for each, like the element type parts.
  - Example: `order-total: { of: money, tolerance: 0.01 }`.
- **Functions**: reading, writing, comparing, distance, the check, making one up, its parts.
  - A project type that is a variant of a shipped one (`of: money`) already inherits every function it does not have (`inherited()` walks the `of` chain).
  - So a data-only variant gets reading, comparing and the rest for free, as long as its writing is one the parent reads.
  - The check already has a data form (`mustMatch`, a regex).

**What is left.**

- (Small) Read and write the data parts in files and blocks.
- (Small) For a project type defined in code (`defineValueType` in `blocks/`), the editor's code line opens that file at the definition, as a code block does. A shipped one stays read only; you change it with "Make a variant of it", which is principle 20 (editing makes a copy).
- **Needs Dan:** a data form for "reading" a variant whose writing the parent does not read. Example: an `eur-amount` written `EUR 40` that should read as the money `40 EUR`.
  - Option: the variant says how its match becomes the parent's writing. For example, `reads as: "$2 $1"` from the pattern `(EUR) (\d+)`. Nothing in the repo decides this.
  - The same question applies to "making one up": `examples` could be the pool it picks from, unless a generator is given.

## 2. Element type parts shown as "kept as it is"

**What it is.** Parts the editor draws read only because no block exists for them: `lookTokens`, `fingerprints`, `formsConfirmed`, `textOnly`, `columnOnly`, `data`.

**What is decided.** Each is already a slot a file may set (the loader's list in `src/steps/session.ts`), with its meaning in `Category` (`src/describe/categories.ts`).

**How it fits.** All of them are plain data: two lists of words (`lookTokens`, `fingerprints`) and four yes/no flags. The editor's part table takes them as two `list` parts and four `flag` parts, with no new kind of block.

**What is left.** (Small) Add the six rows to `TYPE_PARTS`, with a plain label each. After that nothing a type can hold is read only, apart from its bookkeeping (`copied`, `version`, `pack`), which the header shows.

## 3. The log block's "when done:" and "when it fails:" holding steps

**What it is.** The log block's "when done" and "when it fails" show only as messages today. Written with a colon, they should hold steps to run then.

**What is decided.** Locked 2026-12-16 (plan item 8, `docs/open-items.md` "Locked, not built"). The request to the library is on the board (`docs/board/messages/20261216T234928Z-gui-1216b-to-lib-1216.md`), with no answer.

**How it fits.**

- `log()` already has the moment for both: `src/steps/outcome.ts` logs `done` in its `finally` when the steps passed, and `failed` when they failed.
- The fit:
  - `done` and `failed` take steps as well as a message: a function, as the body is.
  - The runner runs them at those two moments. Their failure follows the block's own "if it fails", and the error is readable as `{{$error}}` there.
  - The spec reader and writer carry them as nested bodies.
  - The Workbench's log block shows them as C slots under the colon.

**What is left.** (Medium) The library change, then the spec read and write, then the block. No question for Dan: the shape is decided.

## 4. The rest of the open list from the definitions round

**4a. The word's side of a pairing ("both sides must allow it").**

- Decided by an existing principle: *an operation's definition never names a specific type; anything specific lives in that type's definition.* So a state or a verb must not list the element types it applies to. That would be the verb naming types.
- The word's side already exists in the grammar, coarsely: what each word's slot accepts, a thing, a value or text (for example, `equals` takes a value).
- So "both sides" fits as two different things: the word says thing or value, and the type says which states and verbs it takes (`accepts`, built).
- What is left: nothing to build. The open-items line should say this.

**4b. What a definition gives back.**

- Decided: *every phrase gives back a value that fits it* (`src/steps/README.md`). Per verb it is declared in `VERB_RESULT` (`src/steps/grammar.ts`): click gives the element, a check true or false, save what it saved. It covers 11 verbs.
- How it fits: a verb done a type's own way should give back what the verb's entry says. Today it gives back whatever its last line gave. Example: a way ending in `log "done"` makes `click` give back a message instead of the element.
- What is left:
  - (Small) The way's result is the verb's declared result.
  - (Small) `VERB_RESULT` covers every verb, so the editor's verb part can show "gives back: the element".

**4c. `above`, `below`, `left of`, `right of`, `before`, `after` read a type's own way.**

- Decided: principle 22 says every coupling word is overridable. Keeping these fixed goes against it.
- How it fits: the `relations` part built for `in` and `near` is the place, owned by the thing placed (the one rule).
- **Needs Dan:** what a type would change about them, since none of the repo's examples need it. The likely one: `below` today needs the same column. A type could say "anywhere below". Without a case, the value forms would be guesses.

**4d. The query language and the one grammar.**

- Decided:
  - Principle 24: one model decides what can be built and what the menus offer.
  - The open item: the description inside a query has its own reader (`parseDescription`) and should be read by the backbone.
  - The principle "defined once, in one place".
- How it fits: the list of query operand kinds is written three times. The live page (`src/steps/pagequery.ts`), the snapshot (`src/snapshot/select.ts`) and the blocks (`KINDS` in `src/workbench/site/blocks.js`) each keep their own. That breaks "defined once" whatever happens to the grammar.
- What is left:
  - (Medium) One operand table in `src/select`: kind, prefix, plain name, cost, and whether it needs a snapshot. Both engines check against it, and the blocks read it from the schema op.
  - (Large, already an open item) The description read by the backbone.
  - Whether `AND`, `OR`, `NOT` and `>>` themselves become grammar templates is not decided. The parser is small and has one reading by construction, so nothing presses for it.

**4e. Project steps matched by a regular expression (`defineStep`).**

- Decided:
  - "One reader by construction" (principles).
  - A replaced form is deleted outright (AGENTS.md, the project rules).
- How it fits: the grammar's way is a project verb in `grammar.json`, whose meaning is either steps (a verb way, built) or code (`defineBinder`). `defineStep` is a second reader beside it, and `parseSentence` refuses a clash between the two.
- **Needs Dan:** deleting `defineStep` removes an exported function that examples and self-tests use. The repo's precedent (the `remember` option) waits for Dan's yes before deleting an exported option.

## 5. The rest of "To decide with Dan"

**The examples gallery** (four examples; "fill it for every block kind once Dan has judged the look").

- Decided: the program is the design, with one source and no second copy. Every definition in the registry has its own example line, and the grammar's phrase table holds one checked example of every sentence form (`phraseTable` in `src/steps/grammar.ts`, each one read and written back by a test).
- How it fits: the gallery's examples are a hand-written second set (`src/workbench/site/gallery.js`). Filling it by hand for every block kind would make a third. The fit is to make the gallery from what exists: per block kind, the phrase table's examples of that kind, plus the small page they run on.
- **Needs Dan:** the look, which this item has waited on since 2026-12-15.

**`where` beside `with`** (`the Cell where the text is "Ann"`).

- Decided: Dan's own line, "change nothing until Dan decides; look at it after the GUI and direct-use testing". The principle "one way to write each thing" (a second word in the same position is a duplicate and goes) also applies.
- How it fits: the grammar has no `where` in front of a claim today. What it would say is already written with `with`, `that` and `containing`. For example, `the Row with a "Status" Cell that is "Done"`, `the Cell containing "Ann"`.
- **Needs Dan:** after the testing, as the item says. The principle leans against adding it.

**`letters only` as a comparison adverb.**

- Decided:
  - Every default has a name.
  - Comparing words are adverbs (`loosely`, `precisely`, `literally`, `numerically`), each a definition (`defineDefinition('modifier', …)`).
  - "One way to write each thing".
- How it fits:
  - Comparing by letters only exists in the runner (`compare: 'letters'` in `src/steps/grammar.ts`, used in `src/steps/run.ts`).
  - It is also in the query language, as a tilde quote in `words=Textbox:~"Email"`.
  - The step grammar refuses tilde and backtick quotes (checked: `contains ~"ab c"` does not read). Single quotes still read and mean "any case", the same as `loosely`.
  - So how to compare is written two ways: quote kinds and adverbs. The parse reply's table of quote kinds (`QUOTES` in `src/steps/ops.ts`) still lists all four.
- What is left: (Small) `letters only` as a modifier beside the others, its stored mode added to `Modifier['stored']`.
- **Needs Dan:**
  - the word, which has to sit where `loosely` sits: `ensure the Code letters-only contains "AB12"` reads badly, while `ensure the Code contains "AB12" by its letters`, or a word such as `alphanumerically`, read better;
  - whether quote kinds go, so that adverbs are the one way.

**Rows answering to their first cell; a lookalike in a renamed row.**

- Decided:
  - A type's routes say how quoted words reach it, in order. A Row has `row label`.
  - A renamed row stays its row by its key or by the neighbour line-up (test in `src/snapshot/snapshot.test.ts`, "a renamed row stays its row").
- How it fits: a row named by its first cell would be one more route (`first cell`) in the same list, chosen per type, with the editor's routes part. The lookalike case belongs to re-finding (`src/snapshot/identity.ts`). It needs the failing case written as a test first.
- What is left: (Small) the route; (medium) the re-finding case.
- **Needs Dan:** whether the first cell becomes the Row's default name or stays a route a project chooses.

**Data: expressions beyond plain JSONata; get-and-save chaining.**

- Decided: templates are JSONata (`src/template`). A step's result can be saved (`save it as "x"`), and `{{it}}` reads the last result.
- How it fits: get-and-save already chains on one line (`get every Row as "rows"`, then `{{rows}}`).
- **Needs Dan:** what is missing in a real case. Neither part has an example in the repo, so any build would be a guess.

**Calls: WSDL-generated SOAP calls; GraphQL, gRPC and queue adapters.**

- Decided: cores take generic inputs, and adapters know the sources (principle 21). Calls are REST, SOAP and SQLite today (`src/calls`), and a service call's errors are results, not failures.
- How it fits: each new kind is one adapter beside the three, with no change to steps (`call the "Create order" Service`).
- What is left: (Medium each).
- **Needs Dan:** which ones a real project needs first.

**Overlays on desktop apps through a see-through window.** Decided: overlays are drawn by the viewer and never burned into pictures. PlayBlocks' own UI is invisible to snapshots and input. A see-through window on Windows is the helper's job (`src/win-helper`). What is left: large, and it needs Windows at hand. **Needs Dan:** whether it is wanted before the attended Windows round.

**Signing the Windows helper (SignPath); release builds on Windows.** Decided: the helper ships unsigned until then, and `npm publish` refuses a package without a current helper. **Needs Dan:** applying to SignPath, and where release builds run (a Windows CI job or his machine). Neither is code.

**Workbench: dashboard versions and links; business entities; Workbench settings; the Windows by-path slowness.**

- Workbench settings are built: the preferences tab (most tabs open, the view a test opens in, theme, density). This part of the line can go.
- Business entities are recorded and linked by the library (AGENTS.md, run records). The dashboard shows them, and the Workbench has no view of them yet. (Medium.)
- Dashboard versions and links: no detail in the repo. **Needs Dan:** what he means.
- By-path slowness: needs a measured Windows run first (principle: measure before optimising). It waits on the attended round.

**The address city check (GeoNames is CC BY 4.0).** Decided: shipped data follows the same licence rule as dependencies. **Needs Dan:** whether CC BY 4.0 joins the licence list; until then the check stays ZIP and state only.

## 6. Locked, not built

**Colour: the swatch block with a picker.**

- Decided: the library side is built (the `color` type and its forms, perceptual comparison).
- How it fits: a value in a step is an `sb_value` block. A colour value (`#d32f2f`, `rgb(…)`, a colour name) can draw a small swatch beside its text and open the browser's colour picker on click, writing the value back in the form it had.
- What is left: (Small) nothing new in the library.

**Word tags: the "shown in menus" switch.**

- Decided: tags, the tag library per profile, `grammar.tags` and the hidden `metadata` tag are built.
- How it fits: the switch is a part of a tag's definition. In the Workbench it belongs in the profile's tree, on the tag's entry, as a check box that writes the tag's definition through `grammar.tags`. The step menus then leave out words whose tags are off.
- What is left: (Small to medium) the switch and the menus reading it.

**Caching chosen in each definition: deleting the `remember` option.**

- Decided: the ready-made caching is built. `remember` goes once `S48-remember.spec.ts` uses `defineValue`.
- What is left: (Small) move S48, then delete `src/steps/remember.ts`.
- **Needs Dan:** his yes to delete an exported option, as the item says.

**The describe module's own reader (`parseDescription`).**

- Decided: one reader by construction, and principle 24.
- How it fits: agents' `find`, the selection queries and the description inside a query all go through it. Folding it into the backbone is what makes 4d's "the query language read by the one grammar" possible.
- What is left: (Large) every caller moves to the backbone's reading, with the description tests as the guard.

**The log block's colon form.** See section 3.

## 7. The editor

| Item | Decided | How it fits | Left |
|---|---|---|---|
| The look of nesting and folding (thin walls, a click thickens, a double-click folds to a pill, "2 steps") | Locked wording | The look module (`src/workbench/site/look.js`) and the line's C. The query object already folds to a pill. | Medium |
| Per-term allow-lists, "a check box on each entry" | Built for the type's side (`accepts`, hints, greyed menus). The word's side is settled by the principle in 4a. | The type's `accepts` part is a text field today. The locked form is a checklist of the menus' states and verbs. | Small |
| A typed word that matches nothing offers "define … in …" | Locked | The word check (`wordcheck.js`) already marks unknown words. "Define in" calls `defs.add` at the current flow's profile, warning for a wider one. Steps with undefined words are marked and do not run, as runs already refuse a line that does not read. | Medium |
| Greying the profile's tree for a selected block; lighting slots while dragging | Locked; principle 24 | The tree's leaves are blocks. Whether one attaches is the grammar's answer for the line it would make, the same question the menus ask (`sentence.read`). | Medium |
| The query view drawn on the page | Locked; overlays are drawn by the viewer | `wb.highlight` and the overlay draw boxes already; the nested boxes come from the query's parts. | Medium |
| Dead-code shading (`for no`, an else after `if true`) | Locked; hints are editor-only | A hint rule, as `repeat-without-count` is, plus a shading class on the block. | Small |
| Unused names (`as` that nothing uses) | Locked | A hint rule over a test's steps (`defineHint`). | Small |
| Deltas on references (just here, my own copy, the original) | Locked; the library side exists | The pill's edit asks the three choices. The change tree is the library's. | Medium |
| A lock block (key, slots, gap, weight) | Locked; the runtime exists (`src/steps/lock.ts`) | A C block like the log block, read and written by the spec reader. | Small to medium |
| Snapshot provenance as colours in the overlay | Locked; every fact keeps its source | The overlay tints nodes by their source. | Small |
| Exporting a resolved view as a root profile | Locked | `profile.effective` gives every entry in force with its origin; the export writes it as one profile with notes. | Medium |
| Removing any part of a query with × on hover | Locked | `sb_query` parts. The new query blocks of the definition editor already remove any part with Delete. | Small |
| The reference picker on a value block; the outline of an external reference | Locked | The pills' picker (`pills.js`) moves to `sb_value`. | Medium |
| Colour by what an action acts on | Dan's request | An action's colour shaded by its subject's and object's types. **Needs Dan:** the palette (which types shade how), since the role colours are his locked look. | Small once decided |
| The live sweep passing an if's condition | Locked | The runner reports the condition as a phrase of its own. | Small |
| Adverbs and options from a phrase's own menu | Locked; principle 24 | The same grammar-checked offers as the claim menus (`askAbout` in `sentence.js`). It is the natural home of `letters only`. | Medium |

## 8. Agents and the Workbench window

- **Split, each half its own tabs** (locked). As the item says, the canvas first needs an owner per half: about thirty modules use `pbWorkspace`. Large, and mechanical.
- **Human mode cannot drive the canvas.** Decided: human mode acts only as a person could, by real clicks at real places. The fit is the blocks on the outline's list of targets (`wb.snap`) and a click at a point. Medium.
- **A size and time budget for `wb.snap`.** Waits on a measured Windows run (the attended round).
- **Marks on the dashboard and ledger pages; `guide.walkthrough` and `demo` with `wb:` targets; the agent's lock-out of the Workbench window; a chat message with its own anchor.** Each is locked wording with the mechanism already built for the page (`wb.mark`, the walkthrough, the collab gate, chat). Each extends it to one more surface. Medium each. None needs Dan.

## 9. Capture, records and runs

- **Tier on every step.**
  - Decided: principle 19 names the levels: from outside only, an isolated script, scripts in the page, anything.
  - The registry has two tiers today (`human`, `control` in `src/registry/registry.ts`), and steps run in human or full mode per phrase.
  - The fit: the four levels as one setting on the master block, steps tagged with the level they need, the record noting it.
  - Large. The item says it "waits on the page-access levels", but principle 19 already names them, so it is not blocked on a decision.
- **The recorder and shield in an isolated world in every frame.** Decided; the way is shown by `src/driver-browser/domsnap.ts` (`Page.createIsolatedWorld`). Medium.
- **Composite C7: facts cached per node.** Decided as a design. Measure first: "heavy files are not optimized until they are measured".
- **Dashboard lazy loading.** **Needs Dan:** the dependency (sql.js-httpvfs or our own), as the item says.
- **Certificates: the Trust button.** Decided, and the library side is built (`net.trust`, the person only). Small: a button or a card that calls it as the person.

## 10. Platforms, by hand, tech debt

- **OCR on macOS, the macOS proxy, Mac CI, Wayland, Firefox shadow roots.**
  - These need a Mac, Linux or an upstream fix. The Firefox one is blocked in Playwright, as the item explains.
  - Dan's standing rule: targeted tests on Windows and Chrome, and Linux is not chased as a platform. So the Linux and Wayland items are parked, not open work.
- **To run by hand (Windows, attended).** Decided: run only when Dan asks, never in CI. Nothing to research; they wait for his session.
- **Tech debt.**
  - Splitting `src/steps/run.ts` and `grammar.ts` by verb family: large and mechanical.
  - Comments that carry dates and batch labels: decided ("they are history"). The leftover check could find them by pattern, as it finds history words. Medium, mechanical.
  - The Mac and Linux regressions: under the same platform rule.

## 11. Bugs

- **"A colon mid-sentence" on save.** Not reproduced. It needs Dan's steps when it happens again. Nothing to build.
- **Nothing on screen says a run is headless.** Decided: headless is a Playwright option at the project. The fit is the run strip showing "headless" while a run is hidden, read from the options in force. Small.
- **Two failing end-to-end tests** (`data48`, `valuestyles`).
  - Decided (a replaced form is deleted outright): a test of something that does not exist goes with it.
  - `data48` tests a Data list in the left panel that the Workbench does not have: the Data tree replaces it, so the test goes.
  - `valuestyles` waits for pills styled by where their value comes from: the value block with its reference picker (section 7) brings those styles back. Until then the test waits with it.
  - Small.

## 12. Order, if built

1. **Small, nothing to decide:**
   - the data parts of value types and the six kept parts (sections 1 and 2)
   - a verb way giving back the verb's result (4b)
   - the two hint rules (unused names, dead code)
   - the colour swatch, the tags switch and the Trust button
   - the headless mark
   - removing a query part with ×
   - the `data48` test going
2. **Medium, decided:**
   - the log block's colon form (3)
   - the one operand table (4d)
   - the reference picker on values (which brings back `valuestyles`)
   - adverbs from a phrase's menu
   - the lock block
   - "define … in …"
   - greying the tree and lighting slots
3. **Large, decided:**
   - the describe module's reader into the backbone
   - tiers on every step
   - Split with two canvases
   - human mode on the canvas
4. **Needs Dan:**
   - a data form for reading and making up values (1)
   - what a type changes about `above` and the rest (4c)
   - deleting `defineStep` (4e) and `remember` (6)
   - the gallery's look (5)
   - `where` (5)
   - the `letters only` word, and whether quote kinds go (5)
   - the Row's first cell (5)
   - real cases for data expressions and new call adapters (5)
   - the action colour palette (7)
   - the CC BY 4.0 licence (5)
   - the dashboard dependency (9)
   - SignPath and release builds (5)

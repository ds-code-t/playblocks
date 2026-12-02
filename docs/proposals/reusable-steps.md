# Reusable steps: pickleball phrase inventory, gaps, and a structured phrase-step block

Status: proposal for Dan. Nothing in the repo was changed. Written 2026-12-02.

Sources read:

- PlayBlocks `main`: `AGENTS.md`, `docs/design.md` (Reusable steps, Workbench, Phase 10 and 11 decisions), `docs/plan.md` (Phases 11, 18, 19, 20, 22, 23), `docs/proposals/data-model.md` and `docs/proposals/query-language.md` (their Decisions sections are treated as locked), `src/steps/grammar.ts`, `src/steps/run.ts`, `src/steps/grammar.test.ts`, `src/steps/ops.ts`, `src/describe/parse.ts`, `src/describe/categories.ts`, `src/workbench/site/blocks.js`, the phrase dialog in `src/workbench/site/app.js`, `src/workbench/spec.ts` (how `pb()` lines are recognized), `src/agent/drivestep.ts`.
- Pickleball `3.0.0` guidance docs (concept reference only): `dynamic-steps.md`, `nested-steps.md`, `block-conditionals.md`, `log-and-assert-steps.md`, `step-overrides.md`, `custom-element-definitions.md`, `reserved-element-names.md`, `key-parser-dsl.md`, `desktop-drivers.md`, `component-scenarios.md`, `object-registration.md`, `data-values-and-elements.md`, `verb-inventory.md`, targeted greps of `release-notes.md`. To confirm a few behaviors only, the phrase grammar nodes in `DefinitionContext.java`, the action and assertion enums, `ContextWords.java`, `SelectorTranslator.java` (desktop fields), and the consumer `.feature` files (as examples of real phrases). Nothing was copied; everything below describes behavior.

A note on Playwright terms used below, in plain words:

- A **locator** is Playwright's "recipe for finding an element". It is re-run every time it is used, so it waits for the element and survives page updates.
- A **frame locator / content frame** is how Playwright looks inside an `<iframe>` (a page embedded in a page). Ordinary locators never cross into an iframe on their own.
- A **dialog** is the browser's own `alert`, `confirm`, or `prompt` popup. Playwright closes these automatically unless a handler was set up *before* the popup appears.
- **Auto-waiting** means each Playwright action waits until its element is visible, enabled and still, so tests rarely need explicit waits.

---

## 0. Summary

- Pickleball's sentence language was large but irregular: word order was free (the action picked its elements by type), filler words were ignored, three quote styles meant three text rules, and conditions, loops, logging, assertions and data iteration all lived inside sentences. Desktop control had **no sentence vocabulary at all**; it was a set of CLI verbs plus API fields.
- PlayBlocks' grammar covers the core well. The headline gaps worth taking are: frames, tabs/windows, browser dialogs, drag and drop, a leading context phrase (`in the "Orders" Table, ...`), more checks (expanded, collapsed, required, empty, not ...), value comparisons (`equals`, `starts with`, `is greater than`), text match modes (`starting with`, `matching`), counts, `every` / `no`, a bare comma as a joiner, non-native dropdowns, a `Loading` category, and a boolean check (`pb.test`) for TypeScript `if` and `while`.
- Three bugs found along the way: `joinPhrases` rewrites `then` inside quoted values; `drivestep.ts` drops context (`in the "X" Table`) on desktop and snapshot runs; a project `defineStep` pattern is tried before the built-in grammar and can silently take over a built-in sentence.
- Actors (Dan's addition): pickleball had **no** actor concept in test steps (`user enters` worked only because unknown lowercase words were ignored; its "two-actor" docs are about a person and an agent sharing one page). Section 4 designs actors from scratch: named profiles in `actors.yaml`, recognized only as the subject before the verb and only from the registry, one Playwright browser context per actor with login reused through saved storage state, desktop actors as the way tests reach desktop apps, a subject dropdown plus an `as Alice` group block, and the actor on every step record.
- For the structured block, the recommendation is: **keep the spec as `await pb('sentence')`**, turn the grammar into data (one phrase schema that drives the parser, the formatter, the phrase table, and the block's dropdowns), make the parse lossless enough that every accepted sentence opens as a phrase block and saves back byte for byte, and open any sentence the grammar does not read as a "custom step" block (free text, kept verbatim). No structured call form, no hidden markers.

---

## 1. Pickleball's step phrase inventory

### 1.1 How a pickleball dynamic step was put together

| Aspect | Behavior | Quirk |
|---|---|---|
| Entry | A Gherkin step whose text starts with a comma: `* , click the "Submit" Button`. | The comma was the only thing marking "parse this as phrases". `IF:` blocks must not have the comma. |
| Element recognition | An element is one or more **capitalized words** (each at least two letters) with optional quoted text, ordinal, state and predicates in front of or after it: `the 2nd "Save" Button`. | Any unknown capitalized word still parsed and fell back to generic name/text matching, so typos did not fail at parse time. |
| Value recognition | A quoted string or a bare number that is **not** followed by a capitalized category word is a value: `"Ava"`, `3`, `1 second`. | Whether `"Ava"` is text-of-an-element or a value depended on the next word being capitalized. |
| Word order | The action found its operands by **type**, not by position: `enter "Ava" in the "Name" Textbox` and `overwrite "3" in the "Quantity" Textbox` both put the value first. | `dragAndDrop the "A" Button the "B" Button` had no joiner word at all. |
| Filler words | `the`, `a`, `then`, and subject words were tolerated: `user enters "x" for the "Date" Textbox` worked. | Made sentences forgiving but meant almost anything half-parsed. |
| Quote types | `"text"` normalized, case-sensitive; `'text'` normalized, case-insensitive; `` `text` `` exact, minimal normalization. The same applied to values and to `matches` patterns. | Quote style changed meaning, invisibly. |
| Plurals | `Buttons`, `Textboxes` are registered children of the singular. | |
| Phrase chain | Phrases separated by `,` (with a "settle" pause between), `;` (no pause), or `.`/`!`/`?` (later sentences become child steps). `and`, `or`, `then` were optional connectors. | Punctuation carried timing and nesting meaning. |

### 1.2 Action (operation) verbs

| Phrase | Meaning | Examples | Pickleball quirks |
|---|---|---|---|
| `navigate to` | Open a URL. | `* navigate to: URL.forms` | Not a comma phrase: a separate step with a colon. The text was a **config key first** (`URL.forms`), a literal URL only if the key was missing. Loads once. |
| `click` | Left click. | `, click the "Submit" Button` | Acted on **every** element the description matched (loops over matches), with a settle pause between, unless an ordinal narrowed it. |
| `double click` | Double click. | `, double click the "Interaction Target" Button` | Fell back to two clicks when the engine lacked a real double-click verb. |
| `right click` | Context click. | `, right click the "Row" Cell` | Fell back to one click on old engines. |
| `hover` / `move` / `move to` | Move the pointer over an element. | `, hover the "Menu" Button`, `, move to it` | `move` and `hover` are the same action. Used with `;` to walk menus without the settle pause. |
| `dragAndDrop` | Drag one element onto another. | `, dragAndDrop the "Drag Source" Button the "Drop Target" Button` | One camel-case word; two element operands with nothing between them. No offset form. |
| `enter` | Type text into a field, **appending** to its content. | `, enter "Ava" in the "First Name" Textbox` | Joiner `in` (also matched `into`, `for`). |
| `overwrite` | Clear then type. | `, overwrite "3" in the "Quantity" Textbox` | Value first, element second (unlike PlayBlocks). |
| `clear` | Empty a field. | `, clear the "First Name" Textbox` | |
| `select` | Choose an option in a dropdown. | `, select "Premium" in the "Account Type" Dropdown`, or `select` an `Option` element | The value could be a quoted label **or** an `Option` element (then it selected by index, or clicked a non-native option). |
| `press` | Send a keyboard expression. | `, press "CONTROL[A] BACK_SPACE" in the "Keyboard Input" Textbox` | Uses the key DSL (1.3). Letters-only expressions were typed rather than pressed. |
| `scroll` | Bring an element into view by wheel scrolling. | `, scroll the "Scroll Target" Button` | No `to`, no direction or amount form. |
| `wait` | Wait a duration, wait for an element, or wait for `Loading` to be gone. | `, wait 1 seconds`, `, wait the "Submit" Button, or 2 minutes`, `, wait Loading` | `, or <time>` is a **soft** limit (continues silently when time runs out). A run-wide cap always hard-fails. A number word (`two`) is not a duration. |
| `save` | Store a value under a key. | `, save "Ava" as "customerName"`, `, save the Step Duration as "d"` | Saving the same key again added a history entry. A `Match` element extracted regex matches before saving. |
| `attach` | Upload an existing file into a file input. | `, attach the InternalFileInput "customers.yaml"` | Needed a special `InternalFileInput` category. |
| `create and attach` | Create a temporary file, then upload it. | `, create and attach the InternalFileInput "note.txt"` | |
| `switch` | Switch to a browser window or tab. | `, switch the New Window`, `, switch the Previous Window` | Window pickers are element names: `New`, `Previous`, `Next`, `First`, `Last`, `Index`, `Title`, `Url` + `Window`. |
| `close` | Close an HTML component by clicking its configured `Close Button` inside it. | `, close the "Dismissible Notice" Test Panel` | Not a window close. Depended on the project overlaying `Close Button`. |
| `accept` / `dismiss` | Handle an open `alert` / `confirm` / `prompt`. | `, accept the Alert`, `, dismiss the Alert` | No phrase to type into a prompt (Java only). Waited 2 seconds before accepting. |
| `run step` | Run a step text given as a value. | `, run step "<nextStep>"` | Step text resolved from a value, run as a child. |
| `N times` | Repeat the action. | `, save "tick" as "k" 3 times` | Stops at the first failure. |
| Internal browser actions | Navigate, refresh, back, forward, maximize, set window size, clear cookies. | (driver config `postActions`) | Hidden-prefix steps used by browser configuration, not author phrases. |

### 1.3 Keyboard expressions (the `press` value)

| Syntax | Meaning | Example | Quirks |
|---|---|---|---|
| space | Finish one key or group, then the next. | `A B C` | A space is a separator, not the Space key (`SPACE` is). |
| `+` | Press together, release in reverse. | `A+B`, `CONTROL+SHIFT` | |
| `KEY[ ... ]` | Hold the key(s) before `[` while running the inner sequence. | `CONTROL[A]`, `CONTROL+SHIFT[A+B C+B]`, nested `CONTROL+SHIFT[A B ALT[A B]]` | Nesting allowed. |
| Key names | Selenium names, any case: `CONTROL SHIFT ALT ENTER TAB BACK_SPACE DELETE ESCAPE ARROW_LEFT ... HOME END SPACE`. | `Enter`, `enter`, `ENTER` | Multi-letter tokens are always key names, so `hello` must be written `h e l l o`. Unknown names fail. |

### 1.4 Context phrases (where to look)

Pickleball wrote context **in front of** the action, as its own comma-separated phrase, and it applied to the next lookup(s):

| Phrase | Meaning | Examples | Quirks |
|---|---|---|---|
| `in`, `from`, `for`, `on`, `of` | Look inside the anchor element. | `, in the "Secondary Queue" Test Panel, click the "Approve" Button`; `, from the "Results" Table, ensure the 2nd Row contains "Approved"` | Five spellings for one meaning. Became `anchor >> target` in the engine query. |
| `inside`, `within` | Inside the anchor (box fully inside). | `, inside the "Primary Queue" Test Panel, click ...` | Same as `in` for lookups, a geometric `inside` in engine queries. |
| `after`, `following` / `before`, `preceding` | Document order relative to the anchor. | `... Button after the "Billing" Section` | Document order, never visual position. |
| `near`, `next to` | Center distance at most 150 px. | `... Textbox near "Email"` | |
| `above`, `below`, `left of`, `right of` | Visual relations (engine queries). | `... Button below the "Totals" Section` | Needed box geometry from the engine. |
| `between A and B` | Center inside the box between two anchors. | `... Button between the "A" Button and the "B" Button` | Missing second anchor is an error. |
| Stacked contexts | Several `in` phrases nest. | `, in the "Secondary Queue" Test Panel, in the "Inner Queue" Test Panel, click ...` | |
| `in any parent` | Search every ancestor context already on the chain. | `..., in any parent, click the "Approve" Button` | |
| `with local context` / `with all contexts` | Trailing switches: do not search all contexts / search all. | `, wait Loading with local context` | |
| Context passed to children | A parent step ending in `:` passes its condition **and** its page context to its children; `?` passes only the condition. | `, in the "Decision Panel" Test Panel, if the "Submit" Button is enabled:` | |
| Frames | A category registered as an iframe or shadow host (`registerIframe("App Frame")`) switches into it when used as context. A step restores the frame it started in. | `, in the "App Frame" IFrame, click ...` | Frames were categories with flags, not words. |
| Windows | Selected with `switch` (1.2), not with context. | | |
| `Loading` | Built-in category that scans the current document, the top document, all frames and open shadow roots, ignoring the phrase's context. | `, wait Loading` | A match in another frame counts for waits and presence only; acting on it fails. |

### 1.5 Element phrases

Shape: `[every|any|none of] [first|last|2nd|#2] [state] ["text"] Category [predicates] [with <attr> <predicate>] [with look <prop> <predicate>]`.

| Part | Meaning | Examples | Quirks |
|---|---|---|---|
| Category | One or more capitalized words. Built-ins: `Button`, `Submit Button`, `Close Button`, `Link`, `Textbox`, `Date Textbox`, `Textarea`, `Dropdown`, `Option`, `Radio Button`, `Checkbox`, `Toggle`, `Text`, `Icon`/`Image`, `Menu`/`Menu Item`, `Modal`/`Dialog`, `Tab`/`Tab Panel`, `Section`/`Question`, `Expandable Section/Header/Icon`, `Table`, `Row`, `Header`/`Header Row`, `Cell`, `Column`, `Field`, `IFrame`/`Frame`, `Loading`. | `the "Save" Button`, `"Starter Plan" Product Card` | Projects added categories in Java (`category(...).addBase(xpath)`, `inheritsFrom`, `and`/`or` fragments sorted by specificity, `combined(...)` engine clauses, flags) or YAML files. Unknown capitalized words still parsed. |
| Quoted text | The element's visible text or name. | `"Save"`, `'save'`, `` `Save` `` | Meaning set by quote style (1.1). `"Forms Playground" Text` without `the` is fine. |
| Ordinal | Which match. | `first`, `last`, `2nd`, `#2`, `every 2nd` | `every 2nd` picks every second match. |
| Selection | How many must match. | `every` (act on all), `any` (none is fine, do not fail), `none of` / `no` (expect none) | `any` turned a missing element or alert into a no-op. |
| State (prefix) | Filter by state. | `checked`, `unchecked`, `selected`, `enabled`, `disabled`, `expanded`/`open`, `collapsed`/`closed`, `required`, `non-required`, `empty`, `blank` | `un`/`non-` prefixes accepted. |
| Text predicates | How the quoted text matches. | `the Button containing "Sav"`, `starting with "Acc"`, `ending with`, `equaling`, `matching "Save.*"` | `matching` is a **full** Java regex match (changed in 2.1.16). Quote style applies (single quotes ignore case). |
| Attribute predicates | Filter by an HTML attribute. | `with id attribute`, `with id noattribute`, `with class containing "x"` | Attribute name lowercase, then a predicate or `attribute`/`noattribute`. |
| Look predicates | Filter by computed style. | `with look color equaling red`, `with look opacity greater than 0.5` | Turned into the engine's `look=` stage; failed without the engine rather than being ignored. |
| `it` | The element named by an earlier phrase. | `, if the "Submit" Button is displayed, click it` | Walked back through earlier phrases **and parent steps** to find one that fits the action. Quoted `"it"` is text. |
| Reserved: window pickers | `Window`, `New Window`, `Previous Window`, `Next Window`, `First/Last/Index/Title/Url Window`, `Browser Tab`, `Address Bar`, `Browser`. | `, switch the New Window` | `Url` alone is an HTML element; `Url Window` is a picker. |
| Reserved: `Alert` | The open browser dialog (its text). | `, accept the Alert`, `, ensure the Alert contains "Saved"` | |
| Reserved: step state | `Step Repetition`, `Step Duration` (anything else starting with `Step` is an error). | `, until the Step Repetition is greater than 3:` | Used for loops. |
| Reserved: data elements | `Data Table`, `Data Row`, `Data Column`, `Data List`, `Data Cell`, `Data Entry`, `Data Header`, `Data Value`, `Doc String`, `Map`, `List`, `Set`, `Multimap`, `JSON Data`, `YAML Data`, `XML Data`, `JSON String`, ... | `, in the "<rows>" Data Table, for every Data Row:` | Turned sentences into a data-query language. |
| Reserved: time | `Time`, `Time Range`, `Duration`; units `second ... year`. | `1 second`, `5 minutes` | |
| Reserved: `Match` | A regex applied to a value, for `save`. | `, save the first "\d+" Match of ... as "n"` | Positions picked which match. |

### 1.6 Value phrases

| Phrase | Meaning | Examples | Quirks |
|---|---|---|---|
| Quoted value | Text. | `"Ava"`, `'ava'`, `` `Ava` `` | Quote style changes comparisons. |
| Bare number | Number. | `3`, `0.5` | |
| Number + unit | Duration or typed value. | `2 minutes`, `1 second`, `5 text`, `3 integer` | Units included `number`, `integer`, `decimal`, `color`, `text`. |
| Template reference | Resolved before parsing. | `"<customer.city>"`, `"<$DateTime:now format: uuuu>"`, `<{ 1 + 2 }>` | `<...>` templates had their own directive and expression languages. |
| Value modifiers | Transform an element's or value's content. | `count of "<rows[]>" List`, `length of`, `uppercase of`, `lowercase of`, `value of Data Entry with key equaling "x"` | Written as `<modifier> of <element>`; several could stack. |
| `true` / `false` | Booleans for truthiness checks. | `IF: false` | A lone `false` phrase is a truthiness check. |
| `times` suffix | Repeat count. | `3 times` | |

### 1.7 Assertion phrases

| Phrase | Meaning | Examples | Quirks |
|---|---|---|---|
| `ensure` | Hard check (fails the step). | `, ensure the "Submit" Button is enabled` | |
| `verify` | Soft check (records the failure, continues). | `, verify the "Warning" Text is not displayed` | |
| State checks | `is displayed` / `is present`, `exists`, `is selected` / `is unselected`, `is checked` / `is unchecked`, `is on` / `is off`, `is enabled` / `is disabled`, `is required` / `is non-required`, `is expanded` / `is collapsed`, `is blank`, `has value` / `has no value`, `is true` / `is false` | `, ensure the "Receive Updates" Checkbox is on` | `exists` on an element = present; on a value = non-null and not an empty reference. `present` was rewritten to `displayed`. |
| Negation | `not` inside the check. | `is not displayed`, `does not contain` | |
| Comparisons | `equals`, `contains`, `does not contain`, `starts with`, `ends with`, `matches`, `is less than`, `is less than or equal to`, `is greater than`, `is greater than or equal to` | `, ensure "<total>" equals "12"`, `, ensure 5 is greater than 1`, `, verify "<key1>" starts with "valA"` | Comparisons worked on values **and** element text. `matches` is a full regex match. Keep one comparison per phrase. |
| Default `is` | `<element> is <element>` means equals. | | |
| Date margin | `equals ... within a margin of 5 minutes` | `, verify "2026-07-20T23:45:00Z" equals "2026-07-20T23:49:00Z" within a margin of 5 minutes` | Only when both sides parse as dates. |
| Plural subjects | One check over several elements. | `, ensure the "Agree" Checkbox, the "Submit" Button, and the "Refresh" Button are displayed` | Natural-language inheritance (1.10). |
| `ASSERT:` / `SOFT ASSERT:` | Uppercase short forms; `|` separates clauses, `||` is OR inside a clause. `ASSERT` stops at the first failing clause; `SOFT ASSERT` logs every failing clause and never throws. | `* ASSERT: 1 < 2 | "A" equals "A"` | `SOFT ASSERT` kept the scenario green; `verify` and `SOFT FAIL SCENARIO` did not. Three different "soft" meanings. |

### 1.8 Conditionals and loops

| Phrase | Meaning | Examples | Quirks |
|---|---|---|---|
| Inline `if` / `else if` / `else` | Branch inside a comma step; siblings at the same level form a chain. | `, if the "Submit" Button is enabled, click it`; `, else if ..., click ...`; `, else save "none" as "r"` | A false `if` never fails. |
| `?` ending | Implicit `if`; passes the condition, not the page context, to children. | `, the "Case Found" Text is displayed?` | |
| `:` ending | Passes condition and page context to children. Children nest with leading colons (`:`, `::`, `:::`). | | A falsy parent skips all children; siblings still run. |
| Block `IF:` / `ELSE-IF:` / `ELSE:` | Uppercase block form, inline with `THEN:` or with colon children. | `* IF: 5 == 1 THEN: , click ... ELSE: , click ...` | No comma before `IF:`. A plain step between `IF:` and `ELSE:` does not break the chain. |
| Expression conditions | `== != < <= > >= && || !`, parentheses, `?:`, trailing `?` truthiness, functions `bool`, `firstNotBlank`, `firstNotEmpty`, `firstNotNull`, `getBool`. | `* IF: (1 < 4 && 6) \|\| false THEN: ...` | Lazy: an untaken side is never resolved. Truthiness rules: `""`, `0`, `"0"`, `"no"`, `"null"`, `false`, a missing reference are false. |
| `until` | Loop: block form (body as children, 400 ms pause), inline form (phrases after it repeat). | `, until the Step Repetition is greater than 3:` | `is 3` runs the body twice. Run-wide caps (`pkb_stepRepeatMaxCount`, `pkb_stepMaxTime`) always hard-fail. |
| Data loops | Iterate data elements. | `, for every 2nd "<lists[]>" List:`, `, in the "<rows>" Data Table, for any Data Row equaling "x":` | |
| `N times` | Repeat a phrase. | `3 times` | |
| Scenario flags | `ALWAYS RUN`, `RUN IF SCENARIO FAILED / SOFT FAILED / HARD FAILED / PASSING / FINISHED`, with colon children or inline after the colon. | `* RUN IF SCENARIO FAILED: , save "x" as "y"` | Teardown inside the scenario text. |
| Failure control | `IGNORE FAILURES` (marks the next step), `LOG FAILURES BUT CONTINUE SCENARIO`, `... AND IGNORE FAILURES` suffix, `RETRY:` (re-run until pass, capped). | `* RETRY: , click the "Flaky" Button` | |
| Markers | `---startstep` / `---endstep` or custom `---name` run only part of a scenario. | | |

### 1.9 Save, log, data and composition phrases

| Phrase | Meaning | Examples | Quirks |
|---|---|---|---|
| `save <value or element> as "<key>"` | Store a value; element saves read its value or text. | `, save "Ava" as "customerName"`, `, save "<customer.city>" as "savedCity"` | Appends history; bare read gives the latest. |
| `save count of ... as` | Store a computed value. | `, save count of "<mapsJson[]>" Maps as "mapCounts"` | |
| `CLEAR SAVED VALUES[:k1,k2]` | Remove run-map values. | | |
| `MAP ... TO STEP MAP` etc. | Write to a named layer. | | Layer names inside step text. |
| `TRACE:` / `DEBUG:` / `INFO:` / `WARN:` | Log and continue. | `* INFO: starting checkout` | Invalid `<{...}>` in log text stays literal. |
| `ERROR:` / `FAIL:` | Log then hard-fail. | `* FAIL: ready state never reached` | |
| `FAIL SCENARIO "..."`, `SOFT FAIL SCENARIO "..."`, `END SCENARIO`, `END TEST` | Stop or fail the scenario. | | |
| `RECORD ENTITY: "<v>" as Type#id` | Record a business entity. | `* RECORD ENTITY: "<orderId>" as Order#latest` | |
| `RUN ...`, `SCENARIO:`, `COMPONENT:`, `RUN "key" COMPONENT SCENARIO: %tag` | Run another scenario or component, optionally saving its result under a key. | `* RUN COMPONENT SCENARIO: Reusable flows.Save customer` | Selectors by feature.scenario.marker or tag; tables of invocation rows. |
| `run step "<text>"` | Run a step text held in a value. | | |
| `DT:::a|b|` | Inline data table marker. | | |

### 1.10 Joiners and separators

| Joiner | Meaning | Example | Quirks |
|---|---|---|---|
| `,` | Next phrase, after a "settle" pause (focus, DOM updates, readiness). | `enter "Mia" in ..., select ..., and click ...` | Also separated context phrases from actions. |
| `;` | Next phrase **without** the settle pause. | `move to the "Products" Menu; move to the "Accessories" Menu Item; click ...` | For hover menus that close on focus change. |
| `.` `!` `?` then space | End of sentence; later sentences become child steps. | `save "a" as "x". save "b" as "y":` | |
| `and`, `or`, `then` | Optional words between phrases. | `, click it, and wait 1 seconds.` | `or` joined a soft time limit: `wait the "X" Button, or 2 minutes`. |
| Natural-language inheritance | A list of elements after one verb repeats the verb. | `click the "Refresh" Button, the "Agree" Checkbox, and the "Submit" Button` | Hard to read when long; the docs advise a new step. |
| `:` / `?` at line end | Children (1.8). | | |

### 1.11 Desktop and OS-specific phrases

Pickleball had **no desktop sentence vocabulary**. What it had:

| Mechanism | Behavior | Quirks |
|---|---|---|
| CLI verbs | `desktop attach --live [--name]`, `desktop launch --exe --name` (Windows only), `desktop query`, `desktop click`, `desktop type`, `desktop screenshot --name`, `desktop close`, `desktop walk`, `desktop list`. | Windows UI Automation (PowerShell), macOS Accessibility, Linux AT-SPI + `xdotool` (X11 only, Wayland refused). |
| Opt-in WebDriver desktop drivers | FlaUI.WebDriver, NovaWindows, WinAppDriver, Appium Mac2, chosen by `pkb_desktop_driver`. | Driver XPath was never exposed; queries ran on a canonical tree. |
| Phrase translation fields | A phrase could carry `source=desktop`, an image template (`image=template=<png>`), or OCR text (`image=ocr~="text"`), set through the API, not through words. | Same query string for browser and desktop, minus `frame`, `shadow`, `pierce`. |
| Desktop roles | Windows, buttons, documents mapped to the same role names as the web (`window`, `button`, `textbox`, ...). | Notepad's editor is a `Document`. |

### 1.12 Pickleball quirks worth remembering

1. Free word order and type-driven operands made sentences forgiving to write and hard to validate. A typo in a category still parsed.
2. Three quote styles carried three matching rules.
3. Punctuation carried timing (`,` vs `;`) and structure (`.` makes children).
4. Several overlapping "soft" ideas: `verify`, `SOFT ASSERT:`, `SOFT FAIL SCENARIO`, `IGNORE FAILURES`, `LOG FAILURES BUT CONTINUE`, `, or 2 minutes`.
5. Conditions, loops, data iteration and teardown all lived in sentences, each with its own truthiness and nesting rules.
6. Actions applied to every match by default; ordinals narrowed.
7. Reserved names (`Step ...`, `Data ...`, `Window`, `Alert`, `Match`, `Time`) shared the category namespace with HTML categories.

---

## 2. Gap table

### 2.1 What PlayBlocks has today

- **Actions:** `navigate to` / `go to` / `open` / `visit`, `click [on]`, `double click`, `right click`, `hover [over]`, `enter`/`type "x" into|in`, `overwrite <el> with "x"`, `clear`, `select "x" from|in`, `check`, `uncheck`, `press "Key" [on|in <el>]`, `scroll up|down [by N]`, `scroll to <el>`, `attach "file" to <el>`, `wait N seconds|ms`, `wait for <el> [to disappear|be hidden|go away]`, `save "v" as "k"`, `save <el> as "k"`, project sentences through `defineStep`.
- **Checks:** `ensure` (hard, `expect`) and `verify` (soft, `expect.soft`) with `is visible|shown|hidden|enabled|disabled|checked|unchecked|focused`, `contains`, `has text`, `has value`, `the title is|contains`, `the URL is|contains`.
- **Elements** (`describe`): `the|a|an`, ordinal (`first ... tenth`, `2nd`, `last`), states (`checked unchecked disabled enabled selected expanded collapsed required empty focused editable readonly`), one quoted text, category (built-in list mapped to ARIA roles, plurals, `registerCategory` with roles or CSS), `containing`/`with` (substring), `named`/`labeled`/`called` (ignored), relations after the head: `in`/`inside`/`within` (scope), `near`/`next to`, `after`, `before`, `above`, `below`/`under`, `left of`, `right of`. Text matches case-insensitively as a whole name; text fields also match by label and placeholder.
- **Joiners:** `, then`, `then`, `and then`, `and <verb>`; `it` is the previous phrase's element.
- **Modes:** human (real input, reveal collapsed parents) and full (fill, dispatch).
- **Driver-neutral path:** `drivestep.ts` runs the same plan through snapshots for desktop sessions (`step` op).

### 2.2 Bugs found while reading (worth fixing regardless of the rest)

| Bug | Where | Effect | Fix |
|---|---|---|---|
| `joinPhrases` runs `.replace(/\s+then\s+/g, ', then ')` over the whole joined text, quotes included. | `grammar.ts` `joinPhrases` | Confirmed: `enter "rain then sun" into the "Notes" Textbox` becomes `enter "rain, then sun" into ...` after a phrase-editor round trip. | Join phrase by phrase, inserting `, then` only at joiner phrases. |
| `desc()` rebuilds the description from words but drops `d.context`. | `drivestep.ts` | `click the "View" Link in the "Orders" Table` ignores the table on desktop and snapshot runs, and can hit the wrong element. | Use `formatDescription(d)` (which keeps context), or pass the parsed description through. |
| Project `defineStep` patterns are tried **before** the built-in grammar. | `grammar.ts` `parsePhrase` | A broad project regex can silently replace a built-in sentence. With blocks that guarantee "valid built-in syntax", this would make a block-built step run project code instead. | See open question 3. |
| A bare comma does not split phrases. | `splitPhrases` | `click the "Save" Button, click the "Next" Button` fails with "two texts". | Accept a comma followed by a verb word as a joiner. |
| `with` means "containing" inside an element, and is also the joiner of `overwrite <el> with "x"`. | `describe/parse.ts`, `overwrite` | Works today only because the overwrite regex is lazy; `overwrite the Textbox with "a" with "b"` is ambiguous. | Drop `with` as a synonym for `containing` (keep `containing`), or forbid it after `overwrite`. |
| States exist in the element grammar but the check grammar only knows eight of them. | `parsePhrase` | `ensure the "Menu" Button is expanded` fails to parse (confirmed). | Covered by gap G-C1. |

### 2.3 Gap table

"Take?" values: **Take** (worth adding), **Later** (worth it, after the basics), **Replaced** (a locked PlayBlocks decision covers it differently), **Drop** (not worth it).

#### Actions

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions that bear on it |
|---|---|---|---|---|---|
| G-A1 | `dragAndDrop A B` | none | **Take** | Common in boards and builders. Form: `drag the "Card 1" Item to the "Done" Column`. Human mode: mouse down, move in steps, mouse up (Playwright's `dragTo` does this). Desktop: driver drag when the driver has it, else press-move-release. | |
| G-A2 | `switch the New/Previous Window` | none | **Take** | Popups and new tabs are common (OAuth, "open in new tab"). Forms: `switch to the new Tab`, `switch to the "Checkout" Tab` (by title), `switch to the previous Tab`, `close the Tab`. `pb()` keeps a current page per test; switching changes it. In plain terms: Playwright gives each tab its own `page` object, and PlayBlocks would swap which one `pb()` uses. | |
| G-A3 | `accept` / `dismiss the Alert` | none | **Take** | Playwright closes `alert`/`confirm`/`prompt` automatically unless a handler is set **before** the popup opens, so an `accept` phrase after the click would be too late. Forms: `accept the next Dialog`, `dismiss the next Dialog`, `accept the next Prompt with "Ava"` (better than pickleball: prompt text is supported), and a chained form `click the "Delete" Button and accept the Dialog` that the runner arms before the click. Check: `ensure the Dialog says "Saved"` reads the captured message. | |
| G-A4 | `close the "Notice" Test Panel` (clicks its close control) | none | **Later** | Useful but needs a per-category "close control" definition. Form: `close the "Notice" Dialog`; a category may name its close control with a query (query-language decision 6 field). | Query decision 6 (category `query` field). |
| G-A5 | `create and attach` | `attach "file" to <el>` | **Later** | Playwright can upload in-memory content. Form: `attach a file "note.txt" containing "hello" to the "Upload" Button`. | |
| G-A6 | `move` / `move to` = hover | `hover [over]` | **Take** | Cheap alias. | |
| G-A7 | `scroll the <el>` | `scroll to <el>` | **Take** | Cheap alias. | |
| G-A8 | `press "CONTROL[A B]"` hold groups, any-case key names, sequences | `press "Control+A"` (Playwright names, case-sensitive) | **Take part** | Take: key names case-insensitive (`enter` → `Enter`), space-separated sequences (`press "Control+A Backspace"`), `press "Tab" 3 times`. Drop hold groups `X[...]` (rare; chords cover it). Desktop: same key names mapped by the driver. | |
| G-A9 | `enter` without element (typing into the focused element) | `type` is an alias of `enter ... into` | **Take** | Needed for rich editors and desktop documents: `type "hello"` types into whatever has focus. | |
| G-A10 | `select` an `Option` element; non-native options | `select "x" from <el>` uses Playwright `selectOption`, which only works on a native `<select>` | **Take** | Many apps use custom comboboxes. When the target is not a native select, open it the way a person would (click) and click the option by name. Also `select "a", "b" from` for multi-select. | |
| G-A11 | Every match by default; `every` | First (ambiguity is an error when relations sort nothing) | **Take `every` only** | Keep "one element unless you say otherwise" (safer). Add `click every "Remove" Button`, `uncheck every Checkbox in the "Filters" Region`. | |
| G-A12 | `any` (no failure when missing) | none | **Replaced** | Use `if (await pb.test('the "Cookie" Button is visible')) await pb('click it')`-style code (G-L1), which is plain TypeScript. | design.md: conditions are TypeScript. |
| G-A13 | `N times` on any action | none | **Drop** (except `press`) | A TypeScript `for` loop (a loop block) is clearer. | design.md. |
| G-A14 | Internal back, forward, refresh | none | **Take** | `go back`, `go forward`, `reload the page`. Cheap and common. | |
| G-A15 | `navigate to: URL.forms` config key | `navigate to "{{baseUrl}}/shop"` | **Replaced** | Keys and templates: `navigate to "{{urls.home}}"`. A value slot takes a data pill. | Data-model decisions 1, 11, 15. |
| G-A16 | `run step "<text>"` | none | **Replaced** | The built-in run step (`run {{nextStep}}`, run and come back) is its own block. The phrase grammar may accept `run "<target>"` so the sentence form exists for agents, but the Workbench shows it as the run block. | Data-model decision 18. |
| G-A17 | `;` (no settle pause) | n/a | **Drop** | PlayBlocks adds no settle pause between phrases; Playwright's auto-waiting is per action. Nothing to switch off. |  |

#### Context

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions |
|---|---|---|---|---|---|
| G-X1 | Leading context phrase: `in the "Queue" Test Panel, click ...` | Context only after the element (`click the "Approve" Button in the "Queue" Region`) | **Take** | This is exactly Dan's "context phrase" slot. A leading `in <element>,` scopes **every following phrase in the same step** until another leading context. Example: `in the "Orders" Table, click the 2nd "View" Link, then ensure the "Status" Cell has text "Open"`. | |
| G-X2 | Frames as categories with flags | No frame support at all; locators do not cross iframes | **Take** | A `Frame` category (iframe elements by `title`/`name`/accessible name) whose use as context switches into the frame: `in the "Payment" Frame, enter "4242..." into the "Card number" Textbox`. Runtime: Playwright's content frame of the iframe locator. Snapshot/desktop path: the snapshot already records frames. | Query decision 8 (`>>` stages): a frame step is a `>>` boundary. |
| G-X3 | `from`, `for`, `on`, `of` as `in` | `in`, `inside`, `within` | **Drop** | In PlayBlocks `from` and `on` are already joiners (`select "x" from`, `press "Enter" on`). Adding them as context words makes sentences ambiguous. |  |
| G-X4 | `following`, `preceding` | `after`, `before` | **Take** | Cheap aliases. | |
| G-X5 | `between A and B` | none | **Later** | Rare; clashes with `and` as a joiner unless the parser treats `between ... and ...` as one unit. Better written as a query relation. | Query decisions 1, 7. |
| G-X6 | `in any parent`, `with local context`, `with all contexts` | n/a | **Drop** | Only needed because pickleball passed context across nested steps. PlayBlocks context lives in one sentence. | |
| G-X7 | Context passed to child steps (`:` endings) | n/a | **Replaced** | A component or group gets its scope from its own sentences; for a shared scope across many steps, a leading context per step or a component parameter. | design.md (components). |
| G-X8 | Windows as context | n/a | **Take** | `in the "Save As" Window, click the "Save" Button`. On desktop this scopes to that top-level window; in a browser it scopes to the page whose title matches (same as switching for one step). | |
| G-X9 | `Loading` all-contexts category and `wait Loading` | none | **Take** | Form: `wait for loading to finish` and a built-in `Loading` category (busy regions, progress bars, `aria-busy`). Searches the page and its frames. | |

#### Elements

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions |
|---|---|---|---|---|---|
| G-E1 | Text predicates `starting with`, `ending with`, `equaling`, `matching` (full regex) | exact (default, case-insensitive) and `containing` | **Take** | `the Button starting with "Save"`, `the Link matching "Order #\d+"`. Map to Playwright name regexes. `matching` is a full match, as in pickleball. | |
| G-E2 | Quote styles change matching | `"..."`, `'...'`, curly quotes all mean the same | **Drop** | Quote characters clash with JavaScript strings in a spec. Add an explicit word instead: `exactly "Save"` for a case-sensitive exact match. | Data-model decision 14 (one escaping rule). |
| G-E3 | `with id attribute`, `with class containing "x"` | none | **Replaced** | Query operands and the category `query` field. In a sentence: `the "Save" Button where "css=[data-test-id]"` (see 3.5). | Query decisions 1, 6, 8. |
| G-E4 | `with look color equaling red` | none | **Replaced** | Query color operands (`fg~#d32f2f<10`). | Query decisions 2, 3. |
| G-E5 | Categories defined by XPath fragments, `inheritsFrom`, sorted `and` fragments | `registerCategory(name, { roles, css })` | **Replaced** | One `query` field per category; edited as blocks. | Query decision 6, 8. |
| G-E6 | `every`, `none of` / `no` | none | **Take** | `click every ...` (G-A11) and `ensure there is no "Error" Text` / `ensure no "Error" Text is visible`. | |
| G-E7 | `every 2nd` | none | **Drop** | Rare; a loop is clearer. | |
| G-E8 | More built-in categories: `Textarea`, `Toggle`, `Date Textbox`, `Modal`, `Column`, `Header`, `Status Badge`-style text categories, `Close Button`, `Frame`, `Loading` | Good role-based list already | **Take part** | Add `Textarea` (role textbox multiline), `Toggle` (switch and toggle buttons), `Modal` (alias of Dialog), `Column` (column header plus its cells is hard; take `Column Header` only), `Frame`, `Loading`. | Query decision 6 (built-ins become queries). |
| G-E9 | Window pickers as element names (`New Window`) | none | **Replaced** | By the `switch to the new Tab` verb form (G-A2); no reserved element names. | |
| G-E10 | `Alert` element | none | **Replaced** | `the Dialog` / `the next Dialog` words in dialog phrases (G-A3). | |
| G-E11 | Data elements, `Time`, `Match`, `Step Repetition` | n/a | **Replaced** | Data pills and functions (`{{ rows | count }}`, `{{ text | match("\d+") }}`), TypeScript loops. | Data-model decisions 10, 15. |
| G-E12 | `it` walking back through parent steps | `it` within one sentence | **Keep as is** | Cross-step `it` hides which element is meant. Within one sentence it is clear. | |
| G-E13 | Named selectors | none in sentences yet | **Take** | `the @checkout.saveIcon` refers to a named selector by key. A named selector stands for a whole element (no text or category added to it), to keep the grammar simple. | Query decision 6; data-model decision 1 (`.selectors` keys). |

#### Values

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions |
|---|---|---|---|---|---|
| G-V1 | `<ref>` templates, directives, `<{...}>` expressions | `{{...}}` inside quoted values | **Replaced** | Typed values and pills. A value slot is a pill: text, number, true/false, reference, function. A text slot writes `"..."` with `{{...}}` inside; a number slot writes a bare number. | Data-model decisions 10, 14, 15, 17. |
| G-V2 | `count of`, `length of`, `uppercase of`, `lowercase of` | none | **Take `number of` for elements; replace the rest** | `ensure the number of Rows in the "Orders" Table is 3` (Playwright `toHaveCount`) and `save the number of ... as "n"`. Length and case are pill functions. | Data-model decision 15. |
| G-V3 | Units (`2 minutes`) | `N seconds|ms` for `wait` only | **Take** | `seconds`, `milliseconds`, `minutes` in every duration slot (`wait up to 2 minutes for ...`). | |

#### Checks

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions |
|---|---|---|---|---|---|
| G-C1 | States: `expanded`, `collapsed`, `required`, `selected`, `on`/`off`, `blank`, `exists`/`present` | visible, hidden, enabled, disabled, checked, unchecked, focused | **Take** | Add `is expanded`, `is collapsed`, `is required`, `is selected`, `is read-only`, `is editable`, `is empty`, `exists` (attached, may be hidden), `is on`/`is off` (aliases of checked). | |
| G-C2 | Negation `is not ...`, `does not contain` | `hidden` only | **Take** | `ensure the "Error" Text is not visible`, `does not contain "x"`, `does not have value "x"`. Map to Playwright's `.not`. | |
| G-C3 | Value comparisons `equals`, `starts with`, `ends with`, `matches`, `<`, `<=`, `>`, `>=` | none (only element checks, title, URL) | **Take** | Checks on values: `ensure "{{total}}" equals "12.50"`, `ensure "{{count}}" is greater than 3`. Typed: numbers compare as numbers; text that looks numeric stays text unless asked (data-model 17). Also on element text: `ensure the "Total" Text starts with "$"`. | Data-model decisions 15, 17. |
| G-C4 | `within a margin of 5 minutes` | none | **Later** | Date checks via functions first. | |
| G-C5 | `ASSERT:` / `SOFT ASSERT:` with `|` clauses | `ensure` / `verify` | **Replaced** | Chain `ensure` phrases with `then`; `verify` is the one soft form. No third syntax. | |
| G-C6 | Plural subjects (`A, B and C are displayed`) | none | **Drop** | Blocks make repeated checks cheap; plural parsing fights the `and <verb>` joiner. | |
| G-C7 | `ensure the Alert contains` | none | **Take** with G-A3 | `ensure the Dialog says "Saved"`. | |
| G-C8 | Title/URL checks | `the title is|contains`, `the URL is|contains` | **Extend** | Add `starts with`, `ends with`, `matches` here too. | |

#### Conditions, loops, logs, composition

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form | Locked decisions |
|---|---|---|---|---|---|
| G-L1 | Inline `if`, `?` endings, `IF:` blocks, phrase conditions | `if` block with a code condition | **Take a boolean check** | Keep conditions in TypeScript (design.md), but give them the sentence language: `pb.test('the "Error" Text is visible')` returns `true`/`false` without failing (optional `{ timeout }`, default short). The `if` block's condition slot accepts a check-phrase block that writes `await pb.test('...')`. | design.md "Conditions and loops are ordinary TypeScript". |
| G-L2 | `until` loops, `Step Repetition`, `Step Duration` | loop block | **Replaced** | `while (!(await pb.test('...')))` with a counter, or `expect.poll`. A loop block template "repeat until <check> (at most N times)" writes that code. | design.md. |
| G-L3 | `ALWAYS RUN`, `RUN IF SCENARIO FAILED`, teardown | none | **Replaced** | Playwright's `test.afterEach` and `try`/`finally`; blocks for both later. | AGENTS principle 3. |
| G-L4 | `IGNORE FAILURES`, `LOG FAILURES BUT CONTINUE` | `verify` | **Replaced** | `verify` (soft) or `pb(s, { soft: true })` for actions; `try`/`catch` for anything else. | |
| G-L5 | `RETRY:` | none | **Replaced** | Playwright's `expect(...).toPass()` around a group; a block for it later. | |
| G-L6 | `INFO:` / `WARN:` / `ERROR:` / `FAIL:` | none in sentences | **Replaced** | A small `log` library call (`log.info('...')`, recorded in the run record) with its own block, not a sentence verb. Logs are blocks per principle 14. | AGENTS principles 11, 14. |
| G-L7 | `FAIL SCENARIO`, `END SCENARIO`, `END TEST` | n/a | **Drop** | Playwright's `test.fail`, `test.skip`, `return`. | |
| G-L8 | `RUN COMPONENT SCENARIO`, `SCENARIO:`, `RUN "key" ...` | components, component-call blocks | **Replaced** | Components and the run step; results by name. | Data-model decisions 18, 20. |
| G-L9 | `save ... as` to a named map; `CLEAR SAVED VALUES` | `save ... as "k"` into the caller's scope | **Take the target, drop clear** | `save the "Order ID" Text as "id" to the test` (targets: step, parent, test, run, override). Plain form saves to the current step. | Data-model decisions 5, 6, 9. |
| G-L10 | `RECORD ENTITY: "<v>" as Type#id` | entity call | **Later** | Optional phrase `record "{{orderId}}" as an Order` that writes the same entity call. | AGENTS "Run records". |
| G-L11 | Step metadata via tags and keys | none on `pb()` | **Take** | `pb(sentence, { name: 'createOrder', tags: ['orders'] })`; the phrase block edits these in its options. | Data-model decision 20. |

#### Joiners

| ID | Pickleball | PlayBlocks today | Take? | Why |
|---|---|---|---|---|
| G-J1 | `,` between phrases | only `then` / `and <verb>` | **Take** | Natural and already what people type. Canonical writer output stays `, then`. |
| G-J2 | `;`, `.` | n/a | **Drop** | No timing or nesting meaning in PlayBlocks. |
| G-J3 | `or <time>` soft limit | n/a | **Replaced** | `wait up to 2 minutes for the "X" Button` (fails at the limit), or `pb.test('...', { timeout: 120_000 })` when timing out is acceptable. |
| G-J4 | Natural-language inheritance | n/a | **Drop** | |

#### Desktop and driver neutrality

| ID | Pickleball | PlayBlocks today | Take? | Why, and the PlayBlocks form |
|---|---|---|---|---|
| G-D1 | No desktop sentences; CLI verbs only | The same sentences run on desktop through the `step` op | **Keep PlayBlocks' approach** | One vocabulary for both. A verb that a driver cannot do fails with `E_UNSUPPORTED` naming the driver. |
| G-D2 | `desktop launch --exe`, `desktop attach --name` | agent operations | **Take as phrases, desktop only** | `open the "Notepad" App`, `switch to the "Untitled - Notepad" Window`, `close the "Notepad" Window`. Browser sessions reject them. |
| G-D3 | Image template and OCR operands | Query-language decision 2 (picture operands always available) | **Replaced** | `the element where "image=icons/save.png@0.8"` or a named selector. |
| G-D4 | How a test reaches a desktop | Tests have `page`; desktop runs through the `step` op only | **Open question 8** | `pb()` needs a way to target a desktop session inside a Playwright test. |

---

## 3. A structured phrase-step block

### 3.1 What Dan asked for

- A block that locks a reusable step into valid syntax using dropdowns.
- The person chooses a phrase slot type: a **context** phrase (where in the DOM or desktop), an **action** phrase, an **element** target, a **value**, a **check**.
- Each slot offers only the keywords that are valid at that position.
- Element slots take a category plus text, and can take a query block.
- Value slots take data pills.
- One block for browser and Windows/desktop.
- A block-built phrase step is always valid. Text typed by hand that does not match the grammar is just a custom step and is not resolved into a reusable step.

### 3.2 First move: the grammar becomes data

Today the grammar is a list of regular expressions in `parsePhrase`, a separate formatter (`phraseOf`), a hand-written example table (`PHRASES`), and a phrase dialog that edits free text. A block cannot offer "only valid keywords" unless the valid keywords are data it can read.

Proposal: one **phrase schema** in `src/steps/`, a plain object exported by the steps module, that everything else derives from:

| Derived from the schema | Used by |
|---|---|
| The parser (sentence → plan) | `pb()`, `runSentence`, `drivestep.ts`, `parse` op |
| The writer (plan → sentence) | the block, the phrase editor, recording |
| The phrase table (`PHRASES`) | the `phrases` op, tests |
| Dropdown option lists per slot | the Workbench block |
| Driver support per verb | the block's warnings, `E_UNSUPPORTED` errors |

The schema has four parts:

1. **Slot kinds.** `context`, `action`, `element`, `value`, `check`, `save-target`, `joiner`. Each value slot has a value type: `text`, `number`, `duration`, `url`, `keys`, `file`, `option`, `key-name`.
2. **Verb signatures.** For each verb: its words and accepted aliases, then its slots in order, with the joiner words between them, which slots are optional, and which drivers support it. For example (written as a table, not code):

   | Verb | Words (first is canonical) | Slots in order | Drivers |
   |---|---|---|---|
   | navigate | `navigate to`, `go to`, `open`, `visit` | value:url | browser |
   | click | `click`, `click on` | element | both |
   | double click | `double click`, `double-click` | element | both |
   | right click | `right click`, `right-click` | element | both |
   | hover | `hover over`, `hover`, `move to` | element | both |
   | enter | `enter`, `type` | value:text, `into`/`in`, element | both |
   | type | `type` | value:text (focused element) | both |
   | overwrite | `overwrite` | element, `with`, value:text | both |
   | clear | `clear` | element | both |
   | select | `select` | value:option (one or more), `from`/`in`, element | both |
   | check / uncheck | `check` / `uncheck` | element | both |
   | press | `press` | value:keys, optional (`on`/`in`, element), optional (number `times`) | both |
   | scroll | `scroll up`/`scroll down` | optional (`by`, number) | both |
   | scroll to | `scroll to`, `scroll` | element | both |
   | drag | `drag` | element, `to`, element | both |
   | attach | `attach` | value:file, `to`, element | browser |
   | wait | `wait` | value:duration | both |
   | wait for | `wait for` | element, optional `to disappear`, optional (`up to`, duration) | both |
   | wait for loading | `wait for loading to finish` | none | both |
   | switch | `switch to` | `the new Tab` / `the previous Tab` / tab-or-window element | both (Tab: browser; Window: both) |
   | dialog | `accept the next Dialog` / `dismiss the next Dialog` / `accept the next Prompt with` value:text | | browser |
   | history | `go back`, `go forward`, `reload the page` | none | browser |
   | open app | `open the` value:text `App` | | desktop |
   | save | `save` | element or value, `as`, value:key-name, optional (`to`, save-target) | both |
   | check | `ensure` / `verify` | check | both |

3. **Check signatures.** A check is a subject plus a predicate plus, for some predicates, a value:

   | Subject | Predicates offered |
   |---|---|
   | element | `is visible`, `is hidden`, `is enabled`, `is disabled`, `is checked`, `is unchecked`, `is expanded`, `is collapsed`, `is focused`, `is required`, `is selected`, `is editable`, `is read-only`, `is empty`, `exists`, each with `not` where it makes sense; `has text`, `contains`, `starts with`, `ends with`, `matches`, `has value`, each with a value |
   | value (pill) | `equals`, `contains`, `starts with`, `ends with`, `matches`, `is greater than`, `is at least`, `is less than`, `is at most`, `is empty`, `is not empty` |
   | `the title` / `the URL` | `is`, `contains`, `starts with`, `ends with`, `matches` |
   | `the number of` element | `is`, `is greater than`, `is at least`, `is less than`, `is at most` (number) |
   | `there is no` element | (none) |
   | `the Dialog` | `says`, `contains` |

4. **Element grammar** (the existing `describe` grammar, made explicit): article, ordinal (`first`...`tenth`, `2nd`, `last`), states, text (one quoted text or pill), match mode (`exactly`, default, `containing`, `starting with`, `ending with`, `matching`), category (built-ins plus registered), `where "<query>"`, relations (`in`, `inside`, `within`, `near`, `next to`, `after`, `following`, `before`, `preceding`, `above`, `below`, `under`, `left of`, `right of`) each followed by another element; or `it`; or a named selector `@key`; or `every` in front for actions that allow many.

The parser stays hand-written for speed and good error messages, but it reads its keyword lists and verb signatures from the schema, so the block and the parser cannot drift apart. A test enforces the round trip (3.10).

### 3.3 The block, as a person sees it

One phrase-step block per `pb()` call. Each line of the block is one phrase. Lines are added with "+ phrase" and removed with "−". Mock-up:

```
┌ step ────────────────────────────────────────────────────────── ⚙ ┐
│ in      ( the  ▾ "Orders" ▾  Table ▾ )                          − │
│ click ▾ ( the 2nd ▾ "View" ▾ Link ▾ )                           − │
│ then  ensure ▾ ( the "Status" Cell ▾ )  has text ▾  ["Open"]    − │
│ + phrase                                                            │
└─────────────────────────────────────────────────────────────────────┘
writes:  await pb('in the "Orders" Table, click the 2nd "View" Link, then ensure the "Status" Cell has text "Open"');
```

How each line works:

- **Line kind dropdown** (the first word): `in` (context), an action verb, `ensure`/`verify` (check), `save`. The options are filtered by position: a context line only before the actions it scopes; `then` is added automatically between action and check lines; `save` can follow any action.
- **Action lines** rebuild their slots from the verb signature when the verb changes (Blockly's "mutator" pattern: the block changes shape and stores which verb it is). The joiner words (`into`, `with`, `from`, `to`) are fixed labels, never typed.
- **Element slots** are inputs that accept only element blocks (Blockly connection checks): the element block, a query block, a named-selector block, or `it` (offered only when an earlier line named an element).
- **Value slots** accept only pills of the right type (a duration slot will not take a text pill).
- **Optional parts** (`on <element>` for press, `up to` for waits, `to the test` for save) appear as greyed placeholders that become real when filled.
- **Collapsed view** shows the sentence as one line, as step blocks do today. **Code view** shows the `pb(...)` line.

### 3.4 The element block

```
( the [2nd ▾] [checked ▾] [ "Remember me" ] [exactly ▾] [Checkbox ▾]  [where ⟨query⟩]  [+ near ▾ (element)] )
```

- **Ordinal** dropdown: none, first ... tenth, last, a number field.
- **State** dropdown (multi-select): the `STATES` list, filtered by the category (a state the category's roles cannot have is greyed; today the runtime throws for this, see `run.ts`).
- **Text**: a text field, or a dropped text or reference pill (writes `"{{users.admin.name}}"`).
- **Match mode**: default (whole name, any case), `exactly`, `containing`, `starting with`, `ending with`, `matching`.
- **Category** dropdown: built-ins plus the project's registered categories, served by the `phrases` op (which today serves only `defineStep` patterns). If the category has no roles (a CSS-only category), states it cannot honor are hidden.
- **`where` query** (optional): accepts a query block from query-language decision 8 (operand blocks, AND/OR groups, NOT, `>>` stages, live counts). It narrows the category's matches (category AND query). With no category, it is the whole description: `the element where "role=button AND fg~#d32f2f<10"`.
- **Relations**: "+ relation" adds a row with a relation dropdown and another element slot.
- **Alternatives** in the same slot: a named-selector block (`@checkout.saveIcon`, picked from the key catalog) or `it`.

### 3.5 How queries and named selectors are written inside a sentence

Inside a sentence the query is quoted text after `where`: `the "Delete" Button where "bg~#d32f2f<12"`. The writer escapes inner quotes (`\"`) and the block never shows escapes, consistent with data-model decision 14. A named selector is written `@` plus its key, `the @checkout.saveIcon`, since keys are never file paths (principle 13). Both are new grammar; see open question 4.

### 3.6 Value slots and pills

- A **text** slot writes a quoted string. Its content is a text pill, a reference pill, or text with pills inside; all become `"..."` with `{{...}}` inside, so the sentence stays plain text (principle 13).
- A **number** slot writes a bare number (`scroll down by 600`, `press "Tab" 3 times`). A reference pill in a number slot writes `{{n}}` without quotes and is checked as a number when the sentence runs (data-model decision 15: conversion failure is an error naming the value).
- A **duration** slot is a number plus a unit dropdown (`milliseconds`, `seconds`, `minutes`).
- A **keys** slot offers a key picker (named keys and chords) as well as free text, validated against the key list.
- **Save names** are plain names (`as "orderId"`), with the target dropdown (`to the step`, `to the parent step`, `to the test`, `to the run`, `to the override`) from data-model decision 5.

### 3.7 One block for browser and desktop

- The same block and the same sentence work on both. Elements are described by role-based categories and text, which both the browser (ARIA roles) and Windows UI Automation (control types mapped to roles by the snapshot engine) provide.
- The block shows a small badge with the target of the session it is being built against (browser or desktop). Verbs the target cannot run (for example `navigate`, `attach`, `go back` on desktop; `open the "X" App` in a browser) stay selectable, because the sentence is still valid, but show a warning, and the runtime fails with `E_UNSUPPORTED` naming the driver.
- Context lines cover both: `in the "Payment" Frame` (browser), `in the "Save As" Window` (desktop window, or browser page by title).
- Live steps: while building against a session, the Workbench runs the line through the `step` op on that session and highlights what each element slot found, using the same counts the query blocks show.

### 3.8 The tension with AGENTS.md principles 3, 13 and 14

| Principle | What it requires | Where a structured block pulls against it |
|---|---|---|
| 3. Finished Playwright tests are the product | Specs run with `@playwright/test` and the Library alone. | Any block-only state (a hidden structure file, a marker that only the Workbench understands) would make the spec depend on the Workbench to mean what it says. The structure must be recoverable from the spec text alone. |
| 13. Plain files are the source of truth | The `.spec.ts` holds everything; Git shows every change. | If the block rewrites a sentence into a canonical form every time it is opened or saved, Git shows changes nobody made. If it keeps a parallel structured form, there are two truths. |
| 14. Blocks are a view; typed edits open as blocks | The block writes the same plain text, a typed edit opens as blocks, and text the blocks cannot represent opens as a read-only code block. | Dan's rule says text that does not match the grammar is "just a custom step". That fits principle 14 only if a custom step is itself a block (it is: today's `pb_step` text block), so nothing is lost and nothing is forced. The other risk: if the block can produce a sentence the parser reads differently (or not at all), the view and the file disagree. |

There is also a quieter tension: **"always valid" depends on project state.** A block built with the project category `Product Card` is valid only while `Product Card` is registered. If someone removes the category, the same text stops parsing. So validity is checked when a spec is opened and by a CLI check, not only when the block is built.

### 3.9 Options for how the spec encodes a phrase step

**Option A: the sentence, parsed strictly.** The spec keeps `await pb('in the "Orders" Table, click the 2nd "View" Link')`. The block is a view of the parse. Typed text that parses opens as a phrase block; text that does not opens as a custom step block.

**Option B: a structured call.** The block writes a TypeScript structure, for example `await pb.click(el('View', 'Link', { nth: 2, in: el('Orders', 'Table') }))` or `await pb({ in: ..., click: ... })`. The sentence is produced for reports.

**Option C: both.** The sentence plus a structured copy or a marker, for example `pb('...', { phrase: { ... } })` or a comment.

| Criterion | A: sentence | B: structured call | C: both |
|---|---|---|---|
| Spec reads like the test intent | Yes, the sentence is the test | No, readable only to developers | Yes, but noisy |
| Report titles | The sentence as written | Generated sentence (differs from the source) | Sentence |
| Agents writing tests | Easy: one string; `parse` explains errors | Need the API shape | Must keep two in sync |
| Validity guarantee | By the grammar plus a round-trip test | By TypeScript types (strong) | Can drift |
| Typed edits (principle 14) | Text either parses (phrase block) or not (custom step block) | Hand-written calls must be parsed as code; free text has no home | Mismatch between the two copies needs a rule |
| Git diffs (principle 13) | One line, small diffs | Larger, nested diffs | Double |
| Matches AGENTS "pb(...) sentences" and design.md | Yes | No, needs a decision change | Partly |
| Cost | Grammar must be lossless and unambiguous | New API surface per verb | Highest |

### 3.10 Recommendation: Option A, with five rules

1. **The text decides, nothing else.** A `pb('...')` sentence is a phrase step if and only if the built-in grammar parses it completely. No marker, no hidden state. The same rule holds for a person, an agent, recording, and the block. That is Dan's rule stated as a property of the text.

2. **The parse is lossless for every accepted spelling.** The parser records which alias was used for each keyword (`go to` vs `navigate to`, `click on` vs `click`, `the` vs `a`, `then` vs `, then` vs `,`), and the block stores it (the verb dropdown lists aliases as their own options, grouped under the canonical one). Writing the block back produces the same text, apart from whitespace and the quote character, and even those are kept by the existing rule that an unchanged block is written from its original text (design.md, Phase 10 decisions). New phrases and edited phrases use the canonical spelling. Result: opening and saving a spec never changes a line nobody edited (principle 13).

3. **Round-trip invariant, enforced by tests.** For every plan the schema can express: `parse(write(plan))` equals `plan`, and for every accepted sentence: `write(parse(s))` equals `s` up to whitespace. Tested over the phrase table and over generated combinations (every verb with each slot filled by representative values, including quotes, `then` and commas inside values, pills, relations and queries). The block calls the same writer and, while editing, the Workbench re-parses the written sentence and refuses to save if the plans differ (a guard against bugs, which the tests should make unreachable).

4. **Text the grammar does not read opens as a custom step block.** That is today's text step block, kept as is: it shows the sentence, saves it byte for byte, and, if a project `defineStep` pattern matches, shows the captured groups as editable slots. If nothing matches, it shows the parse error from the `parse` op (with its `fix`), and running it fails with `E_INPUT` as today. A "convert to phrase block" action re-parses after the person fixes the text. So: no text is lost, no text is forced into a structure it does not have (principle 14), and the spec stays ordinary Playwright code (principle 3).

5. **Validity is rechecked, not assumed.** `playblocks check` (or `spec.save`, which already validates) parses every `pb()` sentence with the project's categories and selectors loaded and reports sentences that no longer parse (for example a removed category), naming the file and line. In the Workbench such a block turns into a custom step block with a warning, rather than failing silently.

Spec shape details:

- `await pb('...')` and `const x = await pb('...')` stay the forms the Workbench writes. A second argument carries options when set: `pb('...', { name: 'createOrder', tags: ['orders'] })` (data-model decision 20). `spec.ts`'s step pattern grows to accept one object-literal argument; any other second argument keeps the line a code block.
- Template literals with `${...}` stay code blocks (today's rule). The block uses pills (`{{...}}`) for dynamic values instead.
- Recording writes canonical sentences, which open as phrase blocks.
- The `pb_if` block's condition slot accepts a check line, written as `await pb.test('the "Error" Text is visible')` (G-L1), which is plain TypeScript.

### 3.11 Trade-offs of the recommendation

| Gain | Cost |
|---|---|
| Specs stay one readable sentence per step; reports show exactly what the spec says. | The grammar must stay unambiguous as it grows. Every new keyword needs a check that it cannot be confused with text, joiners or other keywords (for example `from` and `on` are joiners, so they cannot also be context words). |
| No second source of truth; Git diffs stay one line. | Lossless parsing (aliases, articles, joiner spelling) is more work than a canonicalizing parser. |
| Agents and people write the same text the block writes; `parse` explains failures. | A sentence that is almost right becomes a custom step block, not a half-filled phrase block. The error message and "convert" action must be good. |
| Driver-neutral by construction: the plan, not the block, is what runs. | Desktop support of each verb must be declared and tested per driver. |
| The block can never write invalid syntax, and the tests prove the writer and parser agree. | The block depends on the project's registered categories and selectors, so the Workbench must load the project's registration code (or a declarative copy of it) to fill the dropdowns. Categories defined in YAML/JSON keys (data-model decision 1, query decision 6) make this easier than TypeScript-only registration. |

---

## 4. Actors: who is doing the step

**Superseded in part (Dan, 2026-12-02):** a step names an actor with the keyword `User` (`User Alice clicks ...`); a bare name at the start is no longer an actor. See `docs/design.md`, Reusable steps and Actors.

Added at Dan's request. An actor is a named profile ("Alice", "Bob", "Support Agent") with its own browser or desktop session, its own configuration, and its own credentials and login. A step can start with the actor's name: `Alice clicks the "Save" Button`. `I` means the default actor. Once an actor has been named, the following steps act in that actor's session until another actor is named, so the actor sets the context for the steps that follow.

### 4.1 What pickleball had

Searched the pickleball guidance docs for actor, persona, profile, user, role, credentials, login, storage state, and "as <name>"; checked the phrase grammar and the consumer features.

| Finding | What it actually was | Relevance |
|---|---|---|
| No actor or persona concept in test steps | Nothing in the phrase grammar, the docs, or the features names who performs a step. | Actors are new; nothing to carry over. |
| `user enters "x" for the "Date" Textbox` works | Only because the parser ignores lowercase words it does not recognize. `user` is filler, not a subject. Any lowercase word would have worked. | A warning, not a model: silently ignored subjects are what actors must not do. |
| One browser per scenario | The browser is a "registered object" built from the browser config (`pkb_browser`, for example `CHROME_HEADLESS` with constructor `CREATE_LOCAL_DRIVER` and cleanup `QUIT_LOCAL_DRIVER`), closed at scenario end. `Browser`, `Window`, `Browser Tab` are reserved element names. | No way to have two signed-in users in one scenario except by switching windows inside one browser profile, which shares cookies. |
| "Two-actor" in the docs | Means a person (human-tier helper) and an AI agent sharing one live page in the Workbench, each with its own run id and input lock. | Different concept (collaboration). PlayBlocks already covers it with shared control. |
| `context-new --storage-state=<file>`, `storage --get/--set`, `storage-state` | Agent CLI verbs that make an isolated browser context or load cookies and storage. Not usable from test sentences. | Same Playwright mechanism the actor design uses, but pickleball never tied it to a named user. |
| Credentials | Secret references (`env:NAME`, `prop:NAME`), secret fields masked in stores and logs; `net-auth --credential=<ref>` for HTTP auth (agent verb). | The secret-reference idea carries over; PlayBlocks already has the `secret:` template source. |
| Login reuse | A `login` component scenario run with `RUN COMPONENT SCENARIO` at the start of each scenario. | Login ran every time; no session reuse. |

### 4.2 Defining an actor

An actor is data, defined in a YAML or JSON file and referenced by key (principle 13, data-model decision 1). Recommended layout: a file named `actors.yaml` anywhere in the project, so each actor's key is `actors.<id>`.

```yaml
# actors.yaml
alice:
  name: Alice                 # the word used in sentences; defaults to the id, capitalized
  target: browser             # browser (default) or desktop
  browser:                    # passed to the actor's browser context
    baseURL: "{{urls.shop}}"
    locale: en-GB
    timezone: Europe/London
    viewport: { width: 1280, height: 800 }
    permissions: [clipboard-read]
  mode: human                 # optional; defaults to the project's playblocksMode
  credentials:
    user: alice@example.test
    password: "{{secret:ALICE_PASSWORD}}"   # never cleartext
  login:
    run: auth.login           # a flow (component) key, run with this actor as its input
    check: 'the "Account" Menu is visible'  # how to tell the saved login still works
    reuse: run                # run (default), test, or never
  color: "#2b7"               # for blocks, logs and the dashboard
bob:
  name: Bob
  credentials: { user: bob@example.test, password: "{{secret:BOB_PASSWORD}}" }
  login: { run: auth.login, check: 'the "Account" Menu is visible' }
ops:
  name: Ops
  target: desktop
  desktop:
    app: "C:/Program Files/Backoffice/backoffice.exe"   # launch, or
    window: "Backoffice"                                # attach by window title
```

- `I` is the **default actor**: with no actor file, it is the ordinary Playwright `page` the test already has, so existing tests do not change. A project can give `I` settings with an entry named `me` (its `name` stays `I`).
- Actor values are ordinary file data: `{{actors.alice.credentials.user}}` works anywhere. Inside the login flow, the actor is the flow's input, so the flow reads `{{actor.credentials.user}}` as a parameter (a value in the flow's step layer). No new data layer is needed, which keeps data-model decision 2 (the fixed layer list) intact.
- The override layer can change any actor setting for a run (for example a different `baseURL` in CI), per data-model decisions 2 and 3.
- Secrets are only references; the run record shows `******` (design.md templating; data-model decision 12).

### 4.3 Telling actor names from element names

Element categories are capitalized words (`Button`, `Product Card`), and actor names are capitalized too, so the grammar needs a firm rule. Four rules together make it unambiguous:

1. **Position.** An actor name is only recognized as the **subject**: the first words of a phrase, directly before the verb (`Alice clicks ...`, `then Bob ensures ...`). Element descriptions never come before the verb in PlayBlocks sentences, so the two never compete for the same position.
2. **Registry.** Only names in the actor registry (plus `I`) are subjects. A capitalized word followed by a verb that is not a registered actor is an error naming the known actors (`unknown actor "Alicia"; known: Alice, Bob, Ops`). Unlike pickleball, a lowercase subject such as `user enters` is an error with a fix ("name an actor or leave the subject out"), never silently ignored.
3. **No overlap.** An actor name may not equal a category name, a verb word, or a built-in keyword (`Button`, `Click`, `Then`, `Dialog`, `Tab`, `Window`...). The check runs when actors are loaded and in `playblocks check`, naming both definitions. Multi-word names (`Support Agent`) are allowed and matched longest first.
4. **Verb agreement.** After a named actor the verb takes the third-person form (`Alice clicks`, `Alice enters "x" into ...`, `Alice goes back`, `Alice presses "Enter"`); after `I` or no subject, the base form (`I click`, `click`). The phrase schema (3.2) stores both forms for every verb. Reading accepts either form (recorded losslessly, rule 2 in 3.10); writing uses the agreeing form. A sentence like `Alice the "Save" Button` cannot parse because no verb follows.

`it`, leading context lines (`in the "Orders" Table, ...`) and the dialog handler are kept per actor: `it` means the last element **this actor** named, and naming a different actor ends a leading context line. Checks may take a subject too (`Bob ensures the "New order" Text is visible`), which simply runs the check in Bob's session.

### 4.4 How "the current actor" flows through a test

- The **current actor** is a per-test value, starting as `I`.
- A subject in a phrase **sets** the current actor for that phrase and everything after it (Dan's "the actor sets the context for the steps that follow"): `Alice logs in` (a project sentence), then `click the "Cart" Link` runs as Alice.
- One sentence may switch actors between phrases: `Alice clicks the "Send" Button, then Bob ensures the "New message" Text is visible`. After it, Bob is current.
- **Scopes restore.** A group (`step(...)`), a component, and the run step (data-model decision 18, run and come back) start with the caller's current actor; an actor named inside them stays inside, and the caller's actor is restored when they end. So a reusable flow cannot leave the test acting as someone unexpected.
- The `actingAs` group (4.6) sets the actor for its body and restores afterwards.
- `pb.test()` (G-L1) runs in the current actor's session and also accepts a subject.

### 4.5 How actors map onto Playwright

Plain words first: a Playwright **browser** is one running browser program; a **browser context** is an isolated profile inside it, like a separate incognito window, with its own cookies, storage, and settings; a **page** is a tab in a context. **storageState** is a small file holding a context's cookies and local storage, which can be loaded into a new context to start already signed in.

| Concern | Design |
|---|---|
| Sessions | One browser per worker (Playwright already shares it). One browser context per actor per test, created the first time the actor acts, with the actor's `browser` settings. `I` uses Playwright's own `context` and `page` fixtures, so nothing changes for single-user tests. |
| Fixture | PlayBlocks' `test` gains an `actors` fixture (test-scoped, created lazily). `pb()` asks it for the current actor's page instead of the single registered page. Contexts are closed at test end. Plain `@playwright/test` code can still pass `{ page }`. |
| Login | On the actor's first use, if a saved storageState exists for this run and `login.check` passes in a fresh context, it is reused. Otherwise the `login.run` flow runs in that context and the state is saved. Default reuse is per run, shared across workers through a file with a lock so two workers do not log in the same user at the same moment. A failed check triggers one fresh login, then fails clearly. |
| Where login state lives | Under the results folder (`playblocks-results/.auth/<actor>.json`), never committed, never copied into run records or the project library, and deleted with the results. It holds session tokens, so it is treated like a secret. |
| Traces and screenshots | Playwright's trace and failure screenshots cover the built-in `context` only. The `actors` fixture starts tracing on each actor context when tracing is on, and takes a failure screenshot of every actor page that was used, labelled with the actor. |
| Modes | Human or full mode per actor (`mode`), defaulting to the project setting. Human input on two browser pages never collides, since each page has its own input. |
| Parallel runs | Each test gets fresh contexts, so tests stay isolated in the browser. Shared server-side accounts can still clash across parallel tests; per-worker accounts (`alice` becomes `alice-<worker>`) are a later option (open question 18). |

### 4.6 Desktop actors

- An actor with `target: desktop` gets a desktop session (launch `app` or attach to `window`) through the desktop driver, the same sessions the `step` op uses today (`runOnDriver`). This also answers how a Playwright test reaches a desktop (open question 8): `Ops clicks the "Approve" Button` runs on the Ops desktop session.
- Desktop "login" is an app-level flow (`login.run`), with no storage state to reuse; the session is kept per test (or per worker, if the app allows) instead.
- One screen has one mouse and keyboard: desktop actors in human mode are run one at a time, using the same "one actor drives input at a time" rule the Workbench already enforces (design.md, shared control). Two browser actors and one desktop actor can mix freely.
- Switching OS users is out of scope.

### 4.7 Blocks

Two ways to choose the actor, both writing plain text:

1. **Subject dropdown on the phrase block.** The first line of each action or check line gets a subject chip: `(current)`, `I`, then each registered actor. `(current)` writes no subject. The chip shows the actor's color.
2. **An "as Alice" group block** (C-shaped, like the group block) for a stretch of steps:

```
┌ as [Alice ▾] ───────────────────────────────┐
│ click the "Cart" Link                        │
│ ensure the "Total" Text has text "$12.50"    │
└──────────────────────────────────────────────┘
writes:
await actingAs('alice', async () => {
  await pb('click the "Cart" Link');
  await pb('ensure the "Total" Text has text "$12.50"');
});
```

`actingAs` is an ordinary Library function (so the spec runs without the Workbench, principle 3). It runs its body as one Playwright step titled `as Alice`, so reports fold it, and restores the previous actor when it ends. Use the group for long single-user stretches and subjects for back-and-forth between users (a chat between Alice and Bob, an approval handed from Alice to a manager). Inside an `as Alice` group the writer does not repeat `Alice` as a subject.

Readers also need to see who acts on a step that names nobody. The Workbench works out the current actor by walking back through the preceding blocks and shows a faded actor chip on each step without a subject. Where it cannot know (for example after an `if` whose branches name different actors) the chip shows `?`; the run log shows the real actor (4.8).

### 4.8 Run records, logs, and the log view

- Every step record carries the actor's key (`actor: "actors.alice"`) and the session it ran in. Steps keep their automatic key (file, line, sentence hash; data-model decision 8), so the actor does not change step identity.
- The run record lists the actors used in the test with their settings (secrets masked) and how each logged in (`login: reused` or `login: ran auth.login`), never the storage state itself.
- Screenshots, traces, and logs are labelled with the actor. Entities recorded during a step note the actor that touched them.
- The log view (data-model decision 16) shows actor chips on each step and can filter to one actor. The dashboard timeline can show one lane per actor, so the hand-off between users is visible, and filters by actor beside kind and tags (data-model decision 20). Actor is its own field, not a tag.
- Values saved while Alice acts go to the same layers as any save (data-model decisions 5 and 9), so Bob can read what Alice saved (`{{orderId}}`): that is the usual reason for a multi-user test. Each saved entry records the actor that saved it, and the log view's "jump to the step that set this value" shows that actor.

### 4.9 Interaction with the run step, the flow map, and agents

- The run step (data-model decision 18) runs its target as the current actor and accepts a subject: `Alice runs "checkout.payByCard"`. The target's own subjects apply inside it; the caller's actor is restored when it comes back.
- The flow map (data-model decision 19) can color steps by actor.
- Workbench sessions: `playblocks session start --actor alice` opens a session with Alice's settings and saved login, so live steps and recording act as Alice. The person can watch each actor's window; recording writes the subject when the person switches windows between actors.

---

## 5. Phased rollout (targeted tests per phase)

Each phase gets its detailed scope in `docs/plan.md` before it starts, as AGENTS.md requires. Phases 22 (query language) and 23 (data model) are already on the roadmap; dependencies are noted.

| Phase | Scope | Targeted tests |
|---|---|---|
| R1. Grammar as data, and fixes | Phrase schema; parser and writer read keyword lists and verb signatures from it; lossless alias recording; `PHRASES` derived from the schema; fix `joinPhrases` (quotes), `drivestep.ts` context, bare comma joiner, `with` ambiguity. No new vocabulary. | `grammar.test.ts`: every existing example still parses to the same plan; `write(parse(s)) == s` for every phrase-table example and alias; generated round trips (seeded, no new dependency); `then` and `,` inside quoted values survive a phrase-editor round trip; comma joiner. `drivestep` unit test on an offline snapshot fixture: `click the "View" Link in the "Orders" Table` picks the link inside the table. Existing `steps.e2e.ts` unchanged. |
| R2. Vocabulary batch 1 (no new runtime mechanics) | Checks: more states, `not`, value comparisons (typed), text-match modes, `number of`, `there is no`, title/URL predicates. Aliases: `move to`, `scroll <el>`, `following`/`preceding`. `type "x"` into focus; key-name normalization, key sequences, `press ... N times`; `go back` / `go forward` / `reload the page`; durations with units; `wait up to ... for`; `save ... to <target>` (parse now; runtime targets arrive with Phase 23.3). | Grammar unit tests per form, including error messages for near misses. `steps.e2e.ts`: each new form in the `human` and `full` projects on the local test site. `drivestep` fixture tests for the driver-neutral forms. |
| R3. Vocabulary batch 2 (new mechanics) | Leading context lines (scope until the next context); frames (`Frame` category, content frame); tabs (`switch to the new/previous/"Title" Tab`, `close the Tab`); dialogs (arm-before semantics, prompt text, `the Dialog says`); `drag ... to ...`; `every`; non-native `select`; `Loading` category and `wait for loading to finish`; new categories (`Textarea`, `Toggle`, `Modal`, `Column Header`). | e2e per verb on new fixture pages (an iframe page, a popup link, `alert`/`confirm`/`prompt` buttons, a drag board, a custom combobox, a spinner), in both modes. A test that a dialog phrase written after the click in the same sentence is armed before it. Snapshot path: frames and context on an offline fixture. |
| R4. Boolean checks | `pb.test(sentence, { timeout? })` returns true/false without failing (check sentences only; an action sentence is an error). `pb_if` condition slot accepts a check line. | Unit: action sentence rejected. e2e: true, false, and timeout cases; recorded in the run record as a check, not a failure. `editor.e2e.ts`: an `if` block with a check line round-trips byte for byte. |
| R4A. Actors: registry and grammar | Actor definitions from `actors.*` keys (needs Phase 23.1 key catalog), name checks (no overlap with categories, verbs, keywords), subjects in the phrase schema with verb agreement (both forms read, agreeing form written), `I` as the default actor, errors for unknown or lowercase subjects, per-actor `it` and context. | Grammar unit tests: subject parsing, longest multi-word name, `Alicia` error with candidates, `user enters` error, name clash errors, agreement round trip (`Alice clicks` and `Alice click` both read; writer writes `clicks`). |
| R4B. Actors: runtime | `actors` fixture (lazy context per actor, `I` = built-in `page`), `pb()` routing to the current actor, sticky subject plus scope restore (group, component, run step), `actingAs`, login with storageState reuse per run and the check phrase, file lock across workers, per-actor tracing and failure screenshots, actor fields in run records and saves. | e2e on the local site with a fake login page: two actors in one test see separate sessions (one signed in, one not); a value saved by Alice is read by Bob; login runs once per run across two workers and is reused; an expired state (cookie deleted) triggers one re-login; a component that names Bob restores Alice afterwards; run records contain the actor on each step and no storage state; a plain test without actors is unchanged. |
| R5. Phrase-step block | The `phrases` op serves the schema, the project's categories, the actor registry, and selector keys. Subject dropdown on action and check lines, the `as <actor>` group block (`actingAs`), inferred faded actor chips. The block: line kinds, verb mutator, element block, value slots, check lines, save lines, options (name, tags). Custom step block = today's text step block, plus `defineStep` slots and the parse error. "Convert to phrase block" and "edit as text". Pills arrive with Phase 23.5 (until then, plain text fields); the `where` query slot arrives with Phase 22.7. | `editor.e2e.ts`: build each verb with blocks, save, and check the exact `pb(...)` line; open a spec with every phrase-table sentence and save it unchanged (byte for byte); a typed valid sentence opens as a phrase block; an alias (`go to`) is kept; an invalid sentence opens as a custom step block with the error and saves unchanged; a removed category turns a phrase block into a custom step block with a warning; dropdowns never offer a keyword the parser rejects (checked by parsing every option combination the block offers for a sample of verbs); a subject chosen in the dropdown writes the agreeing verb; an `as Alice` group writes `actingAs('alice', ...)` and opens back as the group; inferred actor chips on a fixture spec, including `?` after branches. |
| R6. Desktop parity and desktop actors | Driver-neutral verbs through `runOnDriver` with the new forms; desktop-only phrases (`open the "X" App`, `switch to the "X" Window`, `close the "X" Window`, `in the "X" Window`); `E_UNSUPPORTED` messages naming the driver; desktop actors (`target: desktop`) so a Playwright test drives a desktop app through `pb()` (open question 8), with desktop human-mode input serialized across actors. Log view and dashboard actor chips, filters and per-actor lanes (with Phase 23.6). | Offline desktop snapshot fixtures for each driver-neutral verb; unsupported-verb errors; a test mixing a browser actor and a fake-driver desktop actor; dashboard filter by actor on fixture records; the attended Windows check on Dan's PC (Notepad as a desktop actor: open, type, save-as dialog via `in the "Save As" Window`). |
| R7. Regression | Full suite in CI (Ubuntu Node 22/24, Windows) plus attended checks; update `README.md`, `docs/design.md`, `docs/plan.md`, `CHANGELOG.md`, `src/steps/README.md`. | All checks, unit and e2e. |

---

## 6. Open questions for Dan (each with a recommendation)

1. **How should a phrase step be stored in the spec?**
   Recommendation: keep the sentence, `await pb('...')`, parsed strictly (Option A in 3.9). No structured call form and no hidden marker.

2. **When a block is edited, should the sentence be rewritten in the canonical spelling, or keep the aliases the author used (`go to`, `click on`)?**
   Recommendation: keep the author's alias for keywords the person did not change; use the canonical spelling for new phrases and for the keyword the person changed. Unedited blocks keep their exact original text, as today.

3. **When a project `defineStep` pattern and the built-in grammar both match a sentence, which wins?**
   Recommendation: the built-in grammar wins, and a match by both is reported once as `E_AMBIGUOUS` naming the pattern, unless the `defineStep` call says `{ override: true }`. This keeps "a block-built step is a built-in step" true. Today the project pattern silently wins.

4. **How are queries and named selectors written inside a sentence?**
   Recommendation: `where "<query>"` after the element (it narrows the category: `the "Delete" Button where "bg~#d32f2f<12"`; alone: `the element where "..."`), and `@key` for a named selector (`the @checkout.saveIcon`). The writer handles escaping; the Workbench never shows escapes.

5. **Should a leading context line apply to every following phrase in the step?**
   Recommendation: yes, until another leading context line or the end of the step. It never carries into the next step (no pickleball-style inheritance across steps).

6. **Should a bare comma join phrases?**
   Recommendation: yes, accept `,` between phrases when the next word is a verb; the writer still writes `, then`.

7. **Browser dialogs: how should "accept" be timed, given that Playwright closes dialogs automatically unless a handler is set first?**
   Recommendation: `accept the next Dialog` arms a one-time handler for the next dialog; in a chain (`click the "Delete" Button and accept the Dialog`) the runner arms it before the click. Add `accept the next Prompt with "..."`, which pickleball could not do.

8. **How does a Playwright test drive a desktop app with `pb()`?** Today desktop sentences run only through the `step` op.
   Recommendation: through desktop actors (section 4.6): an actor with `target: desktop` owns a desktop session, and `Ops clicks the "Approve" Button` runs there. This goes beyond Phase 20's wording, so it needs your call.

9. **Take `every` and `no` / `there is no`?**
   Recommendation: take both (`click every "Remove" Button`, `ensure there is no "Error" Text`). Keep "exactly one element, or an ambiguity error" as the default for actions.

10. **Conditions and loops: keep them in TypeScript, with `pb.test()` as the bridge?**
    Recommendation: yes. `pb.test('the "Cookie" Button is visible')` returns true or false; the `if` and loop blocks accept a check line as their condition. No in-sentence `if`, `until`, or `?` endings (design.md already dropped them).

11. **Pickleball's quote styles (`'...'` case-insensitive, `` `...` `` exact): adopt?**
    Recommendation: no. All quotes mean the same; add the word `exactly` for a case-sensitive exact match. Quote characters already carry meaning in the JavaScript string that holds the sentence.

12. **Logging: a sentence verb (`log "..."`) or a library call with its own block?**
    Recommendation: a library call (`log.info('...')`) with a block, recorded in the run record. Sentences stay about what a person does and checks.

13. **Where are actors defined?**
    Recommendation: plain data under the `actors` key (a file named `actors.yaml`, so keys are `actors.alice`), with no new file suffix. Actors are mostly data; data-model decision 1 keeps suffixes for things that are not plain data.

14. **Does naming an actor stick for later steps, and where does it stop?**
    Recommendation: it sticks for the rest of the enclosing scope (test, group, component, run step) and the caller's actor is restored when that scope ends. `actingAs` sets it for its body only.

15. **Verb agreement: require `Alice clicks`, or accept `Alice click` too?**
    Recommendation: read both (kept as written), write the agreeing form (`Alice clicks`, `I click`).

16. **How long is a login reused?**
    Recommendation: per run by default (storage state saved under the results folder, checked with the actor's check phrase, one automatic re-login if the check fails), with `reuse: test` or `never` per actor.

17. **May checks take a subject (`Bob ensures ...`), and should there be a friendlier verb such as `Bob sees ...`?**
    Recommendation: allow the subject on `ensure` and `verify`; add no new check verb for now.

18. **Parallel tests sharing one account (Alice in two workers at once): handle now?**
    Recommendation: later. Start with one account per actor; add optional per-worker accounts (`alice-<worker>`) when a project needs it.

19. **What is the default actor called in sentences and settings?**
    Recommendation: `I` in sentences (`I click ...`), configured by an optional `actors.me` entry; with no actors file, `I` is Playwright's own `page`, so existing tests are unchanged.

## Decisions (overnight, 2026-12-02; Dan to review)

Dan asked for the reusable steps to be built overnight ("take it from here"), with every judgment call listed for review. All 19 recommendations in section 6 were adopted as written, and phases R1 to R7 are Phase 25 in `docs/plan.md`. The calls are also listed in `docs/review/overnight-2026-12-02.md`.

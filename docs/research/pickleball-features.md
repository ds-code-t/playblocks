# Research: pickleball features PlayBlocks doesn't have yet

Dan's request (voice, 2026-12-03 01:37): go through pickleball for functionality that seems useful and doesn't exist in PlayBlocks, starting with its keyboard language; ideas only, none of its complexity; make a list to talk about later. Nothing here is built.

Sources: pickleball branch `3.0.0` at `7f2abc0`: its user docs (`docs/*.md`: dynamic steps, keyboard expressions, mapping and templating, data values and elements, date and time utilities, nested steps, block conditionals, log and assert steps, component and service-call scenarios, custom element definitions, reserved element names, configuration, browser events, Java values, object registration, store entities, step overrides, collaborative recording) and its 56 consumer feature files. Internal plumbing (Selenium, the Java DOM engine, Cucumber weaving, the SQLite store, controller JVMs) is left out.

Each entry: what pickleball does, what PlayBlocks has today, and the gap. "Partly" means PlayBlocks covers some of it another way. Items already locked tonight (repeat, waits, or/and pills, the chained joiner, tables on blocks, background runs, suites) are not repeated here.

## 1. Keyboard and mouse

1. **Held keys across a sequence.** Pickleball's keyboard expressions: space = one key after another, `+` = together, `KEY[ ... ]` = hold that key (or group) while the inside runs, and holds nest: `CONTROL[A B]` (Control held over A then B), `CONTROL+SHIFT[A+B C+B]`, `CONTROL+SHIFT[A B ALT[A B]]`. Key names in any case; a single character is that key.
   PlayBlocks today: `press "Control+A Backspace"` (chords one after another), `press ... N times`. **Gap:** holding a key across several presses, and nesting holds.
2. **Mouse buttons, holds and drags in the same language.** Pickleball's steps had no mouse language; only its agent CLI had raw W3C action chains (pointer down/up/move, wheel, pen, touch). PlayBlocks today: click, double click, right click, hover, drag one element to another, scroll. **Gap:** press and hold the mouse, middle click, click with modifiers held (Shift-click, Control-click to multi-select), drag by an offset or along a path, wheel by an amount over an element, touch and pen. Idea: one expression language for keys and the mouse together (for example `SHIFT[click]`, `mouse down`, `move by 40,0`, `mouse up`).
3. **Typing that keeps literal characters apart from key names.** Pickleball: a multi-letter token is a key name, so text is typed letter by letter (`h e l l o`); its `type` action covers text. PlayBlocks: `type "text"` and `press "keys"` are already separate. Covered; noted only so the key language keeps that split.

## 2. Actions

4. **Create a file and attach it.** Pickleball's `create and attach` makes a temporary file (with given content) and uploads it. PlayBlocks: `attach` takes an existing path. **Gap:** a file made on the fly (content from a value or long text, a name, a size), cleaned up after the test.
5. **Close a component through its close button.** Pickleball's `close the "Notice" Panel` finds the project's configured Close Button inside that element and clicks it. PlayBlocks: `close` is for tabs and browsers. **Gap:** a "close this element" action backed by a Close Button category.
6. **Typing into a prompt dialog.** Neither has it in steps (pickleball was Java-only). PlayBlocks: `accept the next Dialog with "Ava"` answers a prompt in advance. Covered for the common case.
7. **Clearing saved values.** Pickleball: `CLEAR SAVED VALUES` or `CLEAR SAVED VALUES:key1,key2`. PlayBlocks: `overwrite` replaces history; no clear. **Gap:** remove a key (or several) from the test or run.
8. **Merge a value into a saved object or list.** Pickleball's `~merge;`: an object merges into a saved object (field by field, recursively), a list appends to a saved list, without a new history entry. PlayBlocks: `insert ... into` (one item into a list) and `set ... to` (write into matches). **Partly:** no deep merge of an object.

## 3. Elements and categories

9. **Window and tab pickers as elements.** Pickleball: `switch the New Window`, `Url Window`, `Title Window`, `Index Window`, `First/Last/Next/Previous Window`, `Browser Tab`, `Address Bar`. PlayBlocks: `switch to the new/previous Tab`, `switch to the "Second" Tab`, the 2nd Browser. **Partly:** no pick by URL or position for tabs, no Address Bar element.
10. **How a category matches its quoted text.** Pickleball's categories chose: text anywhere inside (`CONTAINS_TEXT`), the element's own text only, text right beside the control, text or naming attributes, or naming attributes only (id, title, name). PlayBlocks: categories are roles, CSS or a query; text match modes come from the quote style and match words. **Gap:** a per-category default for where its name is read from (useful for custom business categories such as "Product Card" or "Status Badge").
11. **Categories that are frames or shadow roots.** Pickleball: `registerIframe("App Frame")`, `registerShadowRoot("Widget Host")`, and top-level versions that return to the page first. PlayBlocks: `in the "Payment" Frame` works by title; Playwright pierces open shadow roots. **Partly:** naming a frame or shadow host as a project category (with "where to look", locked tonight).
12. **For every element, run nested steps.** Pickleball: `for every Row in the Table:` with nested steps that act on `it`, and `for every 2nd ...`. PlayBlocks: `click every "Remove" Button` (one action on each). **Gap:** a loop over found elements with steps inside (now a natural form of the repeat block: "for every" with an element pill).
13. **`it` reaching back further.** Pickleball's `it` walks back through earlier phrases and parent steps to the nearest element that fits the action. PlayBlocks: `it` is the phrase just before (locked tonight). Noted as a deliberate difference.

## 4. Checks and conditions

14. **Assertion lines with several clauses.** Pickleball: `ASSERT: 1 < 2 | "A" equals "A"` (stop at the first false), `SOFT ASSERT:` (check every clause, report each). PlayBlocks: one check per phrase; `ensure all of (...)` for elements. **Partly:** several value clauses in one check, each reported.
15. **Expression checks with operators.** Pickleball: `IF: (1 < 4 && 6) || false`, `ASSERT: <n> > 3`, ternaries, lazy (short-circuit) evaluation so a branch not taken never resolves (a bad reference in it is not an error). PlayBlocks: JSONata does the operators; conditions take values or steps. **Partly:** check that a branch not taken never resolves its references (lazy), and that a JSONata expression can be a whole check (`ensure {{(n > 3)}}`).
16. **"is blank", "is true", "is false", "is present", "is non-required".** PlayBlocks has most states; `is blank`, `is true/false` on a value and `is present` (in the page but maybe hidden) are worth checking against the grammar.
17. **Stop the test early as passed, or fail with a message.** Pickleball: `END TEST` / `END SCENARIO` (stop, keep the result), `FAIL SCENARIO "message"`, `SOFT FAIL SCENARIO "message"`. PlayBlocks: `log "..." as error` fails; nothing ends a test early as passed. **Gap:** "end the test here" and "fail the test with this message" (hard or soft).

## 5. Data, values and templating

18. **Dates and times.** Pickleball had a whole date language: `now`, `today`, `tomorrow`, arithmetic in plain units (`now + 2 days`, `- 45 minutes`), time zones (`to America/Phoenix`), output formats (`format: uuuu-MM-dd`, `iso`, epoch), durations (`2 hours 30 minutes`, `1.5 hours`, human format), time ranges (`MON-FRI 09:00-17:00`), named business calendars with holidays and `next business day` / `business day on or after`, and comparing two times within a margin. PlayBlocks: JSONata's `$now()`, `$millis()`, `$fromMillis`, `$toMillis`; margins on numbers and times in checks. **Gap:** plain-language date arithmetic, zones and formats, durations, business days and calendars (as `$` functions and pills).
19. **Format conversions.** Pickleball: XML to data (attributes as fields, repeated tags as lists), data to XML text, YAML text to data and back, data to JSON text (`~JSON-STRING;`, locked tonight as "as JSON text"), escape for XML. PlayBlocks: XML bodies are escaped; JSONata has `$string`. **Gap:** reading an XML or YAML value (a response, a file field) as data, and writing data as XML or YAML text.
20. **Special values.** Pickleball: explicit null, NaN, infinity, tab and empty markers. PlayBlocks: `{{null}}`, empty text; special pills in tables (locked). **Partly:** NaN, infinity and a tab are rarely needed; noted.
21. **Optional default slots.** Pickleball: `?name` is a default that `name` falls back to when missing or blank; a flow's examples declare `| ?customerName |`. PlayBlocks: `$default`, `$ifEmpty`; flow defaults (locked tonight). Covered differently.
22. **Data from another test's marker.** Pickleball: `<data:feature.scenario.marker>` reads a table or doc string defined in another scenario. PlayBlocks: keyed standalone tables (locked tonight) cover tables defined in a test. **Partly:** reading a keyed table that lives in another test file.
23. **Save to a chosen layer from code.** Pickleball's Java API read and wrote each layer (run, scenario, step, default, override, singleton) and had typed reads (`getValue("total", Integer.class)`). PlayBlocks: `data.set`, `data.get`, `runData`, `setOverride`. **Partly:** typed reads (to a number, a date, a class).
24. **Masking a saved value.** Pickleball: `save "hunter2" as "pw~MASK;"`. PlayBlocks: `secret:` values and `$mask`. **Partly:** "save as a secret" in a save phrase.
25. **Custom reference prefixes from code.** Pickleball: `registerPrefix("password", fn)` makes `<password:testAccount>`. PlayBlocks: `registerSource()`. Covered.

## 6. Flows, runs and service calls

26. **Run part of a flow.** Pickleball: start and end markers inside a component (`---payload`), so a caller runs only the steps from one marker to another, or reads a marker's data without running anything. PlayBlocks: none. **Gap:** markers in a flow, "run from marker A to marker B".
27. **Run several matches at once.** Pickleball: `RUN COMPONENT SCENARIOS` with a name pattern, tags, order and a limit runs every match; the singular forms insist on exactly one. PlayBlocks: suites pick by name, tag or folder (whole tests); a run block runs one flow. **Partly:** a run block that runs every flow or test matching a pattern or tag.
28. **A row gate on each run.** Pickleball: `RunIf` per row. Covered by the run block's "if it fails" plus ifs, and the suite's settings (locked).
29. **Building a request piece by piece.** Pickleball: `MAP "REQUEST.headers" TABLE VALUES`, query params, cookies, body as object or text, each from a table. PlayBlocks: a call definition is data; `{{ }}` values fill it; tables on blocks (locked) could fill headers and query params. **Partly:** a call block whose headers, query and body are table and data pills.
30. **Throttle.** Pickleball: `throttle(key, seconds)`: wait until at least N seconds have passed since the last call with that key, across threads (for rate-limited services). PlayBlocks: none. **Gap:** a throttle step or a call setting.
31. **Cleanup registered with an object.** Pickleball: an object registers its own cleanup steps when it is made; they run at the end of the test whatever happened, each isolated from the others' failures. PlayBlocks: `always()` groups and Playwright fixtures. **Partly:** "when this test ends, do this" registered from inside a step or flow (for example, delete the order this flow created).

## 7. The browser and the page

32. **Network control in steps.** Pickleball's agent tools: answer matching requests with a canned response, block them, change them, add headers to every request, answer HTTP auth, go offline. PlayBlocks: agent ops have network logs; steps have none. **Gap:** sentences and blocks for "when the page calls /api/orders, answer with {{orders}}", "block requests to analytics", "go offline", "wait for the request to /api/save and save its response".
33. **Clock control.** Pickleball: install a fake clock, pause at a time, fast-forward, set a fixed time (Playwright's clock). PlayBlocks: none. **Gap:** "set the page's clock to 2026-01-01 09:00", "move the clock forward 2 hours".
34. **Emulation and permissions.** Pickleball: locale, time zone, geolocation, user agent, media features (dark mode, reduced motion, forced colours), touch, orientation; grant or deny permissions (camera, notifications, geolocation). PlayBlocks: Playwright config can set some per project. **Gap:** steps or block settings to change them mid-test.
35. **Storage and cookies.** Pickleball: read, set or clear cookies, localStorage, sessionStorage, IndexedDB. PlayBlocks: reuse keeps storage; no steps. **Gap:** "save the cookie "session" as ...", "clear local storage".
36. **Downloads.** Pickleball: send downloads into the project, wait for them, list them. PlayBlocks: none in steps. **Gap:** "wait for the download, then save its file as ...", checks on the downloaded file.
37. **Performance and accessibility.** Pickleball: web vitals (LCP, CLS, INP), slowest requests, traces; aria snapshots. PlayBlocks: records and traces through Playwright. **Gap:** "ensure the page loads in under 2 seconds", vitals in the run log.
38. **Virtual passkeys.** Pickleball: a virtual WebAuthn authenticator so passkey sign-ins work without hardware. **Gap**, niche but real for login tests.

## 8. Reports, logging and records

39. **A scenario note.** Pickleball: `Scenario Log: a free-form note`. PlayBlocks: log steps. Covered.
40. **Report with screenshots and captions.** Locked tonight.
41. **Diagnostic handoff for an AI.** Pickleball's diagnostic mode wrote an investigation handoff: the bottom line, the failed step, the originating cause, git suspects (recent changes near the failure), service calls and environment, at a chosen retention (all, failed, none). PlayBlocks: run records, the dashboard, rerun at the recorded commit. **Partly:** a one-file "what went wrong and where to look" summary for a failed run, with git suspects.

## 9. Running

42. **Run selected rows of an examples table.** Pickleball: `pkb_example=1 2 5 3.4 7-11` keeps only those rows. PlayBlocks: `eachRow` makes a test per row (Playwright's grep can pick titles). **Partly:** pick rows by number.
43. **Profiles.** Pickleball: named profiles (`qa`, `local`) in a file, combined left to right, with a local file overriding a shared one. PlayBlocks: Playwright projects and environment; the cascading settings (locked tonight) cover step behaviour. **Partly:** named run profiles (tags, browser, data root, settings) chosen with one word.
44. **A safe default for parallel workers.** Pickleball: `auto` picks a worker count from CPUs and memory (each Chrome is heavy), capped. PlayBlocks: Playwright's default. **Gap**, small.
45. **Repeat ceilings named in the error.** Locked tonight with the repeat block's safety limit.

## 10. Live tooling

46. **Replace a step's implementation while a run is paused.** Pickleball's step overrides: during an investigation, swap what a matching step does without restarting. PlayBlocks: the Workbench edits and reruns; agents run live steps. **Partly:** pausing a run at a step (breakpoints) and continuing.
47. **Semantic breakpoints.** Pickleball: pause before a named step, a service call, or a failure, then inspect and continue. PlayBlocks: none. **Gap:** breakpoints in the Workbench's log view ("pause before this block").
48. **Recorded routines.** Pickleball: a recording becomes parameterized steps (typed values turned into inputs) and can be saved as a reusable routine and replayed. PlayBlocks: recording inserts sentences; the builder makes steps. **Partly:** "turn this recording into a flow with these values as inputs".
49. **Notes and links across runs.** Pickleball's cross store: notes on a run, links between runs and issues, a journal. PlayBlocks: none. **Gap**, small: a note on a run in the dashboard.

## Most useful first (my read)

1. The key and mouse language with holds (1, 2).
2. Network control, clock and downloads in steps (32, 33, 36).
3. Dates and times as functions and pills (18).
4. "For every element" with nested steps (12) and run-part-of-a-flow markers (26).
5. End or fail the test with a message (17), clear saved values (7), create-and-attach (4).
6. XML and YAML conversions (19), deep merge (8).
7. Breakpoints in the Workbench (47) and recordings into flows (48).

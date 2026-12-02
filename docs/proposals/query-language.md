# PlayBlocks selector pipeline: proposal

Status: proposal for Dan. Nothing in the repo was changed. Sources: PlayBlocks `main` (AGENTS.md, docs/design.md, docs/plan.md, `src/describe`, `src/snapshot`, `src/steps/run.ts`, `src/agent/drivestep.ts`, `src/driver/capture.ts`), pickleball tag `3.0.0` (commit 7f2abc0, read as concept reference only), Playwright docs, and the installed Playwright 1.65.2.

## 1. How pickleball did it (behavior, not code)

- **Category registry.** Steps said `"Save" Button`. A category held a locator, usually an XPath, plus inherited text matching, flags (frame or shadow host, page context) and aliases. Projects added categories in code or YAML.
- **Query language.** One string: `css=`, `xpath=`, `text=`, `role=`, `look=` (computed colors and styles), `image=template=<png>` and `image=ocr:<text>` (desktop), relations (`near`, `above`, `inside`, `after`, ...), `AND`/`OR`/`NOT` with parentheses, and `>>` as a scope pipeline. Phrases were translated into this string, keeping an XPath fallback that ran only when the combined query found nothing.
- **Snapshots in normal runs.** A composite (DOM or desktop tree, boxes, paint order, screenshot) was queried offline, with full XPath, human-view masks and cheap-first visibility checks (viewport, five-point hit test, clip, contrast, OCR last). The hit was then turned back into something Selenium could use (XPath or node id), with an identity chain to find it again.
- **Explain and one-match.** `--explain` listed each stage and why nodes were kept or dropped; a single-target verb rejected ambiguity with candidate reasons.

What worked: business-readable steps, Boolean composition, explain output, cheap-first perception, identity replay. What was heavy: many overlapping registration styles (base, alternate base, `and`/`or` fragment sorting, combined clause, XPath fallback), one engine owning parsing, perception, pre-map, OCR and ranking, a separate engine process, and a snapshot-then-act round trip on every step.

## 2. What PlayBlocks already has

- `describe`: the grammar, relations, states, `registerCategory` (roles, optional CSS, text-only).
- `snapshot`: linkedom tree for pages and desktops; `css=`, XPath subset, `role=`, `text=`, refs, descriptions; three levels with reveal actions; captured fg/bg colors, boxes, image hash; identity replay.
- `steps/run.ts`: descriptions compiled to Playwright role/label/text locators (native auto-waiting).
- `agent/drivestep.ts`: the same sentences resolved in a fresh snapshot and acted on by ref (desktop path).
- `driver/capture.ts`: refs kept in an in-page map (`Symbol.for('playblocks.refs')`), never written to the DOM.

Gaps: no Boolean operators or `>>` chaining; `query()` picks one kind by prefix; a category can only be roles or one CSS string; no color or image operands; no explain output; XPath is a 1.0 subset; the Playwright path and the snapshot path resolve descriptions separately. docs/plan.md already lists the query language as "under discussion".

## 3. Playwright findings (verified 2026-12-01, installed 1.65.2)

- `selectors.register(name, script, { contentScript })` adds an engine used as `name=body` anywhere a selector is accepted (`page.locator`, `locator.and/or/filter`, `>>`, `expect`). The script is evaluated in the page and returns `{ query(root, body), queryAll(root, body) }`. Selectors must be registered before the page is created (a worker fixture is the documented place). `contentScript: true` isolates it from page globals, but that isolation "is not guaranteed" when several custom engines are used together.
- The engine is synchronous and DOM-only. In 1.65.2 the injected script `eval`s each custom engine and calls it like the built-ins. Because locators re-run their selector on every retry, a custom engine gets auto-waiting, actionability, strict mode and `expect` retries for free.
- It cannot await, take screenshots, scroll or call Node. It gets one root per frame and must pierce shadow roots itself.
- Cost: every retry re-runs the full query, so it must stay cheap (indexes, early exits). Computed colors (`getComputedStyle`) are cheap enough in-page. Painted pixels are not.

So there are two Playwright-native routes:

1. **DOM-only queries** (CSS, XPath, role, text, description, computed color, relations by box, set difference) run inside a `pb=` engine. Fully native: `page.locator('pb=role=button AND fg~#d32f2f')`.
2. **Pixel queries** (image template, rendered color, OCR) run in two phases: the DOM part narrows candidates in the page, Node takes one clipped screenshot of the candidates' boxes and scores them, the winner is tagged in the existing in-page ref map, and the test gets `page.locator('pbref=n42')`. A tiny `pbref` engine reads the map, so no DOM attribute is added. The engine must run in the main world (no `contentScript`) to see that map. If the node is replaced, `pbref` matches nothing, Playwright waits, and PlayBlocks retries the whole pipeline (identity replay as fallback). Waiting for pixel queries is a PlayBlocks retry loop, not Playwright's.

## 4. Proposed design

### A black-box `select` module

Input: a query string (or AST) plus a scope. Output: a node set plus an explanation. It knows nothing about Playwright, linkedom or UI Automation. It talks to a **backend** through one small interface: `generate(operand, scope)`, `filter(operand, nodes)`, `boxes(nodes)`, `pixels(clip)`. Three backends:

- `page`: runs in the page as the `pb=` engine (plus a Node half for pixels).
- `snapshot`: the existing linkedom tree (offline, agents, run records).
- `desktop`: the snapshot backend over a desktop capture, acting by ref, as `drivestep` does today.

### Operands (each kind registered once, with a cost class and the backends it supports)

| Kind | Example | Cost | Backends |
|---|---|---|---|
| native | `css=`, `xpath=`, `role=button[name="Save"]`, `text=` | index | all |
| description | `the 2nd "Save" Button` | index | all |
| named selector | `@DangerIcon` (from the registry) | its body | its body |
| color | `fg~#d32f2f<10`, `bg~red` (CIEDE2000 distance) | style | page (computed), snapshot (captured) |
| rendered color | `paint~#d32f2f>40%` (share of crop pixels) | pixels | page two-phase, snapshot with screenshot, desktop |
| image | `image=icons/save.png@0.7` (similarity at least 70%) | pixels | same as above |
| XPath 3 | `xp3=//button[matches(., '^Sav')]` | dom | snapshot first, page later |
| relation | `near(...)`, `below(...)`, `inside(...)` | box | all |

A generator (native, description, image search) produces a set from the scope; a filter only narrows a given set. Image works both ways: as a filter it scores candidate crops; as a generator it searches the screenshot and maps hit boxes to nodes.

### Algebra and evaluation order

Keep pickleball's proven surface: `AND` (intersection), `OR` (union), `MINUS` and `NOT` (difference from the scope), parentheses, and `>>` (the left set becomes the scope of the right). Capital operators only.

The planner rewrites before running: inside an `AND`, operands run in cost order (index, dom, style, box, pixels, ocr), and each later operand only filters survivors. Pixel operands are lazy: no screenshot unless candidates remain, one clipped screenshot per evaluation, crops cached by hash. An `OR` branch with pixels makes the whole query two-phase. If the whole query is native, the planner emits plain Playwright locators (`getByRole`, `.and`, `.or`) and no custom engine at all, which is the fast path today's `pb()` already uses.

### Registry and sentences

`registerCategory` grows one field: `query`. A category or a named selector can then hold anything above, for example `registerCategory('Danger Button', { query: 'role=button AND bg~#d32f2f<12' })` or `registerSelector('SaveIcon', 'image=icons/save.png@0.8')`. Quoted text in a sentence adds a name filter (`"Delete" Danger Button`), ordinals and states apply after the set is final, and context words become relations or `>>`. `pb()` sentences stay unchanged for authors; `steps/run.ts` and `drivestep.ts` both call `select` instead of resolving descriptions separately.

### Agents, humans and explain

- One op registered once: `select` (`query`, `explain`) with the usual tags (human view, read, all surfaces). CLI: `playblocks select "<query>" [--session|--snapshot] [--explain]`.
- `--explain` (and `inspect` in the Workbench) prints each stage: operand, input count, output count, time, and for each dropped node one reason (`bg distance 23 > 12`, `image 0.61 < 0.70`, `not visible: covered by n7`). `inspect <ref> "<query>"` answers "why does this node not match".
- The Workbench overlay highlights each stage's set, so a human sees the narrowing step by step.

### Libraries (licenses checked on npm today)

- PNG decode: `pngjs` 7.0.0, MIT, no dependencies.
- Pixel diff for same-size crops: `pixelmatch` 8.0.0, ISC, 37 KB; or `ssim.js` 3.5.0, MIT (structural similarity, better for "70% similar").
- Template search over a screenshot: no small permissive JS library does it well. Write a ~150-line normalized cross-correlation with a coarse dHash prefilter in TypeScript. `@techstark/opencv-js` (Apache-2.0, 14.7 MB) as an optional plugin for scale-invariant matching only.
- Color distance: `color-diff` 1.4.0, BSD-3-Clause, 47 KB, no dependencies; or `culori` 4.0.2, MIT (larger, parses every CSS color). `delta-e` has no license field on npm: avoid.
- XPath 3.1: `fontoxpath` 3.34.0, MIT (dependencies `prsc`, `xspattern`, `whynot`, all MIT), works on any DOM, so on linkedom.

All optional and loaded only when a query uses that operand kind.

## 5. Costs and risks

- **Speed.** In-page engines re-run per retry; keep them indexed. Pixel queries cost one screenshot and decode (tens of ms) per attempt.
- **Snapshot-then-act races.** Between scoring pixels and clicking, the page can change. Mitigations: re-check the tagged node's box before acting, `pbref` fails closed on detached nodes, and the whole pipeline retries to a timeout.
- **Scrolling for image matches.** Only visible pixels can be matched. Reachable candidates (from the DOM phase) are revealed one by one and rescored; generator-mode image search over a long page needs scroll-and-stitch, which is slow and should be explicit.
- **Flakiness.** Anti-aliasing, DPI, themes and fonts move scores; explain shows the margin.
- **Windows desktop.** No in-page engine; everything goes through snapshots, and screenshots depend on DPI scaling and occlusion.
- **Complexity creep.** Pickleball's weight came from many registration styles. Keep one field, one grammar, one registry.

## 6. Phased rollout (targeted tests per phase)

1. **Algebra core and snapshot backend.** Parser, planner, explain; existing kinds as operands. Tests: offline fixtures for each operator, precedence, cost ordering, explain reasons.
2. **Category `query` field and named selectors**; `pb()` and `drivestep` call `select`. Tests: grammar tests, parse output, existing step e2e unchanged.
3. **Native compile and `pb=` engine** (DOM plus computed color). Tests: e2e on fixture pages for auto-waiting, strict mode, frames and shadow roots, `expect` retries.
4. **Pixel operands** (two-phase, `pbref`, image and rendered color). Tests: fixture PNG icons at several DPIs, threshold edges, detached-node race, reveal then rescore.
5. **XPath 3 on snapshots** via fontoxpath. Tests: function coverage and parity with the subset.
6. **Desktop**: color and image on UI Automation snapshots. Tests: offline desktop fixtures, then attended Windows checks.

## 7. Open questions for Dan

1. Syntax: keep pickleball's `AND`/`OR`/`NOT`/`>>` surface, or also allow `&`, `|`, `-`?
2. Should finished tests ever take screenshots for pixel queries, or should those stay Workbench and agent only unless opted in?
3. Default image threshold and metric (SSIM or correlation), and should thresholds live in the registry or in the query?
4. Is `fontoxpath` (about 0.7 MB unpacked) acceptable as an optional dependency for XPath 3, or keep growing the subset?
5. May `pb=` run in the page's main world (needed to read the ref map), given the isolation trade-off?
6. Should a category's `query` replace `roles`/`css`, or sit beside them for compatibility?

## Decisions (Dan, 2026-12-02)

1. Operators: the words AND, OR, NOT, plus >> for searching inside a match. No symbol forms.
2. Picture-based operands (image, painted color) are always available, in finished tests too, with no switch: writing one in a query or selector is what uses it. Meant for edge cases. Each use is logged with its cost, and a slow or failing picture match is flagged in the run record and logs.
3. Image matching scores with structural similarity. Threshold order: the query (if it gives one), then the named selector (only if it sets one; optional), then the project-wide setting, then 90%. Logs and explain output show the actual score.
4. XPath 3.1 through fontoxpath (MIT), an optional package loaded only when needed. The engine is chosen from the query's syntax (an XPath 3 feature means XPath 3), never by retrying after an error; the homemade subset follows XPath 3 rules so both agree. A prefix can force an engine: xpath1= or xpath3= (plain xpath= picks by syntax). Explain output says which engine ran.
5. After a picture match, the element at that spot is taken from the composite snapshot and turned into an ordinary Playwright locator (identity strategies: test id or stable attribute, role and name, then a structural path), with no code running in the page; this also works for desktop. Only when nothing stable exists does a tiny pbref= helper, running in the page's main world, tag the element and return a locator. The main query engine runs isolated.
6. A category gets a query field beside roles and css. Roles and css are just shorthand that is translated into a simple query, so one engine handles all of them. A category sets query or the old fields, not both.

Dan also confirmed the evaluation model: each part of a query yields a node set; AND keeps the overlap, OR adds to the set, NOT removes from it, until one final set remains.

7. Combining and grouping (Dan, 2026-12-02). Parentheses group, and NOT can follow AND or OR. `A AND NOT B` keeps what is in A but not in B (the usual way to exclude). `A OR NOT B` adds everything in scope that is not B; it is allowed, but explain warns when a set grows past a size limit, since it usually matches far more than intended. Binding from tightest to loosest: NOT, AND, OR, then `>>`; so `A OR B AND NOT C` means `A OR (B AND (NOT C))`, and `A OR B >> C` searches for C inside `(A OR B)`. The Workbench shows the grouping it parsed, so nobody has to remember the order.
8. Queries as blocks (Dan, 2026-12-02). In the Workbench a query is built from blocks: an operand block per kind (role, text, css, xpath, look/color, image, relation, named selector), an AND/OR block whose slots take operands or other AND/OR blocks (a group is a nested block, so parentheses are never typed), a NOT toggle on any slot, and a `>>` block that stacks stages top to bottom, each filtering the set above it. Each block shows its live count against the current page or snapshot, and dropped nodes are explained on hover, so you watch the set narrow block by block. The blocks write the same text query, and a typed query opens as blocks. Category and named-selector definitions are edited the same way (decision 6 `query` field).

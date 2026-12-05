# Grok prompt, round 3 add-on: lenses and offline probing (2026-12-05)

An add-on to round 3 (`grok-prompt-round3-2026-12-05.md`), from Dan's ideas at 14:48 and 14:52. Results are evaluated in `composite-findings-ledger.md`.

```
GROK BOT: ROUND 3 ADD-ON, FOUR MORE PARALLEL SESSIONS (9 TO 12)

Same rules as round 3: isolation (no PlayBlocks imports), the shared fixtures F1 to F4, the same measurement format, tags RAN / SOURCE / IDEA / UNVERIFIED, an intrusiveness tier per technique (out, iso, page, any, copy), licences, ethics, plain English. Add these sessions beside sessions 1 to 8 and merge them into the same round 3 summary and pull request (or a second pull request titled "Research: round 3 add-on (Grok)").

READ FIRST on main, so you don't repeat work: docs/research/own-experiments-2026-12-05.md, rounds 2 and 3. Claude already ran these in Chrome:
- viewport shapes on a copy;
- a 2x device scale;
- pinch zoom breaking Playwright's own clicks;
- lifting frames and shadow roots out as their own pages;
- click-everything in replayed copies (the page's scripts from a HAR, REST stubbed), at 0.4 s per element;
- listeners, isClickable and cursor read from outside;
- in context against alone;
- phone and tablet modes;
- reduced motion, forced colours and more contrast;
- CSS stripped and a reveal sheet;
- React 18 internals.
Rerun only what you think is wrong, and extend the rest.

KEY IDEA (from Dan): once we hold a copy of the page (a static copy with scripts off, or a replayed copy whose scripts run from a recording and whose REST calls are stubbed), nothing we do can harm the real app. So we can probe every element, every mode and every lens, as hard as we like. These are LENSES: separate views, made only on request (lazily), not necessarily fused into the main composite.

SESSION 9: THE PROBER (what can every element do?)
Personality: exhaustive and systematic.
- Effect maps at scale: click, hover, focus, type into and right-click every candidate in a replayed copy. For each, record DOM changes, new text, network calls (stubbed), address changes, dialogs, focus moves, and new elements that became clickable.
- Make it cheap:
  - a fresh copy per element;
  - restoring one copy (reload from the HAR, or a DOM snapshot and restore);
  - many contexts in parallel;
  - batching elements that cannot affect each other.
  Report ms per element at 10, 100 and 1,000 candidates.
- State exploration: breadth-first over states (click, new state, click again) to depth 2 or 3, with state hashing to avoid repeats. How many distinct states does F1 have, and at what cost? Which effects only show up at depth 2?
- Hover from outside: CSS.forcePseudoState(:hover, :focus-within) on every element in a copy against real mouse hovers in a replayed copy. What does each find (menus, tooltips)?
- Clickability evidence: role, listeners (DOMDebugger.getEventListeners), isClickable, cursor, framework handlers, and the effect map. How often does each one alone get "is this interactive?" wrong against the effect map as truth?
- In context against alone, for every element: covered, clipped, off-screen, zero-size, inert, disabled. Build the full table.

SESSION 10: THE LENS MAKER (device, accessibility, CSS and viewport lenses)
Personality: a designer who tests every setting.
- Device lenses: phone, tablet, desktop, touch on or off, hover none, pointer coarse, landscape and portrait, user-agent only against media only. Which reveal content (hover menus as lists, touch-only controls, sniffed banners)? On real sites (only sites you own or public demo apps; no logins), not just fixtures: how often does each lens reveal something new?
- Accessibility lenses:
  - reduced motion (a free freeze where pages respect it);
  - forced colours (do faint controls become readable to OCR? measure OCR accuracy before and after);
  - more contrast; reduced transparency;
  - emulated vision deficiencies;
  - prefers-color-scheme dark against light;
  - large text (the minimum font size setting);
  - Chromium's accessibility modes.
- CSS lenses:
  - all styles stripped;
  - a reveal sheet (display:revert, visibility and opacity forced on);
  - one style sheet at a time turned off;
  - forcing each media query branch;
  - computed-style diffs between lenses.
  Which hidden content does each reveal, and which lens lies (for example, stripping collapses layouts)?
- Viewport lenses: the widths at which the layout changes (binary search on width for breakpoints), giant and tiny shapes, and truncated text read in full at a giant width. Cost per lens.
- Component capture: lift one component (a frame, shadow root or subtree) into its own page at 2x or 3x device scale. Does OCR on it beat OCR on the in-page crop? Measure the difference.

SESSION 11: THE FRAMEWORK WHISPERER (scripts and frameworks as sources)
Personality: knows the internals of every UI framework.
- Build the same small app (a toolbar, a list, a dialog, a date picker) in React 18 and 19, Vue 3, Angular (current), Svelte 5, Lit, and plain HTML. For each, in a replayed copy:
  - What is left with scripts off (server rendering against client rendering)?
  - Which internal fields give component names, props, handlers and state? (React fibres, Vue's __vueParentComponent, Angular's ng.getComponent in dev builds and what survives production builds, Svelte, Lit.)
  - What do the official devtools hooks give (React's __REACT_DEVTOOLS_GLOBAL_HOOK__, Vue devtools, Angular DevTools)?
  - Development against production builds: what disappears?
- Turning a framework off or swapping it: hydration skipped, an old framework version, a scripts-on copy with one bundle blocked. What breaks, and what does that reveal about which parts are server HTML and which are client-drawn?
- Component names as role hints: on a real component library (MUI, Angular Material, Vuetify, Shoelace), how often does the component name give a better role than the accessibility tree?

SESSION 12: THE CHAOS ENGINEER (stress the copy, creative failures)
Personality: breaks things on purpose to learn their shape.
- Fault injection in a replayed copy: make REST calls slow, empty, or return an error, one at a time. Which elements depend on which call (a data-dependency map)? Combine it with the effect map.
- Mutate the copy:
  - delete one element at a time and see which others move or vanish (a layout-dependency map);
  - shuffle text and see what wraps or truncates.
- Clocks and time zones: different dates, time zones and locales on the copy. Which text is date- or locale-driven? (Good for knowing which text is unstable for identity.)
- Repeat everything in Firefox and WebKit, and say where the lenses differ by browser.

RETURN
Files docs/research/grok-round3-<session-name>.md for sessions 9 to 12, folded into the round 3 summary (top findings, confirms or contradicts with ledger ids up to M33, new master-list rows, costs, open questions). Grok Bot reruns the cheapest five results per session before the pull request. Do not push to main. Do not merge.
```

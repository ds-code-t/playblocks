# Grok prompt, round 3: experiments in isolation (2026-12-05)

Given to Dan to send to Grok Bot. Results come back as a pull request and are evaluated in `composite-findings-ledger.md`.

```
GROK BOT: ROUND 3, EXPERIMENTS IN ISOLATION, MANY PARALLEL SESSIONS

WHAT THIS IS
PlayBlocks (github.com/ds-code-t/playblocks, branch main) builds a "composite": one map of what is on screen, fused from many sources (DOM, DevTools, accessibility trees, screenshots, OCR, hit tests, network data, desktop accessibility APIs). This round is NOT about PlayBlocks' code. Build small standalone test apps and scripts to learn how the core technologies, protocols and approaches really behave: what they give, what they cost, how lazy they can be, and how they combine. Principles first; PlayBlocks second.

READ FIRST (on main), so you don't repeat work:
- docs/research/composite-building-blocks.md (master list of every source and tool, with tiers and status)
- docs/research/composite-findings-ledger.md (every finding so far, ours and yours, with verdicts)
- docs/research/own-experiments-2026-12-05.md (Claude's round: freeze sequence, hit-test grid, REST counts, patched copy, print to PDF, OCR, identity, evidence matrix, the mathematical view)
- docs/research/non-intrusive-capture.md, and your own PR #1 and PR #2
Re-test something already done only if you think it is wrong, and say why.

HOW TO RUN IT
Open one Grok Heavy + Grok Build pair per session below, all in parallel. Heavy plans and thinks, Build writes and runs code, and Heavy reads Build's results and pushes further. Do a second loop if the first one turns up something surprising. Run as many sessions as you can; if you must cut, keep them in this order: 1, 2, 3, 4, 5, 6, 7, 8.

SHARED RULES FOR EVERY SESSION
1. Isolation: small throwaway apps and scripts only (Node, Python, plain HTML, tiny native apps). No PlayBlocks imports.
2. Same fixtures for everyone, so numbers compare. Build these once and share them:
   - F1 "lab page": a sticky header, a CSS animation, a JS timer, a click-through overlay (pointer-events:none) over a button, a typed input, a ticked checkbox, a chosen option, a closed shadow root, a canvas with drawn words, aria-hidden text, inert content, white-on-white text, a virtual list fed by a REST call (200 items, about 8 drawn), a modal dialog, an open popover, content-visibility:auto content, text far below the fold. (Claude's scripts/composite-experiments.mjs has one; copy it.)
   - F2 "big page": the same plus a 50,000-row table (scale up to 200,000 for cost curves).
   - F3 "changed page": F1 after a set of edits (rename a button, reorder rows, insert a banner, open the dialog), with a hidden truth key on each target that matchers must never read.
   - F4 "desktop apps", where you have an OS: a tiny WinForms or WPF app, a GTK or Qt app, an Electron app, each with a button, a text box, a list and a dialog.
3. Measure the same way: wall-clock ms (median of 5 runs, plus min and max), memory where it matters, and "what the page could see" (resize, ResizeObserver, mutation, focus, scroll, print and media events, new globals) using an observer installed before page load.
4. Record environment for every result: OS, browser and exact version, Playwright/Puppeteer version, Node or Python version, headless or headed.
5. Tag every claim:
   - RAN (with exact code and output);
   - SOURCE (link, opened and read);
   - IDEA (not tried);
   - UNVERIFIED.
   Never present an idea as a result. Do not invent numbers. If something couldn't run (no Windows, no Mac, no GPU), say so plainly.
6. For every technique, give its intrusiveness tier:
   - out: from outside, nothing in the page;
   - iso: isolated script;
   - page: a script in the page;
   - any: changes the app;
   - copy: only on our own copy of the page.
   Also say what the page could notice.
7. Licences: note the licence of any library you'd suggest. PlayBlocks can ship only MIT, Apache-2.0, BSD, ISC, BlueOak or 0BSD at runtime. GPL and AGPL are research-only.
8. Ethics: only local fixtures and the user's own apps. Nothing aimed at evading a third party's bot protection or terms of service.
9. Writing: plain English, short sentences, no marketing words.

THE SESSIONS (each has its own personality and focus)

SESSION 1: THE PROBABILIST (mathematics of evidence)
Personality: a careful statistician. Every source is a noisy witness.
- Build an evidence-vector table: for every token and control in F1 and F3, one bit (or score) per source:
  - markup, DOMSnapshot layout text, the accessibility tree, the hit test, the screenshot, OCR, print-to-PDF words, network data.
- Measure each source's error rate per field (name, visibility, position, role) against known truth.
- Fuse them three ways and compare: hand rules, naive Bayes on log-odds, and Dempster-Shafer. Which gives the best "visible / reachable / hidden" calls and the most honest confidence?
- Calibration: when the fusion says 90% sure, is it right about 90% of the time?
- Value of information: for each question type ("is X visible?", "what is X's name?"), which source should be asked first, second, third to stop earliest at the least cost? Build the cost-ordered query plan and measure how many calls it saves.

SESSION 2: THE GEOMETER (mathematics of space, structure and matching)
Personality: thinks in sets, lattices, graphs and maps.
- The screen as a function from a point to the top node. Boxes plus paint order predict it; hit tests sample it.
  - Find the cheapest sampling that still finds every overlay and backdrop: a uniform grid, an adaptive quadtree that refines only where the prediction and the sample disagree, edges only, or random sampling.
  - Measure calls against overlays found.
- Visibility as a lattice: exists, rendered, on screen, painted, reachable. Each source proves a lower bound or refutes an upper bound. Write the rules, test them on F1, and list the cases the lattice gets wrong.
- Identity across F1 and F3 as an assignment problem. Compare:
  - first exact hit;
  - greedy best-score;
  - the Hungarian method;
  - the Similo-style weighted attributes;
  - graph matching that also uses neighbours (tree edit distance, or matching parents and siblings together).

  Report accuracy, margin as confidence, and cost per element. Scale up to 1,000 targets.
- Joining sources that have no shared key (OCR boxes to DOM boxes): IoU thresholds, text similarity, and what goes wrong with rotated, scaled or scrolled content.

SESSION 3: THE LAZY ENGINEER (cost, laziness, incremental views)
Personality: hates wasted work; measures everything.
- Cost curves from 1,000 to 200,000 nodes (F2) for:
  - DOMSnapshot with and without each option;
  - DOM.getDocument with pierce;
  - getFullAXTree;
  - per-node getPartialAXTree;
  - a hit test;
  - a viewport screenshot, a clip screenshot and a full-page screenshot;
  - print to PDF and MHTML;
  - OCR on a clip and on a viewport;
  - Playwright ariaSnapshot.
- Laziness: compare
  - (a) a full snapshot every time;
  - (b) DOM change events marking dirty subtrees, then recapturing only those (from outside, via DOM.enable);
  - (c) a cheap change counter (layout metrics, a screenshot hash) gating a full snapshot;
  - (d) viewport-first capture with lazy "deepen this subtree".

  How often is the cheap check wrong (it says nothing changed when something did)?
- Lazy views: build a tiny query layer where a view (visible, reachable, under the hood) is computed only when asked, with caching keyed by a state hash. Measure the time to first answer and the memory.
- Budgets and cuts: what should a capture do when it hits a time or node budget? Show a design that marks cut subtrees, and measure it.

SESSION 4: THE COMPOSITOR (pixels and structure together)
Personality: a graphics engineer.
- Screenshot compositing from outside:
  - tiles;
  - a tall picture of the live page against one of a copy (Chrome's live full-page shot fires resize events; Firefox and WebKit are quiet);
  - device scale factors 1, 2 and 3;
  - fonts;
  - sticky and fixed parts.
- An "unfolded" render on a copy: scroll boxes opened, hidden panels shown, <details> opened, virtual lists, and display:none shown on purpose. Show what is right and what lies (blank spacers).
- Ink detectors:
  - exact colour counts;
  - a variance or edge map inside boxes that have no text in layout;
  - colour filters (forced colours, vision deficiency) to tell canvas ink from CSS paint.

  Use them to decide where OCR is worth running. Measure the OCR calls saved.
- The copy self-check: the pixel difference between the live viewport and a patched copy. Which differences matter (position) and which don't (anti-aliasing)? Suggest a threshold and a method (per-pixel, perceptual hash, SSIM), with numbers.
- Freeze for stable pictures: compare
  - Animation.setPlaybackRate 0 then virtual time pause;
  - a freeze style sheet on a copy;
  - screencast frames;
  - waiting until two shots match.

SESSION 5: THE HACKER (off-label, antipatterns, things nobody uses this way)
Personality: playful, curious and fearless about weird ideas, but honest about results and tiers.
Try anything that could reveal screen state, for example:
- print to PDF and its tagged PDF accessibility tree;
- Chrome's --dump-dom and headless print modes;
- the chrome.debugger and chrome.automation extension APIs (chrome.automation is Chrome's own accessibility tree for extensions);
- chrome://accessibility internals;
- Lighthouse's internal gatherers;
- the DevTools frontend's own protocol calls (what DevTools itself asks Chrome when you inspect);
- Firefox's remote debugging protocol;
- WebKit's remote inspector;
- WebDriver classic against BiDi against CDP for the same question;
- Chrome tracing with screenshots;
- CSS paint worklets or container queries as probes, on a copy;
- forcing every :hover or :focus state on a copy to reveal hover menus;
- reading the GPU or compositor layer list;
- anything else you think of.

Rate each one: what it gives, its tier, what the page notices, its cost, and whether it is worth keeping. Failures are results too: report them.

SESSION 6: THE CROSS-BROWSER REALIST (Firefox and WebKit)
Personality: practical; wants parity.
- What can be done from outside or in isolation on Firefox and WebKit, through Playwright, raw BiDi (Firefox's moz-firefox channels), Juggler and the WebKit inspector?
- Can a registered selector engine (it runs in Playwright's utility world) return a full capture (boxes, styles, hit tests) without writing to the DOM? Build it and measure it against the main world.
- The copy approach on Firefox and WebKit: content({includeShadow}) plus value reads plus canvas clips. How close does it get (pixel self-check) compared with Chromium's DOMSnapshot copy?
- Closed shadow roots on Firefox and WebKit: any way to get them without the page's main world?

SESSION 7: THE DESKTOP EXPLORER (only where you have the OS; otherwise say so and skip)
Personality: systems programmer.
- Windows: UI Automation full walk against a CacheRequest; MSAA against UIA names; window class and style bits as role hints.
  - Capturing a window that is behind others without bringing it to the front: PrintWindow with PW_RENDERFULLCONTENT, Windows.Graphics.Capture, DWM thumbnails. Do they work for GPU-drawn and Chromium windows?
  - Windows.Media.Ocr unpackaged.
  - Electron and WebView2 through a debugging port.
- Linux: AT-SPI walk against Cache.GetItems; Xvfb capture; Wayland portals.
- macOS: AX API batched reads against JXA; ScreenCaptureKit; Vision OCR.
- Report cost per 1,000 elements and what each misses.

SESSION 8: THE WILDCARD (creative, throw it at the wall)
Personality: inventive. Combine things that were never meant to go together.
- Take blocks from failed ideas in the master list's "Recombining" section and find new uses for them.
- Try at least five combinations nobody has tried. For example:
  - the network data plus layout to find content that should be on screen but isn't;
  - a screen reader's speech as a third opinion;
  - perceptual hashes of each control as an identity feature;
  - a vision model or set-of-marks as one more source, with a measured error rate;
  - DOM change events plus screenshot diffs to find "silent" visual changes;
  - a time series of snapshots to learn which parts of a page are stable.
- Keep anything that teaches something, even if it is not practical.

WHAT TO RETURN
1. One Markdown file per session: docs/research/grok-round3-<session-name>.md. Each has:
   - a summary;
   - a results table;
   - the exact code and output for every RAN claim;
   - a list of what failed;
   - a list of "worth keeping" items with their tiers.
2. One merged file: docs/research/grok-round3-summary.md. It has:
   - the top 10 findings;
   - every place you confirm or contradict our ledger, with ledger ids such as M14 or G24;
   - new rows for the master list in its column format;
   - a cost table that merges all sessions;
   - open questions.
3. Grok Bot: before opening the pull request, re-run the cheapest five results of each session yourself on one machine, and mark which ones held up.
4. Open one pull request to ds-code-t/playblocks with all files, titled "Research: round 3 experiments in isolation (Grok)". Do not push to main. Do not merge.
```

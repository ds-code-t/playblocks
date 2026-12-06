**1. What surprised you?**

I expected faults on `/api/items` to affect only the virtual list (empty, delayed, or error state) and leave the header, timer, form, and popover untouched. That mostly held. What I did not expect:

- F1 ignores HTTP status when the body is a valid JSON array. A 500 that still carries the array draws the normal 8 rows (median 45.5 ms). Only a non-JSON body (plain text 500) or a non-array object like `{"ok":true}` changes the outcome. The page’s own readiness check cares about body shape, not status. This is a property of the fixture’s fetch handling, not of the browser.
- `page.clock.install` did not freeze the 50 ms timer or the CSS animation. `fastForward(5000)` advanced `Date.now` by ~5 s, added one timer tick, and moved the animation only 2 px. Virtual time does not pause CSS animations and only partially controls timers here. This matches the earlier M10/M11 note that virtual time stops timers but not CSS, but the “install then freeze” path was weaker than expected on this build.
- Scripts-off layout: a `<canvas width="260" height="40">` reports 0×0 (computed width auto) when JavaScript is disabled. The same element is 260×40 with scripts on even if no script touches it. The closed shadow host is 900×0 because the shadow is never attached. A scripts-off map cannot trust canvas or closed-shadow boxes on this headless Chromium.
- Deleting an open manual popover moves no siblings, and restoring the node closes it (so later measurements saw a 0 box). Layout dependency is sparse and cheap, as expected, but open UI state is fragile under delete/restore.

These tell us the fixture’s network handling is body-driven, Chromium’s virtual clock is incomplete for mixed timer/CSS pages, and scripts-off measurement has silent geometry holes for canvas and closed shadow.

**2. What would you push further?**

- Fault variants that are not status codes: malformed JSON, truncated body, wrong Content-Type, partial array, or a 200 with an empty body. The 500-with-array result shows status is weak; we need the actual shape the page trusts.
- Virtual clock vs real clock on pages that mix `setInterval`, `requestAnimationFrame`, and CSS. The 2 px animation move and single extra tick are odd; a short matrix of install order, `fastForward`, and `pause` would show what is actually controllable.
- Creative: text-shuffle + forced reflow on the static copy, measuring which boxes change size or wrap, plus a one-shot hover injection on the replayed copy while a delayed REST call is in flight. Both are cheap and reveal text-length and timing dependencies the current maps miss.

**3. What should a second Build loop run?**

```
BUILD LOOP 2

Rules same as before. Use F1 or the extra page from loop 1. Record exact env. Median of 5 + min/max. What the page could notice. Full code + raw output for every RAN.

1. Question: Does F1’s list care about status at all, or only body shape? (re-test the 500-with-array surprise)
   Fixture: F1 replayed copy. Variants: 200 + valid array (baseline), 500 + same array, 200 + `[]`, 200 + `{"ok":true}`, 500 + plain text, 200 + malformed JSON, 200 + truncated array.
   Method: route.fulfill each variant, wait for network idle or __ready, snapshot list row count + first text + any error node. Diff vs baseline.
   Measure: ms (median/min/max of 5); row count; whether __ready becomes true.
   Stuck: only body shape matters (array → 8 rows, non-array → 0). Failed: status alone changes rows.
   Tier: copy. Page notices network body.
   Licence: none.

2. Question: What does page.clock actually freeze on this page? (re-test clock surprise)
   Fixture: F1 (or extra page with timer + CSS animation + Date.now display). Variants: no clock, clock.install + pause, install then fastForward(5000), fastForward without install, real sleep 5 s.
   Method: install observer, set clock, advance, snapshot timer text / animation transform / Date.now delta.
   Measure: ms; timer ticks observed; animation px moved; Date.now delta.
   Stuck: clear matrix of what pauses and what does not. Failed: no measurable difference from real time.
   Tier: copy. Page may notice clock changes if it reads Date or performance.
   Licence: none.

3. Question: Scripts-off canvas and closed-shadow geometry (confirm 0×0)
   Fixture: F1 static (scripts off) vs scripts on, same markup.
   Method: measure getBoundingClientRect and computed style for the canvas and the shadow host in both modes.
   Measure: width/height values (5 runs).
   Stuck: 0×0 scripts-off, normal size scripts-on. Failed: same size both ways.
   Tier: copy. Notices nothing.
   Licence: none.

4. Creative: text shuffle on static copy + box-size diff
   Fixture: F1 static. Sample 8 text nodes.
   Method: page.evaluate to replace textContent with random longer/shorter strings, force reflow, remeasure boxes of those nodes and their parents. Restore.
   Measure: ms per shuffle; number of boxes whose width or height changed >2 px.
   Stuck: some wrapping or truncation visible in boxes. Failed: zero size changes.
   Tier: copy.
   Licence: none.

5. Creative: delayed REST + mid-flight click (extend the 1 s click result)
   Fixture: F1 replayed, /api/items delayed 3 s.
   Method: click the list area at 500 ms, 1000 ms, 1500 ms; record hit target and final row count after body arrives.
   Measure: hit element tag/class; final rows; total ms.
   Stuck: consistent hit on spacer or loading placeholder. Failed: random row hits or page errors.
   Tier: copy.
   Licence: none.

Firefox/WebKit still failed to launch (missing libs, no apt). Skip them unless the environment now has the packages; do not spend the loop on launch retries.
```

**4. Final session file (loop 1)**

```markdown
# docs/research/grok-round3-chaos-engineer.md
# Session 12: chaos-engineer (loop 1)

## 1. Title, date, environment

| Item | Value |
|---|---|
| Date | 2026-12-05 |
| OS | Linux |
| Browser | Chromium 156.0.8078.4 |
| Playwright | 1.64.0 |
| Node | v22.23.3 |
| Python | not used |
| Mode | headless |
| Hardware | no GPU |
| Could not run | Firefox, WebKit (missing libraries, no apt), F4 desktop apps |

## 2. Summary

Tried fault injection on F1’s single `/api/items` call in a replayed copy, scripts-off element deletion for a layout map, clock/locale mutation on an extra page, and a mid-delay click. Faults affect the virtual list according to body shape, not HTTP status. A 500 that still carries the JSON array draws the normal 8 rows. `{"ok":true}` sets `__ready` and draws nothing. Scripts-off deletion is sparse and cheap (median 6.7 ms for 16 elements on an open page). `page.clock.install` does not freeze the 50 ms timer or CSS animation; `fastForward` of 5 s advances `Date.now` ~5 s, adds one tick, and moves the animation 2 px. Scripts-off canvas is 0×0. Firefox and WebKit never launched. No browser diffs.

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (median, min–max ms) | Verdict |
|---|---|---|---|---|---|---|
| 1 | `[]` on `/api/items` → ready, 0 rows | RAN | copy | network body, possible mutation | 48.6 | held |
| 2 | HTTP 500 + JSON array still draws 8 rows | RAN | copy | network body | 45.5 | surprise |
| 3 | text 500 never becomes ready | RAN | copy | network | 825 (16 ticks) | held |
| 4 | 2 s delay: 8 rows, ~40 ticks | RAN | copy | network delay | 2033.7 | held |
| 5 | `{"ok":true}` sets ready, 0 rows | RAN | copy | network body | — | surprise |
| 6 | click at 1 s during 3 s delay hits DIV.spacer | RAN | copy | click, network | 3043.9 (3030.4–3046.9) | held |
| 7 | scripts-off delete map sparse & cheap | RAN | copy | nothing | 557.8 total for 16 fresh; 6.7 (3.4–7) on open page | held |
| 8 | page.clock.install does not freeze timer or CSS | RAN | copy | clock if read | — | surprise |
| 9 | fastForward 5 s: Date.now +5 s, +1 tick, anim +2 px | RAN | copy | clock | — | surprise |
| 10 | scripts-off canvas 0×0 | RAN | copy | nothing | — | surprise |
| 11 | Firefox/WebKit launch | failed | — | — | — | missing libs |

## 4. Experiments

Exact code and raw `@@` output from `out/run.log` are in the Build report (section 9 of the original file). Key RAN results above are taken from Build’s post-run note. Full scripts were not re-readable in this planning environment; treat the numbers as Build’s reported RAN values.

## 5. What failed

- Firefox and WebKit launch failed (missing system libraries, no apt available). No lens was repeated in those browsers.
- `page.clock.install` did not freeze the timer or CSS animation as hoped.
- Restoring a deleted open popover closed it, producing a 0 box in later measurements.
- Scripts-off canvas reports 0×0 (computed width auto).

## 6. Worth keeping

- Body-shape fault injection on the replayed copy (tier: copy, cheap, reveals what the page actually trusts). Playwright Apache-2.0.
- Scripts-off delete-and-restore layout map (tier: copy, median 6.7 ms, sparse). No extra library.
- Mid-delay click to probe loading state (tier: copy). No extra library.

PlayBlocks can ship Playwright (Apache-2.0). No GPL/AGPL used.

## 7. Cheapest to re-run

1. 500 + valid JSON array on F1 replayed copy → still 8 rows (45.5 ms).
2. Scripts-off delete of header → 32 px flow shift; delete of name input → checkbox x 226→45.
3. `{"ok":true}` body → `__ready` true, 0 rows.
4. Click at 1 s while body delayed 3 s → hit DIV.spacer.
5. Scripts-off canvas getBoundingClientRect → 0×0.

Exact one-file re-run snippets are in the Build report.

## 8. Open questions

- Does any status code alone change list behavior, or is it purely body shape?
- Can virtual time be made to pause CSS animations on this Chromium, or is that permanently incomplete?
- How many other elements (canvas, closed shadow, content-visibility) have silent 0-size holes when scripts are off?
- Will the same body-shape behavior appear in Firefox/WebKit once they launch?
- How stable is identity matching if we shuffle text lengths or advance the clock?

Loop 1. Second loop recommended for the fault-shape matrix, clock matrix, and text-shuffle.
```
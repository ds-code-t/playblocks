```markdown
# docs/research/grok-round3-chaos-engineer.md
# Session 12: chaos-engineer (final, loops 1 + 2)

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
| Could not run | Firefox, WebKit (missing libraries, no apt; not retried in loop 2), F4 desktop apps |

## 2. Summary

Fault injection on a replayed copy of F1 shows the virtual list cares about response body shape, not HTTP status. A 500 that still carries the JSON array draws the normal 8 rows (median 45.7 ms) and only adds a console error. `[]` and `{"ok":true}` both set `__ready` and draw 0 rows. Bad JSON never becomes ready (~820 ms, 16 ticks). `page.clock.install` freezes nothing. `pauseAt` freezes `__ticks` and `Date.now` but does not freeze CSS. `fastForward(5000)` after install advances `Date.now` by ~5001 and fires one timer tick, not 100. Scripts-off canvas is 0×0 despite width/height attributes; scripts-on it is 260×40. Closed shadow host is 900×0 scripts-off vs 900×21 scripts-on; `shadowRoot` is null in both. Text shuffle is cheap (median 4.4 ms) and length-sensitive for some nodes. Mid-delay clicks always hit the spacer. Firefox and WebKit never launched.

## 3. Results table

| # | Claim | Tag | Tier | What the page could notice | Numbers (median, min–max ms) | Verdict |
|---|---|---|---|---|---|---|
| 1 | `[]` on `/api/items` → ready, 0 rows | RAN | copy | network body | 48.6 (loop 1) | held |
| 2 | HTTP 500 + JSON array still draws 8 rows + console error | RAN | copy | network body, console | 45.5 (loop 1), 45.7 (loop 2) | held |
| 3 | text 500 or bad JSON never becomes ready | RAN | copy | network | ~825 / ~820 (16 ticks) | held |
| 4 | 2 s delay: 8 rows, ~40 ticks | RAN | copy | network delay | 2033.7 | held |
| 5 | `{"ok":true}` sets ready, 0 rows | RAN | copy | network body | — | held |
| 6 | click during 3 s delay hits DIV.spacer (15 runs) | RAN | copy | click, network | 3043.9 (loop 1); all 15 loop-2 runs | held |
| 7 | scripts-off delete map sparse & cheap | RAN | copy | nothing | 557.8 total / 6.7 (3.4–7) on open page | held |
| 8 | install freezes nothing; pauseAt freezes ticks/Date.now but not CSS | RAN | copy | clock if read | pauseAt: +0 over 400 real ms; anim x +54 | held |
| 9 | fastForward(5000) after install: ~2.2 ms wall, Date.now +5001, 1 tick | RAN | copy | clock | ~2.2 | held |
| 10 | real 5 s wait: 100 ticks; anim x delta ~+27 (loop) | RAN | copy | real time | — | held |
| 11 | scripts-off canvas 0×0 (5 runs); scripts-on 260×40 | RAN | copy | nothing | — | held |
| 12 | closed shadow host 900×0 vs 900×21; shadowRoot null both | RAN | copy | nothing | — | held |
| 13 | text shuffle median 4.4 ms; Save 46→554, ghost 112→565; 6 nodes ≤2 px | RAN | copy | nothing | 4.4 | held |
| 14 | Firefox/WebKit launch | failed | — | — | — | missing libs |

## 4. Experiments

Exact code and raw `@@` output from `out/run.log` are in the Build report. Key measured results (copied from Build’s loop-1 note and loop-2 summary):

- Body shape decides the list. 500 + valid JSON array → 8 rows (45.7 ms median) + console error. `[]` and `{"ok":true}` → `__ready` true, 0 rows. Bad JSON → never ready (~820 ms, 16 ticks).
- Clock matrix: `install` freezes nothing. `pauseAt` freezes `__ticks` and `Date.now` (+0 over 400 real ms) but CSS animation x still +54 (same as no clock). `fastForward(5000)` after install takes ~2.2 ms wall time, moves `Date.now` by ~5001, fires one timer tick. `fastForward` with no prior install leaves `__ticks` at 0 and sets `Date.now` to 5000/5001. Real 5 s wait fires 100 ticks; animation x delta only ~+27 because keyframes loop.
- Scripts-off (5 runs identical): canvas box 0×0 despite attributes 260×40. Scripts-on: 260×40. Closed shadow host 900×0 vs 900×21. `shadowRoot` null in both modes.
- Border-box text shuffle (median 4.4 ms): Save 46→554 wide, ghost span 112→565. Six other nodes (including fixed 180×40 under-glass button) changed ≤2 px.
- Clicks at 500, 1000 and 1500 ms during a 3 s hold: all 15 runs hit `DIV.spacer`. After body: 8 rows, first text `Order 1000`, `scrollTop` 0.

## 5. What failed

- Firefox and WebKit launch failed in both loops (missing system libraries, no apt). No lens was repeated in those browsers.
- `page.clock.install` freezes nothing. `pauseAt` does not freeze CSS animations.
- Restoring a deleted open popover closed it (loop 1).
- Scripts-off canvas and closed-shadow geometry are unreliable (0×0 / 900×0).
- Planning claim “an array draws 8 rows” is wrong for the empty array `[]`.

## 6. Worth keeping

- Body-shape fault injection on the replayed copy (tier: copy, cheap, shows what the page actually trusts). Playwright Apache-2.0.
- Scripts-off delete-and-restore layout map (tier: copy, median 6.7 ms, sparse). No extra library.
- Mid-delay click to probe loading state (tier: copy). No extra library.
- Text-shuffle box-size probe (tier: copy, median 4.4 ms). No extra library.
- Clock matrix (`pauseAt` vs `fastForward` vs real time) to see what virtual time actually controls. No extra library.

PlayBlocks can ship Playwright (Apache-2.0). No GPL/AGPL used.

## 7. Cheapest to re-run

1. 500 + valid JSON array on F1 replayed copy → still 8 rows (45.7 ms) + console error.
2. `[]` or `{"ok":true}` → `__ready` true, 0 rows.
3. Scripts-off canvas getBoundingClientRect → 0×0 (scripts-on → 260×40).
4. Click at 500/1000/1500 ms while body delayed 3 s → all hit DIV.spacer.
5. Text shuffle on Save button → width 46→554 (median 4.4 ms).

Exact one-file re-run snippets are in the Build report.

## 8. Open questions

- Is there any status code or header that changes list behavior independently of body shape?
- Can CSS animations be frozen at all under Playwright’s virtual clock on this Chromium, or is that permanently incomplete?
- How many other elements (canvas, closed shadow, content-visibility, inert) have silent geometry holes when scripts are off?
- Will the same body-shape and clock behavior appear in Firefox/WebKit once the libraries are available?
- How much does text-length sensitivity affect identity matching on larger pages?

Final. Both loops complete on Chromium. Firefox/WebKit remain untested.
```
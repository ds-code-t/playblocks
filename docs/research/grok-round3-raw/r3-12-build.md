The report is [docs/research/grok-round3-chaos-engineer.md](/workspace/docs/research/grok-round3-chaos-engineer.md). Exact logs and scripts are in that file (about 100k characters; prose was cut first). Nothing was pushed. Firefox, WebKit, and F4 did not run.

Chromium 156.0.8078.4, Playwright 1.64.0, Node v22.23.3, headless, no GPU. F1 ignores HTTP status: a 500 with the JSON array still draws 8 rows (median 45.5 ms). `{"ok":true}` sets `__ready` and draws nothing. An open manual popover moves no sibling when deleted, and putting the node back closes it, which is why the later layout sweep recorded a 0 box. `page.clock.install` did not freeze the 50 ms timer or the CSS animation. `fastForward` of 5 s moved `Date.now` by about 5 s, added one tick, and moved the animation 2 px.

```markdown
docs/research/grok-round3-chaos-engineer.md
```

The single required file is the attachment. It has the environment table, the results table, every RAN block with the runner and the `@@` output from `out/run.log`, the cheap re-run output, failures, and the five short re-runs.

---
Build also posted this note after the ideas list arrived:

The brief’s guesses held. Faults hit the list, not the form or the header. A scripts-off deletion map is sparse and cheap. Firefox and WebKit still never launched, so there is no browser diff.

The one thing that does move during a bad `/api/items` call is the page’s own 50 ms timer. Header text, popover, and form state do not.

| Question | Tag | What happened |
|---|---|---|
| Faults on replayed `/api/items` | RAN earlier, plus a 2 s delay today | `[]` is ready and 0 rows (median 48.6 ms). HTTP 500 with the JSON array still draws 8 rows (45.5 ms). A text 500 never becomes ready (825 ms, 16 ticks). A 2 s delay: median 2033.7 ms, 8 rows, 40 or 41 ticks. `{"ok":true}` sets `__ready` and draws nothing. |
| Click at 1 s while the body is held 3 s | RAN today | All 5 runs hit `DIV.spacer`, not a row. There is no loading node. After the body: 8 rows, first text `Order 1000`, `scrollTop` 0, name still empty. Median 3043.9 ms (3030.4–3046.9). |
| Scripts-off delete map | RAN today | 16 fresh documents summed to 557.8 ms. On one already open page, delete-and-restore of all 16 is median 6.7 ms (3.4–7). Header shifts flow by 32 px. `display:none`, absolute glass, closed dialog, and the bottom text move nobody. Deleting the name input only slides the checkbox (x 226→45). |
| Locale / clock text | RAN earlier | Extra page only. `toISOString` stays put. Tokyo rolls the calendar day. `fastForward` does not repaint text and does not scrub CSS. |
| Firefox / WebKit | RAN earlier, not retried | Launch still fails on missing libraries. No apt. No lens was repeated. |

Catch from the static copy: with JavaScript disabled, a `<canvas width="260" height="40">` lays out at 0×0 (`computed width: auto`). The same markup with JavaScript enabled is 260×40 even with no script touching it. Do not use the canvas box in a scripts-off map on this headless shell. The shadow host is also 900×0, because the closed shadow is never attached.

Full code and the raw logs are in [docs/research/grok-round3-chaos-engineer.md](/workspace/docs/research/grok-round3-chaos-engineer.md), section 9. Licence is unchanged: Playwright Apache-2.0, Node built-ins.
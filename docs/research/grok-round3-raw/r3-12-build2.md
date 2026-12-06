Loop 1 is unchanged. Loop 2 was run on the same headless Chromium 156.0.8078.4. The full file, with the new rows and the raw log, is [docs/research/grok-round3-chaos-engineer.md](/workspace/docs/research/grok-round3-chaos-engineer.md).

Body shape still decides the list. A 500 with the JSON array draws 8 rows (median 45.7 ms) and only adds a console error. `[]` and `{"ok":true}` set `__ready` and draw 0 rows. Bad JSON never becomes ready (about 820 ms, 16 ticks). The planning line "an array draws 8 rows" is wrong for `[]`.

`install` still does not freeze anything. `pauseAt` does freeze `__ticks` and `Date.now` (both +0 over 400 real ms) and does not freeze CSS (anim x still +54, the same as no clock). `fastForward(5000)` after `install` takes about 2.2 ms of wall time, moves `Date.now` by about 5001, and fires one timer tick, not 100. Calling `fastForward` with no prior install leaves `__ticks` at 0 and sets `Date.now` to 5000 or 5001. A real 5 s wait fires 100 ticks. The animation x delta there is only about +27 because the keyframes loop.

Scripts off, five runs, all the same: canvas box 0×0 despite attributes 260×40. Scripts on: 260×40. The closed shadow host is 900×0 versus 900×21. `shadowRoot` is null in both modes, so it cannot tell them apart.

Border-box text shuffle (median 4.4 ms): Save went 46→554 wide and the ghost span 112→565. Six other nodes, including the fixed 180×40 under-glass button, did not change by more than 2 px. That does not retract the loop 1 `scrollHeight` result.

Clicks at 500, 1000, and 1500 ms during a 3 s hold: all 15 runs hit `DIV.spacer`. After the body, 8 rows, first text `Order 1000`, `scrollTop` 0. Firefox and WebKit were not retried.
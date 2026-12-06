Loop 2 ran on the same headless Chrome 156.0.8078.4, Playwright 1.64.0, and Node v22.23.3. Loop 1 is unchanged. The updated report, including both scripts and the raw logs, is [docs/research/grok-round3-wildcard.md](/workspace/docs/research/grok-round3-wildcard.md).

Three planning expectations were wrong:

- A 4 px pad does not separate the glass from the button. The boxes are the same rectangle (`600, 72, 180, 40`), so padding both leaves the dHash distance at 0. The three Edit buttons do become different from each other (distances 3, 6, 3), and the F1-to-F3 match is still the wrong cycle, all at distance 0. Save-to-save distance went from 16 to 12.
- `Animation.setPlaybackRate` 0 does not clear the layer reason. `#anim` still says the transform animation is active. The canvas layer is still the accelerated canvas, and that clip still OCRs as `CANVAS TOTAL 42` (confidence 96).
- Playback rate alone does not stop the timer. Over the 200 ms wait the band was 0/6600, the hit stayed `DIV#anim`, and ticks rose by 5. Virtual time then held ticks at 4. A tick read issued after the advance has already returned never runs. The read has to be queued first.

What held:

- Step-40 lattice, popover hidden: 828 calls, 559.1 ms, 28 disagreements. Five are the glass (`#under` versus `#glass`). Twenty-three are the inert band (`BODY` versus `#inertbtn`). `pointer-events` is `none` on the glass and `auto` on the inert div. `elementFromPoint` and `elementsFromPoint` skip both. Observer stayed at zero.
- Orders: network 200, string table 8, layout text 8, PDF 7. The PDF is missing `Order 1007`, which the layout has, plus the other 192. Exact equality still says the canvas phrase is not in the string table. A substring search says it is, because the page script is in that table. The PDF has the closed-shadow text, the content-visibility text, and both invisible strings, and not the canvas words. The print listeners fired 6, 6, and 11, because five timed prints were followed by one more print for the text extract. Print median 9.4 ms (min 8.2, max 22.4).

The five cheapest re-runs across both loops are `C2`, `C1`, `C3`, `C4`, and [vt.mjs](/workspace/research/wildcard/vt.mjs).
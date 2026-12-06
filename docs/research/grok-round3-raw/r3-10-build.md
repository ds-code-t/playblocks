

---
Build also posted this note after the ideas list arrived:

The brief’s open gaps are now in [docs/research/grok-round3-lens-maker.md](/workspace/docs/research/grok-round3-lens-maker.md), rows 41–45 and section 9. The earlier lens results were left as they were.

| Brief item | Result |
|---|---|
| Reduced motion, vision, stylesheet text, modes-page edges, Shoelace, 11px lift | Already measured. Not rerun. |
| F1 breakpoint search | The size `<select>` wraps at 339/340. Scroll height 4982 → 4963. Rows stay 8. Both searches: 92.3 ms (84.7–96.6). |
| Glass | Enters the viewport at 602px. It does not move. `scrollWidth` stays 780 until the viewport passes 780. |
| Bad signature | `getBoundingClientRect` on the sliding `#anim` returned a fake edge at 320/321. The two keys were the same string. Offset boxes ignore the transform. |
| TodoMVC UA vs width | Text identical (145 chars) for a mobile UA at 1280 and a desktop UA at 390. The phone width only changes the input from 550px to 390px. |
| Full-page forced colours | Did not drop. Element crop and full-page crop both mean 216.4 (6164 px). `beforeprint` stays 0. Only `fullPage` fires a resize. |
| Combo + scale 3 OCR | PSM 7 still 0/5 on the forced button at 1x and 3x. PSM 11 is 5/5, confidence 95. Ghost stays 5/5, confidence 93. The opted-in animation stops; the one without the query still moves. |
| Sheet toggle cost | 2.1 ms (1.6–6) and 1.7 ms (1.5–3). |
| Firefox / WebKit | Still not launched. Missing GTK. |

`deviceScaleFactor: 3` did not beat a 1x crop. The page-seg mode did.

<render_file file_path="/workspace/docs/research/grok-round3-lens-maker.md" />
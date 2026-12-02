# select

The query language (query-language decisions 1 to 8): a query in, a node set plus an explanation out. It knows nothing about pages, snapshots or desktops; a backend supplies nodes and runs operands (the snapshot backend is in `snapshot`, the live-page compiler in `steps`).

- Operators: `AND`, `OR`, `NOT` (capital words), `>>` (search inside), parentheses. Binding, tightest first: NOT, AND, OR, `>>`.
- AND runs cheaper operands first (index, dom, style, box, pixels, ocr) and each later operand only narrows.
- Named selectors: `registerSelector('checkout.saveIcon', 'image=icons/save.png', { threshold })`, used as `@checkout.saveIcon`; cycles are errors.
- `explainText()` shows the grouping read, the count after each part, scores, dropped elements with reasons, and warnings (an OR NOT that adds many elements, slow picture operands).
- Pixels: built-in PNG decoding, crop, SSIM (per channel, with a colour factor), and painted-colour share, for `image=` and `paint~` operands. `setImageThreshold()` sets the project threshold (default 0.9).

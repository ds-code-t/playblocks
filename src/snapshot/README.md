# snapshot

Composite snapshot engine (no Playwright, no drivers; offline). Input is a snapshot file `{ v, kind, viewport, html, meta }` whose canonical markup carries capture data in `data-pb-*` attributes (box, display, hit test, cover, overflow and scroll, colors, native path, image hash, value).

- Levels: `visible`, `reachable` (with ordered reveal actions: scroll, expand, open, resize, dismiss), `hidden` (full view only).
- Pre-map: sections and titles, label-to-control matching (explicit, then scored), colors and contrast, indexes by role, name, text, id, and section.
- Queries: `css=`, XPath (`/...`, `xpath=`), `role=button[name="Save"]`, `text=...`, refs (`n12`), and element descriptions (`the last "View" Link in the "Orders" Table`). Human mode returns visible and reachable matches only.
- Same element and how alike: `same.ts` is the one answer to "is this the same element as before?" (`sameOf`, with `identityOf` and `replay` over snapshots, put into the page as it is for live elements); `alike.ts` is the one answer to "how alike are these two pages?" (`howAlike`: by meaning, the visible controls and key text in page order, and by picture where both sides kept one). Screen blocks, clips and the Frozen Page check use them; `alike.test.ts` fails on a comparison made by hand anywhere else in the library.
- Identity: ordered strategies (stable attribute, role+name+section, native path, visual fingerprint, structural path) and `replay` into another snapshot. Each outline line also ends with `fp:<12 hex>` (role, name, structure and test id), printed beside the per-snapshot ref.
- `outline()`: compact agent view. `snapshotChanges` lists the outline lines of the elements two snapshots differ by, from the frames' own changes (`changes.ts`), so a line that only moved with the page is not listed. `snap.diff` adds one `~ colour` line when the most common recorded background changes.

CLI: `playblocks snapshot query|outline|node|replay`.

## Frames: the one way a page is stored

`frames.ts`. A frame is the canonical tree at a moment with its `drawing` (the style sheets, the pictures and fonts the page shows, and a picture of each canvas, video and frame in the window, each an asset's name), read from outside at the same moment. `frameOf(file, drawing)` keeps the tree's facts and drops the capture's own notes and times, so the same page twice is the same frame; `packFrame` gives its bytes and id. A store is a folder: `frames/<id>.json.gz`, each frame once, whole or as its changes against the frame stored before it (`changes.ts`: the elements added, changed or gone by ref, each with its parent, the element before it, its start tag with its box relative to the element around it, and its text; whole when there is no frame before, on navigation, every 25 frames, and when the changes would pass a third of the whole), its id the whole frame's either way; and `assets/<name>`, each asset once by its content. A run's launch folder is one (the reporter stores what the steps attach); so is each agent session's (`.playblocks/snapshots/<session>/`), and each page a person saves on purpose (a Frozen Page check under `frozen/<name>/`, a clip's last page, a screen block's page), kept whole, with `saveFrame` and `savedFrame`. Every frame is checked as it is packed, stored and read: the canonical tree (refs on its elements, no scripts, no shadow roots of its own) and asset names, nothing else, so a store has no place for a second form of a page (`frames.test.ts`). A stored frame is a snapshot: `loadSnapshot` reads one.

`drawFrame(frame, asset)` is the Drawable copy, a view: a page without scripts written from a frame, its sheets in its head and every picture and font inlined, typed values, ticks and choices written as the fields' values, a canvas, video or frame shown as its picture. Picture mode, the Run view, a failure's diagnosis, its self-check and its other window sizes draw it when they ask; it is never stored.

- `snapshotBackend(snap, { screenshot, cwd })` runs `select` queries on a snapshot: CSS, XPath 1 (built in) and XPath 3 (optional `fontoxpath`, picked by syntax; `xpath1=`/`xpath3=` force one), role, text, descriptions, colours (`fg~`, `bg~`, CIEDE2000), and picture operands when a screenshot is given. Ops: `select`, `select.parse`, `select.format`.
- `snapshotData()` (the page as data) gives each element its tag and its own attributes (`attributes`, without PlayBlocks' `data-pb-*` capture marks), so a step can read any attribute: `{{page: elements[name="Top"].attributes.title}}`.

## Sources, policy and merge (composite rebuild C3)

- `sources.ts`: the registry of sources (`dom`, `uia`, `ax-mac`, `atspi`, `pixels`, `ocr`, `override`, ...) with cost and derivation; `independent(a, b)`. `ax-cdp` is derived from `dom` (Chrome computes that tree from the DOM). It is asked for by `ax.query`, not taken on every snap.
- `policy.ts`: `POLICY`, the per-field table (role, name, text, value, box, states) with its rule and source order; `resolve` keeps conflicts as alternatives.
- `merge.ts`: `mergeRecords(file, records, report)` matches records by id, then box overlap, resolves fields, writes provenance (`data-pb-src`, `data-pb-from`, `data-pb-suspect`, `data-pb-residual`, `data-pb-alt`) and adds nodes the tree lacks under the smallest node holding them.
- `frame.ts` (C2): transforms between snapshot boxes, nested frames and pictures.

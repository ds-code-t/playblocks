# snapshot

Composite snapshot engine (no Playwright, no drivers; offline). Input is a snapshot file `{ v, kind, viewport, html, meta }` whose canonical markup carries capture data in `data-pb-*` attributes (box, display, hit test, cover, overflow and scroll, colors, native path, image hash, value).

- Levels: `visible`, `reachable` (with ordered reveal actions: scroll, expand, open, resize, dismiss), `hidden` (full view only).
- Pre-map: sections and titles, label-to-control matching (explicit, then scored), colors and contrast, indexes by role, name, text, id, and section.
- Queries: `css=`, XPath (`/...`, `xpath=`), `role=button[name="Save"]`, `text=...`, refs (`n12`), and element descriptions (`the last "View" Link in the "Orders" Table`). Human mode returns visible and reachable matches only.
- Identity: ordered strategies (stable attribute, role+name+section, native path, visual fingerprint, structural path) and `replay` into another snapshot. Each outline line also ends with `fp:<12 hex>` (role, name, structure and test id), printed beside the per-snapshot ref.
- `outline()`: compact agent view. `diffOutlines` ignores a leading `# ` heading. `applyOutline` rebuilds the later outline from an uncapped diff. `snap.diff` adds one `~ colour` line when the most common recorded background changes.

CLI: `playblocks snapshot query|outline|node|replay`.

- `snapshotBackend(snap, { screenshot, cwd })` runs `select` queries on a snapshot: CSS, XPath 1 (built in) and XPath 3 (optional `fontoxpath`, picked by syntax; `xpath1=`/`xpath3=` force one), role, text, descriptions, colours (`fg~`, `bg~`, CIEDE2000), and picture operands when a screenshot is given. Ops: `select`, `select.parse`, `select.format`.
- `snapshotData()` (the page as data) gives each element its tag and its own attributes (`attributes`, without PlayBlocks' `data-pb-*` capture marks), so a step can read any attribute: `{{page: elements[name="Top"].attributes.title}}`.

## Sources, policy and merge (composite rebuild C3)

- `sources.ts`: the registry of sources (`dom`, `uia`, `ax-mac`, `atspi`, `pixels`, `ocr`, `override`, ...) with cost and derivation; `independent(a, b)`. `ax-cdp` is derived from `dom` (Chrome computes that tree from the DOM). It is asked for by `ax.query`, not taken on every snap.
- `policy.ts`: `POLICY`, the per-field table (role, name, text, value, box, states) with its rule and source order; `resolve` keeps conflicts as alternatives.
- `merge.ts`: `mergeRecords(file, records, report)` matches records by id, then box overlap, resolves fields, writes provenance (`data-pb-src`, `data-pb-from`, `data-pb-suspect`, `data-pb-residual`, `data-pb-alt`) and adds nodes the tree lacks under the smallest node holding them.
- `frame.ts` (C2): transforms between snapshot boxes, nested frames and pictures.

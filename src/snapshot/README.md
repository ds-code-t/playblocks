# snapshot

Composite snapshot engine (no Playwright, no drivers; offline). Input is a snapshot file `{ v, kind, viewport, html, meta }` whose canonical markup carries capture data in `data-pb-*` attributes (box, display, hit test, cover, overflow and scroll, colors, native path, image hash, value).

- Levels: `visible`, `reachable` (with ordered reveal actions: scroll, expand, open, resize, dismiss), `hidden` (full view only).
- Pre-map: sections and titles, label-to-control matching (explicit, then scored), colors and contrast, indexes by role, name, text, id, and section.
- Queries: `css=`, XPath (`/...`, `xpath=`), `role=button[name="Save"]`, `text=...`, refs (`n12`), and element descriptions (`the last "View" Link in the "Orders" Table`). Human mode returns visible and reachable matches only.
- Identity: ordered strategies (stable attribute, role+name+section, native path, visual fingerprint, structural path) and `replay` into another snapshot.
- `outline()`: compact agent view.

CLI: `playblocks snapshot query|outline|node|replay`.

# search

Unified search for agents (Dan, 2026-12-06 14:44). One core, three tiers, over every kind of data
PlayBlocks keeps: composite snapshots, logs and deep logs, what was on screen at each step, and
pictures by their text (OCR where an engine is registered; never pixels in tier 1).

- `search.find` (tier 1): find anywhere, like Ctrl+F. Counts and pointers with a few words.
- `search.narrow` (tier 2): the same or a new query inside one pointer.
- `search.exact` (tier 3): the source's own matcher inside that pointer (composite queries, log
  fields, a picture template or change test inside a box). A picture template takes `--box x,y,w,h`
  and `--min` (default likeness 0.8) and returns every hit ordered by score
  (`found at img:<id>@x,y,w,h (n%)`). The match is normalized cross-correlation. No picture comes back.
- `analyze.run`, `analyze.structure`: the classic analysis on demand.

Pointers: `r1a2b`, `r1a2b/e212`, `r1a2b/e10..e40`, `r1a2b/st9`, `r1a2b/t1000..5000`,
`r1a2b/d4`, `snap:<key>`, `snap:<key>/n12`, `img:<id>@x,y,w,h`.

Plain words match a flat view (lower case, accents and punctuation folded), so `error` finds
`TimeoutError` and `cafe` finds `Café`; `"double quotes"` keep case, `'single quotes'` ignore it,
`/regex/` runs on the raw text. No full-text index: a scan of the plain files.

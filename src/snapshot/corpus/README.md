# Composite corpus

Step C1 of the composite rebuild (`docs/plan.md`, "Composite rebuild"). Real and synthetic captures with the elements a person would describe in them, so every later change to the composite is measured offline.

- `cases.json`: each case names a file, its format (`snapshot`, `uia`, `ax`, `atspi`) and queries with the role and name they should find.
- `site-*.json`: the demo site's pages, captured with `node scripts/composite-dump.ts`.
- `desktop-*.uia.json`: real desktop dumps, from `node scripts/composite-dump.ts --desktop <app>` (CI uploads them as the `corpus-windows` and `corpus-linux` artifacts).
- `synthetic-*.json`: shapes taken from tests, marked `real: false`, to be replaced by real dumps (the WinForms test app, a Mac app).

`node scripts/composite-metrics.ts` prints per case: nodes, convert and query time, queries right/wrong/missed, and finding the element again in changed copies (renamed, shifted, ids gone, both). `--write` updates `docs/regression/composite-baseline.json`; `scripts/composite-metrics.test.ts` fails when a case gets worse.

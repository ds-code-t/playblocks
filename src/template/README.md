# template

`{{...}}` expressions (data-model decisions 3, 4, 9, 10, 14, 15), resolved against an explicit `values` object, then the data layers (override, step, test, run, finished steps, files).

Everything inside `{{ }}` is JSONata (1.8.7), read one of three ways (Phase 31, locked 2026-12-02):

- A literal (`{{42}}`, `{{"text"}}`, `{{true}}`, `{{null}}`) is that value.
- A raw expression starts with `(` or `$` (or `[`, `{`, a quote): `{{(price * qty)}}`, `{{$uppercase(name)}}`, `{{$sum(rows.total)}}`. It runs as written.
- Anything else is a path: `{{customer.address.city}}`, `{{orders[0].id}}`, `{{2fa.code}}`, `{{order-items.first}}`. Bare names are backticked for you; `[ ]` filters and `( )` groups inside a path are raw JSONata. An operator character in a name fails with a hint to use parentheses or backticks.
- Prefixes are read first. Layer pins: `{{run,test:x}}` (only those layers, in that order; layers are override, step, test, run, steps, data). Sources: `env:`, `config:`, `secret:`, `key:` (a key a file declares), `file:path#json.path`; `registerSource()` adds more, each with what it is and a reference that reads from it (`grammar.words --kind source` lists them). A source followed by an expression reads every name from that source: `{{key:$default(appSettings.nickname, "Guest")}}`.
- Nesting: `{{orders[{{index}}].id}}`.
- PlayBlocks functions (beside JSONata's own): `$default(x, v)` (missing or null), `$ifEmpty(x, v)` (blank or empty), `$required(x)` (fails naming x), `$firstNonNull`, `$firstNonBlank`, `$mask`, `$truthy`, `$hasValue`, `$regex`, `$key` (ignore case), and the history picks `$all`, `$first`, `$last`, `$at`, `$lastNonEmpty`, `$firstNonEmpty`, `$firstNumber`, `$count`; `registerFunction()` adds more. An unknown `$name` is reported by `check`.
- History: `{{orderId}}` is the latest save, `{{$all(orderId)}}` or `{{orderId[]}}` every save, `{{orderId[0]}}` the first (when there are several).
- `\{{` is a literal `{{`.
- **Lazy (batch 16, G162):** nothing is looked up until the piece using it runs. Inside an expression each root name is looked up when JSONata reaches it (through a proxy), so a branch never reached (`? :`, `and`, `or`) is never touched; the layer order is unchanged.
- **Everything resolves (G163):** a value that holds a reference resolves it when read, wherever it came from (a data file, or a value saved during the run); chains are followed. A cycle is an `E_TEMPLATE` error naming it (`reference loop: {{a}} -> {{b}} -> {{a}}`); a depth limit (50, `setResolveDepthLimit`) backs it up. Values handed in by the caller (`values`) and overrides are taken as they are.
- **Expressions (batch 17, G166):** a single-quoted `'{{x}}'` inside an expression is a sealed operand, a call to `$__pbref("x")` resolved only when reached, one value whatever it holds (missing: no value, false, a note); a bare `{{x}}` is spliced in as text and must be self-contained; a reference in a double-quoted string fills the string. Then `&&`, `||` become `and`, `or`, and `a ?? b` becomes `$default(a, b)` (left side once), on tokens, never inside quotes. The trace event carries the expression before and after.
- **Tagged literals (G164, G165):** `[~raw: …~]`, `[~mask: …~]` anywhere in a string (more tildes when the text holds `~]`: `[~~raw: …~~]`). Nothing inside resolves; the wrapper stays while the value is saved or combined; `forUse()` takes it off where an action uses the value. A mask keeps only a key (`pbm-<time>-<random>`), its text goes in the mask map. `asRaw`, `asMask` (value types), `resolveRaw` and `unmask` (the reverses; unmask leaves a note through `onTemplateNote`). Logs show raw as written and mask as its key or dots.
- **Truthiness (G166):** `truthy()` trims, peels true pairs of quotes and brackets, lowercases; empty, a number equal to zero, or exactly one of `false`, `no`, `null`, `nil`, `undefined`, `none`, `off`, `nan` is false; null, missing, `[]`, `{}` too.
- **Trace:** every resolution reports its place in the order and its depth (`onResolve`); every top-level template its text before and after filling with the order (`onFill`).
- One reference alone keeps its type; mixed text becomes text. Nothing found is `null`; bad syntax is `E_TEMPLATE`.
- `onResolve` reports every resolved reference with the layers that answered and the names it read (`inputs`); run records keep them. `maskText()` hides every secret seen.

CLI: `playblocks resolve "<template>"`, `playblocks keys.list|show|where|explain|write`.

# template

`{{...}}` expressions (data-model decisions 3, 4, 9, 10, 14, 15), resolved against an explicit `values` object, then the data layers (override, step, test, run, finished steps, files).

Everything inside `{{ }}` is JSONata (1.8.7), read one of three ways (Phase 31, locked 2026-12-02):

- A literal (`{{42}}`, `{{"text"}}`, `{{true}}`, `{{null}}`) is that value.
- A raw expression starts with `(` or `$` (or `[`, `{`, a quote): `{{(price * qty)}}`, `{{$uppercase(name)}}`, `{{$sum(rows.total)}}`. It runs as written.
- Anything else is a path: `{{customer.address.city}}`, `{{orders[0].id}}`, `{{2fa.code}}`, `{{order-items.first}}`. Bare names are backticked for you; `[ ]` filters and `( )` groups inside a path are raw JSONata. An operator character in a name fails with a hint to use parentheses or backticks.
- Prefixes are read first. Layer pins: `{{run,test:x}}` (only those layers, in that order; layers are override, step, test, run, steps, data). Sources: `env:`, `config:`, `secret:`, `key:` (a key a file declares), `file:path#json.path`; `registerSource()` adds more. A source followed by an expression reads every name from that source: `{{key:$default(appSettings.nickname, "Guest")}}`.
- Nesting: `{{orders[{{index}}].id}}`.
- PlayBlocks functions (beside JSONata's own): `$default(x, v)` (missing or null), `$ifEmpty(x, v)` (blank or empty), `$required(x)` (fails naming x), `$firstNonNull`, `$firstNonBlank`, `$mask`, `$truthy`, `$hasValue`, `$regex`, `$key` (ignore case), and the history picks `$all`, `$first`, `$last`, `$at`, `$lastNonEmpty`, `$firstNonEmpty`, `$firstNumber`, `$count`; `registerFunction()` adds more. An unknown `$name` is reported by `check`.
- History: `{{orderId}}` is the latest save, `{{$all(orderId)}}` or `{{orderId[]}}` every save, `{{orderId[0]}}` the first (when there are several).
- `\{{` is a literal `{{`.
- One reference alone keeps its type; mixed text becomes text. Nothing found is `null`; bad syntax is `E_TEMPLATE`.
- `onResolve` reports every resolved reference with the layers that answered and the names it read (`inputs`); run records keep them. `maskText()` hides every secret seen.

CLI: `playblocks resolve "<template>"`, `playblocks keys.list|show|where|explain|write`.

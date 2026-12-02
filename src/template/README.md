# template

`{{...}}` expressions (data-model decisions 3, 4, 9, 10, 14, 15), resolved against an explicit `values` object, then the data layers (override, step, test, run, finished steps, files).

- Keys and paths: `{{customer.address.city}}`, `{{orders[0].id}}`; nesting: `{{orders[{{index}}].id}}`.
- Layer pins: `{{file:users.admin.name}}`, `{{run:x}}`, `{{test,file:x}}` (only those layers, in that order). Layers: override, step, test, run, steps, file.
- Sources: `env:`, `config:`, `file:path#json.path` (a path), `secret:`; `registerSource()` adds more.
- Values: `"text"`, `42`, `true`, `false`, `null`, `[a, b]`, `{name: "x"}`; functions take values and nest; a pipe passes the left side first (`{{x | default("none")}}` is `default(x, "none")`).
- Functions: all, first, last, at, lastNonEmpty, firstNonEmpty, firstNumber, count, default, json, text, number, list, upper, lower, trim, mask; `registerFunction()` adds more.
- History: `{{orderId}}` is the latest save, `{{orderId | all}}` or `{{orderId[]}}` every save, `{{orderId[0]}}` the first (when there are several).
- Escapes: a backslash makes the next character plain (`\|`, `\.`, `\"`); `\{{` is a literal `{{`.
- One reference alone keeps its type; mixed text becomes text. Missing references throw `E_TEMPLATE`.
- `onResolve` reports every resolved reference with the layer that answered (run records keep them). `maskText()` hides every secret seen.

CLI: `playblocks resolve "<template>"`, `playblocks keys.list|show|where|explain|write`.

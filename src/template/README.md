# template

`{{...}}` references resolved against an explicit `values` object, then the current data scope (step → test → worker → run).

- Paths and indexes: `{{customer.address.city}}`, `{{orders[0].id}}`, `{{orders[-1].id}}`; nesting: `{{orders[{{index}}].id}}`.
- Sources: `env:`, `config:`, `file:path#json.path`, `secret:`, `entity:` (from run records); `registerSource()` adds more.
- Filters: `json`, `text`, `default(...)`, `mask`, `upper`, `lower`, `trim`.
- One reference alone keeps its type; mixed text becomes text. Missing references throw `E_TEMPLATE`. `\\{{` is literal.
- `maskText()` hides every secret or masked value seen; `resolve(s, { display: true })` returns the masked form.

CLI: `playblocks resolve "<template>" --values <json>`.

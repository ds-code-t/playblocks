# calls

Service calls as steps: one request shape (`protocol`, `endpoint`, `method`, `headers`, `query`, `cookies`, `body`, `timeout`, `action`, `sql`, `params`) and one response shape (`status`, `headers`, `body`, `rows`, `rowCount`, `error`, `ms`).

- Adapters: `http` (Playwright request client), `soap`, `sqlite` (`node:sqlite`). Add others with `registerAdapter()`. SQLite (and, through optional drivers, Postgres, MySQL/MariaDB, SQL Server, Oracle, and MongoDB) files stay open for reuse in the process; `closeDatabases()` closes them (for example before deleting a database file on Windows).
- Definitions: `calls/<name>.call.json` with `{{...}}` templates, `defaults`, `expect.status`, `saveAs`; or `defineCall()` in code.
- `await call('createCustomer', { name: 'Ava' })` runs as a step, saves the response under the call name, and records request/response (masked, trimmed).
- SQL `{{...}}` references always become bound `?` parameters.
- 4xx/5xx and database errors are results unless `expect.status` is set.

CLI: `playblocks calls list`, `playblocks call <name> --params <json> [--read-only]`.

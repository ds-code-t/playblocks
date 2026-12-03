# config

Zero-setup configuration. Defaults live in `defaults.ts` (installed Chrome or Edge preferred, headless, traces and screenshots kept on failure). A project can extend them in one line:

```ts
// playwright.config.ts
import { defineConfig } from 'playblocks';
export default defineConfig({ timeout: 60_000 });
```

Ops: `playblocks test [files...] [--grep --project --headed --workers --stream]` runs Playwright with the merged config (no config file needed) and returns a compact summary. `playblocks config show [key]` lists every value with its source (`default`, `env`, or the project file). Environment: `PLAYBLOCKS_CHANNEL`, `PLAYBLOCKS_HEADED=1`.

Suites: an ordered suite lists `run:` steps (each a test title with optional `ifItFails`, `if` and `with`), plus `stopAfter` and `acceptableFailures`; each step runs as its own Playwright run, in order, and later tests read the suite map (`{{suite: ...}}`, kept in `.playblocks/suites/`). A plain suite: `data/suites/<name>.yaml` lists `tests` (titles), `tags` and `folders` (inside the test folder); a test joins when any of them picks it. `npx playblocks suite.run <name>` runs each picked test as its own clean Playwright test under one launch whose `launch.json` names the suite; `suite.show <name>` shows the selection and its filter.

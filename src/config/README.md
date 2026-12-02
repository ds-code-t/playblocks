# config

Zero-setup configuration. Defaults live in `defaults.ts` (installed Chrome or Edge preferred, headless, traces and screenshots kept on failure). A project can extend them in one line:

```ts
// playwright.config.ts
import { defineConfig } from 'playblocks';
export default defineConfig({ timeout: 60_000 });
```

Ops: `playblocks test [files...] [--grep --project --headed --workers --stream]` runs Playwright with the merged config (no config file needed) and returns a compact summary. `playblocks config show [key]` lists every value with its source (`default`, `env`, or the project file). Environment: `PLAYBLOCKS_CHANNEL`, `PLAYBLOCKS_HEADED=1`.

# workbench

The Workbench: build, debug, investigate, collaborate on, and teach tests. It only produces finished tests; nothing it creates needs it to run.

- `npx playblocks workbench [--human] [--port]` serves the GUI on 127.0.0.1 (token in the URL) and becomes the session host for CLI calls in the folder.
- It stops on Ctrl+C, a signal, or `npx playblocks host stop`, which sends `POST /stop` with the token from `.playblocks/host.json` (403 without it). Every way runs the same `stop()`: end the collaboration clients, stop the sessions and close their browsers, close the server and its connections, and remove `host.json` while it still describes this Workbench; then `playblocks workbench` returns. `host stop` therefore never signals a Workbench, which on Windows would end it before its browsers close.
- Spec files as blocks (`spec.ts`): the PlayBlocks shape becomes blocks, everything else stays as code blocks, and unchanged blocks are saved byte for byte.
- In-page overlay (`overlay.ts`) and collaboration state (`collab.ts`): chat, question cards, placements, pointing, recording, walkthroughs, demonstrations, shared control.
- Agents read what the person did from one event inbox: `events.wait --after <cursor> [--until <type> --id <id>]`. `ask` and `guide.walkthrough` return an id at once (`--wait` to block).
- Blockly is vendored under `site/vendor/blockly/` (Apache 2.0).

## Blocks, pills and the log view (Phase 29)

- Every slot of a phrase block is a pill (`site/pills.js`, one model shared with the tests): plain text is a grey pill and the sentence stays plain English; `[[ ]]` makes it a live variable; `{{ }}` holds a typed value, a reference with layers and defaults, a file, a key, or the page as data. A position block (`#1,3-7`, counted from one) and a reach-into block (`( pill ).path`) wrap a pill. A changed lookup is marked with `•`; bad syntax turns a pill red (`template.check`).
- Clicking a pill opens its editor: kind and value types, the click-in data tree (`data.tree`), the file selector (`data.files`), layers to untick and drag, both defaults, required, ignore case, list chips, info icons.
- Rows also carry: the compare dropdown and margin on checks, how a save goes in and its rules, where it saves, and the joiner before each phrase.
- Adding steps: a `+` beside the selected step, `/`, or Enter opens one searchable picker; a row's `+` adds a phrase after it. "New step…" opens the builder, which writes an ordinary `defineStep` or `defineFunction` into `blocks/` (`blocks.write`).
- The project's own code is read with Babel and never run (`source.ts`; `blocks.list`, `code.definition`, `code.save`): calls get one argument pill per parameter, and "Open the definition" shows the real TypeScript and saves it. PlayBlocks' built-in steps are read-only.
- The data view opens locked; unlocking warns first. A copy can't keep a `$key`. "Rename everywhere…" lists every place before changing anything (`keys.rename`).
- The log view: a run selector for the whole view, a second run to compare with (`≠` on changed values), the resolution trace on a resolved pill, and the replay bar (by step or by phrase, with the step's screenshot).
- "Show what it runs" opens a run step's flow beside it, read-only. "Split…" opens a second spec or flow in the same workspace; Save writes each file its own blocks.

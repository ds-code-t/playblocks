# workbench

The Workbench: build, debug, investigate, collaborate on, and teach tests. It only produces finished tests; nothing it creates needs it to run.

- `npx playblocks workbench [--human] [--port]` serves the GUI on 127.0.0.1 (token in the URL) and becomes the session host for CLI calls in the folder.
- It stops on Ctrl+C, a signal, or `npx playblocks host stop`, which sends `POST /stop` with the token from `.playblocks/host.json` (403 without it). Every way runs the same `stop()`: end the collaboration clients, stop the sessions and close their browsers, close the server and its connections, and remove `host.json` while it still describes this Workbench; then `playblocks workbench` returns. `host stop` therefore never signals a Workbench, which on Windows would end it before its browsers close.
- Spec files as blocks (`spec.ts`): the PlayBlocks shape becomes blocks, everything else stays as code blocks, and unchanged blocks are saved byte for byte.
- In-page overlay (`overlay.ts`) and collaboration state (`collab.ts`): chat, question cards, placements, pointing, recording, walkthroughs, demonstrations, shared control.
- Agents read what the person did from one event inbox: `events.wait --after <cursor> [--until <type> --id <id>]`. `ask` and `guide.walkthrough` return an id at once (`--wait` to block).
- Blockly is vendored under `site/vendor/blockly/` (Apache 2.0).

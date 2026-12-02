# workbench

The Workbench: build, debug, investigate, collaborate on, and teach tests. It only produces finished tests; nothing it creates needs it to run.

- `npx playblocks workbench [--human] [--port]` serves the GUI on 127.0.0.1 (token in the URL) and becomes the session host for CLI calls in the folder.
- Spec files as blocks (`spec.ts`): the PlayBlocks shape becomes blocks, everything else stays as code blocks, and unchanged blocks are saved byte for byte.
- In-page overlay (`overlay.ts`) and collaboration state (`collab.ts`): chat, question cards, placements, pointing, recording, walkthroughs, demonstrations, shared control.
- Blockly is vendored under `site/vendor/blockly/` (Apache 2.0).

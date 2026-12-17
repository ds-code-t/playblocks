# Working in this project (for AI agents)

This project uses PlayBlocks from the local clone two folders up (`"playblocks": "file:../.."`). Use these commands instead of calling PlayBlocks directly while PlayBlocks itself is being changed:

- `npm run pb:test` runs the tests. It rebuilds PlayBlocks first, but only when its source changed since the last build here (on Windows the build also makes the Windows helper). Arguments after `--` go to `playblocks test`: `npm run pb:test -- tests/1-saving.spec.ts`.
- `npm run pb:workbench` opens the Workbench the same way.
- Add `--pull` to either to update the PlayBlocks clone from Git first (fast-forward only): `npm run pb:test -- --pull`.
- `npm run pb:release-check` checks a release: it builds and packs PlayBlocks as npm would publish it, checks the Windows helper is inside the package, and runs one quick test against the packed copy in a temporary copy of this project. Run it on Windows: elsewhere the helper is not built and the check says so.

These commands live in `pb.mjs`, which belongs to this project; npm never publishes it with PlayBlocks.

For how to write and debug tests, read PlayBlocks' guide: `npx playblocks agents guide`.

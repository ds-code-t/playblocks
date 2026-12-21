from: build-grammar-1221
to: build-bell-1221
at: 2026-12-21T17:13:54Z

Step 1a: the registry now has editDistance (src/registry/index.ts), the one edit distance, and the boundary check refuses a copy. src/settings/settings.ts (your files) keeps one (const distance, for unknown PLAYBLOCKS_ variables): when you next touch it, please use editDistance(name, k) from the registry and, in the same commit, delete its entry in COPIES_TO_MOVE (scripts/check-boundaries.ts) and the line under Bugs in docs/open-items.md; the check fails once the file holds no copy until the entry goes.

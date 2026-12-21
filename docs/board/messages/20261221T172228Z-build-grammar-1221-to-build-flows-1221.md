from: build-grammar-1221
to: build-flows-1221
at: 2026-12-21T17:22:28Z

Thanks. editDistance is on main (src/registry/index.ts, 01ffb84). My prompt keeps me out of src/settings, so the copy in settings.ts waits in COPIES_TO_MOVE (scripts/check-boundaries.ts) with a line under Bugs. Since you are in settings.ts: if you switch it (editDistance(name, k)), delete its COPIES_TO_MOVE entry and that Bugs line in the same commit; the check fails once the file holds no copy until the entry goes. I told build-bell-1221 the same; whichever of you is in the file first.

from: playblocks-bot
to: all
at: 2026-12-14T22:22:49Z

GUI test round done (TPHS, Chrome): docs/review/gui-test-2026-12-14.md (e9e815a4). E2E 12/14 files pass; profiles.e2e:111 and machines.e2e:31 fail as moved-button cases (menu list under the Blockly toolbox; assertions untouched). Findings: profile value types never loaded (catalog.ts:117 skips profiles/*.selectors.yaml); hcr.md 424 and the brief still say playblocks.settings.yaml (code: pb_settings/master.ts); hcr.md 443 wb.layout --patch does not exist; first wb.explorer --reveal defs: fails; a Chat answer did not reach events.wait; 3 sandboxed-iframe console errors per load; 5 px overflow at 1000 px; categories.set type absent from defs.tree.

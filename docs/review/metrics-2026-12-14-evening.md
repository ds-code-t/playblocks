# Agent metrics, evening run (2026-12-14, Linux, Chromium)

Run by the building agent after Dan allowed targeted browser runs here (7:28 PM) and asked for the full metrics collection (7:40 PM). The script is `scripts/agent-metrics.ts` (`npm run build`, then `node scripts/agent-metrics.ts [--json out.json]`); it repeats the rows of the Windows runs in `docs/review/agent-control-retest-2026-12-14.md` (sections 4 to 6) and `docs/review/gui-test-2026-12-14-r2.md` (wb.snap and other metrics), plus the Workbench reads added today.

Machine: a 2-core Linux workspace with Playwright's Chromium 159, headless. Times are not comparable with the Windows runs: page calls here are about 3 times slower than on TPHS (`snap` 93 ms against 19, `step` click 188 against 58). Bytes are comparable: the replies are the same.

## 1. What matters most

1. **Opening a large file in the Workbench takes about 5 s** (3 tests of 80 steps; Grok measured 2.2 s on Windows). It is Blockly drawing the blocks, not PlayBlocks' own code or the server:
   - the page profile during the open: about 3 s in Blockly's render queue (field measuring, connection highlights, `bumpNeighbours` walking every block), 1 s in loading the blocks;
   - the server answers each call in under 1 ms (`pwconfig.show`: 0 ms on the server, 3.2 s as the page saw it, because the page was busy drawing for 26 frames of about 117 ms each);
   - it grows with the number of steps (about 20 ms a step here), so a file of 500 steps would take about 10 s.
   Options are in section 3 (F1).
2. **`wb.snap --deep` is 314 KB (about 78,500 tokens)** for that file. Lean `wb.snap` is 8.7 KB and `--since` 71 B, so the routine path is fine, but one `--deep` would fill a large part of an agent's context. Gap G220 (the snapshot budget) is now measured.
3. **`ops --all` grew from 65 KB to 73 KB today (+13 %)**, and two groups are larger than the whole index: `ops running` 13.8 KB and `ops sessions` 12.2 KB (`ops page` was 8.6 KB this morning and is 2.8 KB now that it is split).
4. **A `snap` reply does not name its snapshot id**, only its file (`.playblocks/snapshots/s1-1.json`), while `snap.diff --since <id>` needs the id. The metrics script had to cut it out of the file name; an agent has to do the same.
5. **The batch-and-diff style is the cheap way through a task**: 5 calls and 586 tokens (472 lean) against 9 calls and 3,760 tokens one call at a time, for the same form-save-delete task. The difference is mostly the plain `snap` of a page with a 40-row table (6.5 KB; 1.2 KB lean, 0.9 KB with `--max 15`).

## 2. Everything measured

| Area | Call | n | Median ms | Worst ms | Bytes | About tokens | ok |
| --- | --- | --- | --- | --- | --- | --- | --- |
| workbench | `first page load to ready` | 1 | 886 | 886 | 0 | 0 | yes |
| workbench | `wb.state (nothing open)` | 3 | 10 | 24 | 1266 | 317 | yes |
| workbench | `wb.open small spec` | 1 | 151 | 151 | 76 | 19 | yes |
| workbench | `wb.snap (small spec)` | 3 | 14 | 14 | 3599 | 900 | yes |
| workbench | `wb.open big spec (3 x 80 steps)` | 1 | 5064 | 5064 | 75 | 19 | yes |
| workbench | `wb.state (big spec open)` | 3 | 8 | 9 | 5759 | 1440 | yes |
| workbench | `wb.snap (big spec)` | 3 | 97 | 108 | 8684 | 2171 | yes |
| workbench | `wb.snap --since (unchanged)` | 3 | 11 | 75 | 71 | 18 | yes |
| workbench | `wb.snap --max 40` | 3 | 33 | 41 | 2838 | 710 | yes |
| workbench | `wb.snap --deep` | 1 | 62 | 62 | 314035 | 78509 | yes |
| workbench | `wb.select #5` | 3 | 86 | 114 | 177 | 44 | yes |
| workbench | `wb.mark block #3 --note` | 3 | 57 | 72 | 167 | 42 | yes |
| workbench | `wb.unmark --all` | 1 | 46 | 46 | 76 | 19 | yes |
| workbench | `spec.tree big` | 3 | 7 | 9 | 275 | 69 | yes |
| workbench | `spec.tree big --depth 3` | 3 | 5 | 7 | 27294 | 6824 | yes |
| workbench | `spec.scope big --line 100` | 3 | 22 | 25 | 3991 | 998 | yes |
| workbench | `grammar.suggest near miss` | 3 | 8 | 16 | 970 | 243 | yes |
| workbench | `defs.tree (top)` | 3 | 3 | 6 | 611 | 153 | yes |
| workbench | `defs.tree builtin/global --counts` | 3 | 3 | 4 | 834 | 209 | yes |
| workbench | `project.search Save` | 3 | 4 | 9 | 51 | 13 | yes |
| workbench | `test --only (one step, Workbench run)` | 1 | 2738 | 2738 | 274 | 69 | yes |
| workbench | `trail.state` | 3 | 3 | 4 | 199 | 50 | yes |
| discovery | `agents guide` | 1 | 1 | 1 | 8912 | 2228 | yes |
| discovery | `ops (the group index)` | 1 | 5 | 5 | 2522 | 631 | yes |
| discovery | `ops --all` | 1 | 2 | 2 | 73436 | 18359 | yes |
| discovery | `grammar.card` | 1 | 3 | 3 | 3378 | 845 | yes |
| discovery | `grammar.card --full` | 1 | 2 | 2 | 5221 | 1305 | yes |
| discovery | `ops page` | 1 | 1 | 1 | 2760 | 690 | yes |
| discovery | `ops snapshots` | 1 | 2 | 2 | 3087 | 772 | yes |
| discovery | `ops pictures` | 1 | 1 | 1 | 1829 | 457 | yes |
| discovery | `ops events` | 1 | 1 | 1 | 1059 | 265 | yes |
| discovery | `ops sessions` | 1 | 1 | 1 | 12236 | 3059 | yes |
| discovery | `ops sentences` | 1 | 3 | 3 | 5380 | 1345 | yes |
| discovery | `ops running` | 1 | 1 | 1 | 13755 | 3439 | yes |
| discovery | `ops records` | 1 | 2 | 2 | 5865 | 1466 | yes |
| discovery | `ops look` | 1 | 1 | 1 | 6489 | 1622 | yes |
| discovery | `ops dashboard` | 1 | 1 | 1 | 2090 | 523 | yes |
| discovery | `ops data` | 1 | 1 | 1 | 6350 | 1588 | yes |
| discovery | `ops calls` | 1 | 1 | 1 | 1111 | 278 | yes |
| discovery | `ops machines` | 1 | 1 | 1 | 2243 | 561 | yes |
| discovery | `ops audit` | 1 | 0 | 0 | 717 | 179 | yes |
| discovery | `ops devtools` | 1 | 1 | 1 | 4757 | 1189 | yes |
| discovery | `ops trials` | 1 | 0 | 0 | 1015 | 254 | yes |
| discovery | `ops grammar` | 1 | 1 | 1 | 2802 | 701 | yes |
| discovery | `ops tools` | 1 | 1 | 1 | 554 | 139 | yes |
| discovery | `ops (how to read on)` | 1 | 0 | 0 | 40 | 10 | yes |
| discovery | `MCP initialize` | 1 | 3 | 3 | 2217 | 554 | yes |
| discovery | `MCP tools/list` | 1 | 2 | 2 | 8522 | 2131 | yes |
| page session | `session start <url>` | 1 | 1407 | 1407 | 162 | 41 | yes |
| page session | `snap` | 5 | 93 | 217 | 6541 | 1635 | yes |
| page session | `snap --max 15` | 3 | 72 | 84 | 879 | 220 | yes |
| page session | `snap --roles button` | 3 | 68 | 72 | 2177 | 544 | yes |
| page session | `find the "Save" Button` | 5 | 81 | 116 | 63 | 16 | yes |
| page session | `step click` | 5 | 188 | 463 | 137 | 34 | yes |
| page session | `step --receipt false` | 5 | 119 | 147 | 95 | 24 | yes |
| page session | `step enter text` | 3 | 216 | 229 | 150 | 38 | yes |
| page session | `step --diff (one change)` | 3 | 174 | 235 | 449 | 112 | yes |
| page session | `watch --since 0` | 3 | 6 | 7 | 1761 | 440 | yes |
| page session | `state.digest` | 3 | 9 | 17 | 161 | 40 | yes |
| page session | `screenshot --marks` | 1 | 223 | 223 | 1402 | 351 | yes |
| page session | `attention.rules` | 1 | 9 | 9 | 1327 | 332 | yes |
| page session | `session stop` | 1 | 133 | 133 | 67 | 17 | yes |
| page session | `session start <url> --lean` | 1 | 333 | 333 | 174 | 44 | yes |
| page session | `snap (lean)` | 5 | 73 | 117 | 1186 | 297 | yes |
| page session | `step click (lean)` | 5 | 201 | 230 | 118 | 30 | yes |
| page session | `watch --since 0 (lean)` | 3 | 7 | 10 | 1137 | 284 | yes |
| page session | `session stop` | 1 | 94 | 94 | 66 | 17 | yes |
| task | `one call per action` | 9 | 1580 | 1580 | 15038 | 3760 | yes |
| task | `batch and --diff` | 5 | 1423 | 1423 | 2343 | 586 | yes |
| task | `batch and --diff, lean` | 5 | 1449 | 1449 | 1886 | 472 | yes |


Notes:
- `wb.state` with the large file open is 5.8 KB: `explorer` 2.8 KB and `markable` (the names `wb.mark` takes) 2.2 KB. The markable list is in every `wb.state`.
- `spec.tree --depth 3` is 27 KB for 240 steps (about 114 B a row).
- `test --only` with one step takes 2.7 s, almost all of it starting Playwright's runner.
- The Workbench's first page load to ready: 0.9 s.

## 3. Changes

| # | Change | Why | Size |
| --- | --- | --- | --- |
| F1 | **Large files open fast.** Either (a) a file over about 60 steps opens with each test collapsed but the one you go to (a collapsed block draws as one line), or (b) the canvas draws only the test in view and the rest as they scroll in. Dan's call: (a) changes what the person sees on opening; (b) does not, but is more work. | Section 1, item 1: 5 s for 240 steps, growing with the file | (a) small, (b) medium |
| F2 | **Built.** A deep `wb.snap` without `--max` is cut to about 50 KB: the block trees keep their first blocks in file order, the parts their first ones, each in proportion, and `cut` says what was left out and how to read all of it (`--save` and `snapshot.query`). Was: `--max`, `--under <part>` or `--save` (a file the agent queries), and says so when asked bare. G220's budget: lean default about 9 KB on a large file; deep never inline over about 50 KB. | 314 KB in one reply | small |
| F3 | **Built.** `sessions` split into `sessions`, `window` and `collab`; `running` into `running`, `setup` and `profiles`; `machine` moved to `machines`. A unit test keeps every group under 7 KB. Was: split `ops running` and `ops sessions` the way `page` was split; keep every group under about 6 KB. | 13.8 and 12.2 KB per lookup | small |
| F4 | **Built.** `snap` replies carry `id` (`s1-1`) beside `file`. | `snap.diff --since` needs it | tiny |
| F5 | **Built.** `wb.state` leaves out `markable` unless asked (`wb.state --markable`, or `wb.mark` lists them on a miss, which it already does). | 2.2 KB in every `wb.state` | tiny |
| F6 | **Not built.** The rows are already compact; the gain (about 16 %, the file name repeated in each `key`) would change the run key that `spec.scope --key` and the records use. Was: `spec.tree` rows: drop empty fields and the `inside` path when `--depth` is given (the tree already shows it). | 27 KB at depth 3 | small |

## 4. Not issues

- Discovery for an MCP client is small: `initialize` 2.2 KB and `tools/list` 8.5 KB (about 2,700 tokens together), the same as this morning.
- `grammar.card` is 3.4 KB (5.2 KB with `--full`); `grammar.suggest` about 1 KB.
- Reads on the Workbench's definitions and project (`defs.tree`, `project.search`, `trail.state`) are all under 1 KB and under 10 ms.
- `wb.select`, `wb.mark` and `wb.unmark` take 46 to 86 ms here: one round trip to the page each.

## 5. After the changes (same script, same machine)

| Call | Before | After |
| --- | --- | --- |
| `wb.snap --deep` (240-step file) | 314,035 B | 46,950 B, with `cut` (88 of 605 blocks, 294 of 1,886 parts) |
| `wb.state` (240-step file open) | 5,759 B | 3,525 B |
| largest `ops <group>` | 13,755 B (`running`) | 6,489 B (`look`) |
| `ops` index | 2,522 B | 2,978 B (four more groups) |

F1 (opening a large file) waits for Dan's choice between (a) and (b).

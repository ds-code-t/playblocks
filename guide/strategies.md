# Testing strategies

Nothing here happens by itself: pick by what you are looking for.

- **A general problem, or what failures have in common**: run wide and fast (many tests, as many workers as the machine can take, which `machine` suggests, and no extra recording), then use the dashboard (`dashboard` for the live one; without a browser, `dashboard_query`; `dashboard_build` writes a static copy to `.playblocks/dashboard/` and gives its page's path; or `dashboard_query` with a one-line search: `dashboard query 'status:failed tag:@smoke since:2d -error:timeout checkout'`; the dashboard's search box reads the same). It keeps the history: whether a test failed before; `overlap` (failures at the same moment with the same message); error scopes (environmental: network, server, browser start; entity: one account or record; universal); `xref` (everything that touched one element); filters by commit, tag and time. Many tests failing together usually means the environment, not the scripts.
- **One specific test**: run it alone, read its diagnosis, switch on the failure recording if the failure is hard to reproduce, try a fix in a sandbox; in the Workbench, use the audit toggle on the block when the question is speed or accessibility. A reported failure: follow the `triage` chapter. When you already know the step, `runs_window --at failure --back` is the cascade; a `view_set` is the slice of the live page you want to keep seeing. Start there instead of a full outline when the question is one control.
- **A leak from an earlier step**: `state_diff --mode full` names cookies, storage and databases that are present on a page that should have started empty. It does not return the values.
- **Did this test change, or did the app?**: `runs_diff <run> --baseline golden` after `runs_baseline <run> set` on a known-good run. `runs_trend <test> --last 8` is that test over time (result, duration, script version, commit). A line that says the baseline is of another definition means the sentences changed. The first matched step that still differs is the behaviour. `export_har` and `export_otel` write a file beside the run and return its path.
- **The service health test**: a standard test that checks every service the tests depend on (`data/services.yaml`), one step and one `service` entity each. `services_init` writes it (`tests/health.spec.ts`) and fills the list; `services_harvest` proposes entries from the service calls and the servers the tests talked to (`--write` adds them); people and agents edit the list freely. Run it alone (`--grep @health`) or first in the regression (an ordered suite), so an outage shows as one clear failure. The dashboard's Services page shows each service, the tests that use it, its last pass and failure, and servers seen but not listed; Rerun checks one now (`services_check`).
- **Business entities** (the accounts, orders and cases the tests work with): a test names each one with `entity('account', 'ACC-1', attrs, 'read' | 'write')`. `entities` lists them with how often the runs that used them failed (a bad record fails every test that touches it); `entities account=ACC-1` shows everything linked to one: its tests and runs, the steps that read or wrote it, the entities that appeared with it, the service calls and errors around it. `runs_window <run> --at failure --kinds entities` lists those a run used around a moment. The dashboard's Entities page shows the same, narrowed by kind or words, and each use of an entity opens that run's flip book there; a run's page lists its own.
- **Sizing a run**: `machine`; more workers than the machine can carry make failures that aren't real (timeouts).
- **What the tests cover**: `coverage` lists every sentence form, tool and setting with the test files that use it (`--missing` for the ones nothing uses; `--write` saves `docs/regression/coverage.md`). It reads the test sources, so it needs no run.

## Which layer to start in

The map is the `tools` chapter. Start at the cheapest layer that can answer, and do not open a heavier one until that reply is not enough. A fresh CLI process is most of the time. Many calls on one MCP connection are the cheap path (ten live calls were about 192 ms on the connection and about 1513 ms as ten processes).

| Question | Start here | What it costs |
| --- | --- | --- |
| What operations exist | `ops` | one index of about 2 KB. Next is one group, still one short reply |
| Where did these words appear | `search_find` | one search. Next is `search_narrow` on one pointer, not the raw log |
| Did this step change the page | `step` (the glance its reply ends with) | one call, 40 lines at most. `snap_diff` for every line |
| What did the page show at a step of a finished run | `glance --run <run> --step 4` | one call, from the pages the run kept |
| Why did a finished run fail | `runs_cause` | one call, instead of the summary, the diff and the first signal as three |
| What was on screen around the failure | `runs_window` | one window. `--back` is the divergence, still one call |
| What changed in a picture | `screenshot_diff` or `shots_text` | a result, not the picture. OCR costs about a second on the computer |
| Did the test change, or the app | `runs_diff --baseline last-pass` | one small table. `runs_trend` when you need the history. Neither is attached to other calls |
| Several questions, one session | `batch` | one call, and it stops on the first error. A standing slice is `view_set`, then `snap --view` |
| A DevTools fact (body, heap, route, accessibility) | the `devtools` group | a summary. `net_get` does not return the body. `mem_snapshot` does not return the heap text |

A view is smaller than a full outline and stays opt-in. Key=value replies (`encoding: "lines"`, or `snap --lines`) are a little smaller than JSON and stay opt-in. The `ops` index did not get smaller as operations were added.

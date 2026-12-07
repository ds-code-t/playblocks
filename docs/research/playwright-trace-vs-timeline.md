# What Playwright's trace holds that PlayBlocks' timeline does not (G98)

Dan, 2026-12-06 20:45: "would it be worth investigating ... the Playwright trace ... do they provide anything we don't that might be useful?" Decided (batch 4): research it, get each useful part through public Playwright APIs where possible, and where only the trace has it, an optional reader that nothing requires.

## Measured (2026-12-07, Playwright 1.65.2, installed Chrome)

A trace of one `setContent` and one `click` on a button that shows after 400 ms (`trace.zip`: `trace.trace`, `trace.network`, `trace.stacks`, screencast frames). Event types in `trace.trace`: `context-options` 1 (carries `version: 10` and `playwrightVersion`), `before` 3, `after` 3, `log` 31, `frame-snapshot` 5, `screencast-frame` 2, `input` 1, `event` 1.

The `log` events are Playwright's waiting log for each call, the passing ones too, keyed by `callId`:

```
waiting for locator('#b')
  locator resolved to <button id="b" ...>Go</button>
attempting click action
  waiting for element to be visible, enabled and stable
  element is not visible
retrying click action
```

## The four things, and how PlayBlocks gets each

| What | Public API? | Built (2026-12-07) |
| --- | --- | --- |
| Every Playwright call, plain code included (title, source line, time, error) | Yes: the reporter's `pw:api` steps (`onStepEnd`, `step.category === 'pw:api'`, with `location`) | Each test's log gets a `pw` entry per call, under its step. |
| The source line of each action | Yes: the same steps' `location` | In the `pw` entries (`file:line`). |
| Response bodies | Yes: `page.on('response')` and `response.body()` | Not built: the watch stream keeps request bodies (masked) and response status, time and size; bodies on every response cost memory and need masking rules for each type. Left as a setting to add when wanted. |
| The waiting log of every call | No: only the trace's `log` events (errors carry it only when a call fails) | An optional reader: when a test has a trace (the project turned Playwright's trace on), PlayBlocks reads `trace.trace` from the zip, checks its `version` (10 known), and adds each call's waiting log to the matching `pw` entry (by order of calls; the log text is masked). An unknown version is skipped with a note; no trace, nothing happens. PlayBlocks never needs it. |

## Why not read more of the trace

Its frame snapshots and screencast overlap the timeline (composites, deltas, pictures) and are in Playwright's internal, versioned format: building on them would tie PlayBlocks to it (Dan, 20:42). The reader takes only the waiting log, which nothing public offers.

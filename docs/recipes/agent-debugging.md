# Recipe: an agent debugging a failing test

The cheapest path for an AI agent, in the order it usually pays off. Every command accepts `--lines` (one `key=value` line per item, smaller than JSON).

## 1. Read what the run already recorded

The `test` reply already names, for each failure, what was expected and what the page had, the sentence that failed, and close names on the page ("Did you mean ...?"). A failed test's run record holds `diagnosis.md` (page errors with their first stack frame, failed and 4xx/5xx requests, console errors and warnings (a missing favicon left out), the last input on the page, the last steps), all up to the failure, never of a cleanup after it, and `watch.ndjson` (every browser event, one JSON object per line, each with the step that was running). Start with the diagnosis; grep the NDJSON for the request id or the step it names.

```
playblocks records.list --lines
# open playblocks-results/<launch>/<test>/attachments/*diagnosis.md
```

## 2. Reproduce live and watch

```
playblocks session start --url https://shop.test --lines
playblocks act 'click the "Pay" Button' --lines
playblocks watch --level warn --lines              # errors and warnings so far
playblocks watch --kinds net --match /api/pay --lines
playblocks diagnose --lines
```

`watch` returns `next`; pass it back as `--since` to read only what is new. `--wait 30000` blocks until a matching row arrives (with `--human`, until the person clicks or types on the page).

## 3. Try a fix without touching the project

```
playblocks sandbox.create fix-pay --owner agent
playblocks sandbox.write fix-pay tests/pay.spec.ts --from /tmp/pay.spec.ts
playblocks sandbox.run fix-pay tests/pay.spec.ts --lines   # spec files after the name, --files, or both
playblocks sandbox.diff fix-pay --lines
```

With no files it runs the whole sandbox. When Playwright cannot load the tests (a package a spec imports is missing, a syntax error), the reply is `E_CONFIG` with Playwright's first error and a fix such as `npm i -D @playwright/test`, not "0 failed, 0 passed"; a web server that did not start adds its last lines, and "No tests found" names the spec files that are not there. When it passes, show the person the diff; `sandbox.promote fix-pay` copies the change into the project (it refuses files the project changed meanwhile), and `sandbox.drop fix-pay` cleans up. Sandboxes expire after 24 hours (`sandbox.clean`).

## 4. Ask the person, and wait for them

`chat.send` to ask, then `watch --human --wait 60000` (their input on the page) or `events.wait --until <type>` (their chat answer) to wake the moment they answer or act.

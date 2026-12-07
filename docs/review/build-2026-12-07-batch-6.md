# Build 2026-12-07: batch 6, agents (G119)

**Locked and not built:** nothing. The dashboard lists the review lines through its ordinary log search (level warning, text "identity review:"); it has no page of its own for them (judgment call 5).

## What was built

G119 (CS 46): no separate `structure.yaml`. Which attributes to trust in an app is an ordinary setting on the profile's block, `profiles/<App>/profile.yaml`:

```yaml
attributes:
  trust: [data-testid]
  distrust: [id]        # ids change on every build
learned: { environments, attributes (verdict and why), groups, sections }   # profile.learn's evidence
```

`profile learn` writes it (merged with what was learned before), re-finding reads it through the profile in force (setting `profile`), and an old `apps/<App>/profile/structure.yaml` is migrated by `profile learn` and `profile list`. An identity fallback is an info line in the run log; with the new inherited setting `profileEvaluation` on it is a warning starting "identity review:"; a step naming a distrusted attribute (an attribute check, a page query) is a warning.

Where: `src/steps/profiles.ts` (`profileTrust`, `trustedKeys`, `migrateStructureFiles`, `writeLearned`, `identityFallback`, `warnIfDistrusted`), `src/steps/ops.ts` (`profile.learn`), `src/steps/run.ts` (the `every` re-finding's signature and its fallback line), `src/steps/ondriver.ts` (desktop and snapshot re-finding), `src/describe/refind.ts` (the `trusted` clue). Tests: `profiles.test.ts`, `structure.test.ts`, `profiletrust.e2e.ts`.

## Judgment calls (what, why, how to undo)

1. **The trust lists live under `attributes:` on the profile's block,** with the evidence under `learned:`. A profile is the app's folder of definitions (batch 5), so the app's profile block is the natural place. Undo: `profileTrust` and `writeLearned`.
2. **Learning never moves an attribute the person placed:** `profile learn` adds only attributes in neither list (strong to `trust`, the rest to `distrust`). Otherwise editing the setting would be undone by the next learn. Undo: `writeLearned`.
3. **Re-finding in steps:** a distrusted `id` or `data-testid` is left out of the signature; each trusted attribute the element carries is one more clue (`trusted`, "name=value"), worth as much as an id when one candidate holds it. On the desktop and in snapshot replay the identity's keys are the usual ones plus the trusted, less the distrusted. Undo: `sign` in `actOnEach`, `trusted()` in `ondriver.ts`.
4. **What counts as a fallback:** found again with no id, test id or trusted attribute in common with what was remembered (steps), or an identity whose first strategy is not an attribute (desktop). The first element of an `every` is not a re-find and logs nothing.
5. **"In the dashboard for review":** with `profileEvaluation` on, each fallback is a warning starting "identity review:", which the dashboard's log search and run view already show; no new page. Undo or extend: `identityFallback` in `profiles.ts`.
6. **A distrusted attribute is warned when a phrase names it under the hood** (`has the id attribute`, `where "css=[id=…]"`), in human and full mode. Undo: `warnIfDistrusted` calls in `run.ts` and `ondriver.ts`.
7. **Migration runs on `profile learn` and `profile list`,** removes the old file and its folder when empty, and is reported (`migrated`). No other command migrates.

Tests: `npm run check` passes; e2e `profiletrust`, `every`, `pega`, `markers`, `agent` pass.

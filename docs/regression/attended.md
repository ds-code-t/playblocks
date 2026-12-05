# Attended regression

Checks that need a real desktop and a person at it, which CI cannot run and human mode cannot stand in for (Dan, voice, 2026-12-04 17:46, locked). It is separate from CI and from `npm run check`, and runs only when Dan asks for it ("Run the attended regression", or one section of it). Results go in `docs/regression/runs/<yyyy-mm-dd>-attended.md`, with the same scoreboard as the HCR (`hcr.md`, section 1).

Why these cannot run in CI: GitHub's Windows runner gives UI Automation an app's window without its controls (no screen session), so typing, dialogs, drag and picture operands on a desktop need a real one; GitHub's Mac runners cannot be granted the Accessibility permission that desktop control needs (it is given by hand in System Settings).

## Windows (a real Windows PC, a person present)

| ID | What | Where it is written |
|---|---|---|
| A-W01 | The HCR's Windows section: PB-HCR-W01 to W15, including W02 (the step sentence as rewritten), W06, W13 (display scaling), W14 (an elevated window), W15 (a hard-killed host) | `hcr.md`, Windows section |
| A-W02 | Desktop controls in a running app: typing, `accept/dismiss the next Dialog` (with the dialog wait setting), drag, tabs | `examples/consumer/tests/45-windows-apps.spec.ts`, run on the PC with a screen |
| A-W03 | Picture operands (colour and image) on a desktop window | `examples/consumer/tests/45-windows-apps.spec.ts`; `gaps.md` G3 |
| A-W04 | Locks: two runs sharing one desktop wait for each other (the machine lock, held for the whole test) | `docs/plan.md`, "Locks and throttling" |
| A-W05 | Round 7's retest list | `docs/review/build-2026-12-04.md` |

## Mac (a real Mac, a person to grant permissions)

| ID | What | Where it is written |
|---|---|---|
| A-M01 | First run of the Mac backend: set-up, the Accessibility and Screen Recording permissions, open TextEdit, find its menu, type, read `$APP`, close | `docs/desktop-mac.md` |
| A-M02 | Keys by system: `Select all`, `Copy`, `Paste` press Command on the Mac; `Control` is the real Control key | `docs/plan.md`, "Keys by system" |
| A-M03 | The desktop regression of A-W02 and A-W03 on a Mac test app | `docs/plan.md`, tech debt |

Who runs the first Mac check is held for the next build (Dan, 17:46).

## Linux

Linux desktop checks run in CI (`linux-desktop` job, gedit on a virtual display) and need no attended part today.

## The full-coverage gate (R12-11)

`npm run regression:coverage` and `playblocks coverage --strict` are the same gate and both fail (a non-zero exit) while any phrase form, operation or setting lacks a test in the demo project and one through the Workbench. The repository is not expected to pass it today: on 2026-12-04 it lists about 120 features short (for example the `dialogWait`, `maskScreenshots` and `maskShortValues` settings). It is a goal measured on request, not a check that `npm run check` or CI runs; the per-feature check in `npm run check` (every feature has some test, or a written reason) is the one that must pass.

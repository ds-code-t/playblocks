# Shared utilities

Generated from `src/modules.json` (`npm run backbone`); do not edit by hand. Each is the one place its job is done: use it, and never write a copy of it in another module (`npm run check:boundaries` finds the known copies). A new shared utility is a module with `shared` in `src/modules.json`.

## `driver-browser` (`src/driver-browser/index.ts`)

Every picture Playwright takes of a page, a locator or an element (`shot`): taken with the text caret left as it is, so nothing is written into the page for a picture. The browser driver, its complete copy and its views live here too.

Public names: `BrowserDriver`, `completeCopy`, `exposeClosedRoots`, `openCopy`, `otherSizes`, `pageVariants`, `passiveLock`, `shot`, `sizesLine`, `tryVariants`.

Never by hand: `page.screenshot(`.

## `paths` (`src/paths/index.ts`)

Every path that is stored, written by a person (a step, a data file, a template) or sent to another machine: the "/" form PlayBlocks stores, a written path checked and resolved for the machine and OS it is meant for (with an explicit message when it cannot be used there), a program to open, and a Windows command line built from a list of arguments. Paths that stay on this computer otherwise use Node's own path tools.

Public names: `forTarget`, `local`, `LOCAL_OS`, `osOf`, `pathKind`, `pathProblem`, `programFor`, `relativePosix`, `TargetOs`, `toPosix`, `windowsCommandLine`.

Never by hand: `replaceAll('\\', '/')`, `replace(/\\/g, '/')`, `split(sep).join('/')`.

## `registry` (`src/registry/index.ts`)

Every operation (`defineOp`: its parameters, tags and reply envelope) and every error a person or agent sees (`PbError`: a code, a message, and a tentative possible cause).

Public names: `asLines`, `checkDefinition`, `DefEntry`, `DefinedAt`, `defineKind`, `defineOp`, `Envelope`, `ERROR_CODES`, `invoke`, `invokeActor`, `InvokeOptions`, `invokeSurface`, `isHumanOp`, `KindDef`, `KindEntry`, `kindId`, `KindPart`, `kinds`, `KindWrite`, `lazyModule`, `missingPlaywright`, `noteTrialCall`, `OpContext`, `OpDef`, `opEntry`, `OpTags`, `Params`, `ParamSpec`, `PbError`, `ProgressNote`, `raceSignal`, `Registry`, `servedKind`, `surface`, `Surface`, `SURFACES`, `tagString`, `toErrorInfo`, `TrialCall`, `unexplained`, `validate`, `Written`.

## `watch` (`src/watch/index.ts`)

Whether, where and how a page changed: the one change feed of a page (`feedOf`), which reads Chrome's counters from outside and keeps the one observer a page may carry. Every script of PlayBlocks' own that runs unseen in a tab is put there by `IsolatedWorld`. The watch stream of a page lives here too.

Public names: `BODY_CAP_DENSE`, `ChangeEntry`, `codeOf`, `counterDelta`, `diagnose`, `diffDigest`, `digestNames`, `digestStorageState`, `EMPTY_DIGEST`, `feedMarksSource`, `feedOf`, `FeedStamp`, `hashText`, `IsolatedWorld`, `NamedHash`, `readSample`, `redactText`, `setWatchMasker`, `StateDigest`, `StepCounters`, `STORED_KINDS`, `Watch`, `WatchInput`, `WatchRow`, `watchTimeline`, `WorldAt`.

Never by hand: `Page.createIsolatedWorld`, `Runtime.addBinding`.

## `win-helper` (`src/win-helper/index.ts`)

Every call into Windows: the Windows helper program, one request per line (`helperOnce` for a single answer, the driver's backend for a session). Nothing starts PowerShell, cmd or a script host.

Public names: `asciiJson`, `HELPER_FILE`, `helperExe`, `helperOnce`, `helperSpawnOptions`, `missingHelper`, `startFailure`.

Never by hand: `powershell.exe -`, `-ExecutionPolicy`, `Add-Type`.

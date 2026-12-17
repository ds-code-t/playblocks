# Shared utilities

Generated from `src/modules.json` (`npm run backbone`); do not edit by hand. Each is the one place its job is done: use it, and never write a copy of it in another module (`npm run check:boundaries` finds the known copies). A new shared utility is a module with `shared` in `src/modules.json`.

## `paths` (`src/paths/index.ts`)

Every path that is stored, written by a person (a step, a data file, a template) or sent to another machine: the "/" form PlayBlocks stores, a written path checked and resolved for the machine and OS it is meant for (with an explicit message when it cannot be used there), a program to open, and a Windows command line built from a list of arguments. Paths that stay on this computer otherwise use Node's own path tools.

Public names: `forTarget`, `local`, `LOCAL_OS`, `osOf`, `pathKind`, `PathKind`, `pathProblem`, `programFor`, `relativePosix`, `TargetOs`, `toPosix`, `windowsArg`, `windowsCommandLine`.

Never by hand: `replaceAll('\\', '/')`, `replace(/\\/g, '/')`, `split(sep).join('/')`.

## `registry` (`src/registry/index.ts`)

Every operation (`defineOp`: its parameters, tags and reply envelope) and every error a person or agent sees (`PbError`: a code, a message, and a tentative possible cause).

Public names: `activeTrial`, `allows`, `applyWhere`, `asLines`, `Availability`, `DEF_KINDS`, `DefEntry`, `DefinedAt`, `defineOp`, `DefKind`, `Effect`, `ENTRY_SECTIONS`, `Envelope`, `ERROR_CODES`, `ErrorCode`, `ErrorInfo`, `invoke`, `invokeActor`, `InvokeOptions`, `invokeSurface`, `isHumanOp`, `KIND_NAMES`, `kindId`, `lazyModule`, `LIST_SECTIONS`, `MAP_SECTIONS`, `missingPlaywright`, `Mode`, `noteTrialCall`, `OpContext`, `OpDef`, `opEntry`, `opExample`, `OpTags`, `Params`, `ParamSpec`, `ParamType`, `PbError`, `pickFields`, `ProgressNote`, `raceSignal`, `ReadOptions`, `Registry`, `surface`, `Surface`, `SURFACES`, `tagString`, `Tier`, `toErrorInfo`, `TrialCall`, `unexplained`, `validate`, `View`.

## `win-helper` (`src/win-helper/index.ts`)

Every call into Windows: the Windows helper program, one request per line (`helperOnce` for a single answer, the driver's backend for a session). Nothing starts PowerShell, cmd or a script host.

Public names: `asciiJson`, `HELPER_FILE`, `helperExe`, `helperOnce`, `helperSpawnOptions`, `missingHelper`, `OnceRunner`, `startFailure`.

Never by hand: `powershell.exe -`, `-ExecutionPolicy`, `Add-Type`.

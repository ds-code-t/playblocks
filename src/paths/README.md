# paths

The shared path utility. Every path PlayBlocks stores, reads from a step or a data file, or sends to another machine goes through it, so the rules live in one place.

- **Stored paths** (run records, project files, replies): `toPosix` and `relativePosix` give the "/" form, the same on every OS. Paths that stay on this computer are otherwise built with Node's own path tools.
- **Written paths** (a step, a data file, a template value): `forTarget(path, { os, base, machine })` checks and resolves a path for the machine it is meant for, which may be another machine with another OS; `local(path)` does it for this computer. The universal form is a relative path with "/" (`uploads/report.pdf`), resolved against the project; an absolute path belongs to one OS (`C:\...` Windows, `/...` Linux and Mac) and is never translated to another. Names Windows does not allow (`< > : " | ? *`, reserved device names, a trailing dot or space) are refused before anything runs.
- **Programs** to open: `programFor(app, { os })` passes a name or a link as it is and checks a path for that machine.
- **Arguments** always travel as a list and never through a shell; Windows takes one command line, so `windowsCommandLine` builds it by Microsoft's rule (the Windows helper quotes the same way).
- Every refusal is `E_INPUT` naming the path, the machine and its OS, what was wrong, and what to write instead.

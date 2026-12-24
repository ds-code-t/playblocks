// Where the tests of one run hand each other what they share through files: what is saved to the run (its
// map, with the large values beside it) and what a step with `reuse: 'run'` keeps. It holds values and logins as
// they are, secrets too, and lasts that run at most (principle 15).
//
// - Each run has a folder of its own, named by the process that is the run: two at once, and one inside another,
//   share nothing, and none reads what a run before it saved.
// - The run's own start makes it and tells its workers which it is; the run's end takes it away.
// - A test under a config of Playwright's own has no run of PlayBlocks'. The process that started its worker is
//   the run then, and nobody tells of its end.
// - What a run that was killed left, or one with no end, goes as soon as the next one looks there.
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** What tells a run's workers its folder. */
const RUN_FOLDER = 'PLAYBLOCKS_RUN_FOLDER';

/** Whether a process of this computer is still running. */
export function alive(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * A process by its number and, where the computer tells it (Linux), when it started: the first process of
 * every container has one number, and a project's folder may outlive them all.
 */
function processName(pid: number): string {
  try {
    // Its name stands in brackets and may hold anything; its start is the 20th field after it.
    const told = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return `${pid}-${told.slice(told.lastIndexOf(')') + 2).split(' ')[19]}`;
  } catch {
    return String(pid);
  }
}

/** The folder of a process in one that holds a folder for each; those of processes that are gone go. */
export function folderOfProcess(all: string, pid = process.pid): string {
  for (const name of existsSync(all) ? readdirSync(all) : []) {
    const its = Number.parseInt(name, 10);
    if (!alive(its) || processName(its) !== name) rmSync(join(all, name), { recursive: true, force: true });
  }
  return join(all, processName(pid));
}

let ownFolder: string | undefined;
/**
 * Live sessions are no run's: what they save to the run is held in a folder of their own, so no run
 * reads it or clears it, for as long as one is open. With none it goes, with every value in it.
 */
export function ownRunFolder(folder: string | undefined): void {
  if (ownFolder && ownFolder !== folder) rmSync(ownFolder, { recursive: true, force: true });
  ownFolder = folder;
}

const storesIn = (results: string): string => join(results, '.run-store');

/** The run starts: nothing is shared in it yet, and what it will share is in this folder of its results. */
export function beginRunFolder(results: string): void {
  const folder = folderOfProcess(storesIn(results));
  rmSync(folder, { recursive: true, force: true });
  process.env[RUN_FOLDER] = folder;
}

/** The run is over, and with it what its tests shared. */
export function endRunFolder(): void {
  const folder = process.env[RUN_FOLDER];
  if (!folder) return;
  rmSync(folder, { recursive: true, force: true });
  delete process.env[RUN_FOLDER];
}

/** Where a test finds its run, when no run of PlayBlocks' told it. */
let found: { results: string; folder: string } | undefined;

/** Where what this run's tests share is: the live sessions' own folder, or the run's. */
export function runFolder(): string {
  const told = ownFolder ?? process.env[RUN_FOLDER];
  if (told) return told;
  const results = resolve(process.env.PLAYBLOCKS_RESULTS_DIR ?? 'playblocks-results');
  if (found?.results !== results) {
    const run = process.env.TEST_WORKER_INDEX === undefined ? process.pid : process.ppid;
    found = { results, folder: folderOfProcess(storesIn(results), run) };
  }
  return found.folder;
}

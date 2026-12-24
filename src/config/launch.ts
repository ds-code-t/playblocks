// The Workbench's layer of the launch block: the
// person's own choices for Workbench runs (headed, base address, which Playwright projects,
// workers, and any setting such as the pace between steps). It replaces `.playblocks/prefs.json`:
// it is never saved to a file. It lives while the Workbench runs, and each Workbench run gets it
// as its launch block's last layer (settings through PLAYBLOCKS_LAUNCH; Playwright's own options
// as the run's options, where Playwright takes them at the start).

import { PbError } from '../registry/index.ts';

export interface WorkbenchLaunch {
  /** Playwright projects to run (empty: as the config says). */
  projects?: string[];
  headed?: boolean;
  baseUrl?: string;
  workers?: number;
  /** PlayBlocks settings for Workbench runs (stepPause is the pace between steps). */
  settings?: Record<string, unknown>;
}

const layers = new Map<string, WorkbenchLaunch>();
/** The folders whose Workbench is open in this process. */
const open = new Set<string>();

/** A Workbench is open here: it keeps the person's choices till it is closed, which the function given back says. */
export function openWorkbenchLaunch(cwd: string): () => void {
  open.add(cwd);
  return () => {
    open.delete(cwd);
    layers.delete(cwd);
  };
}

/** The person's own choices (what a Workbench run sets by itself, the settings table's rows say). */
export function workbenchLaunch(cwd: string): WorkbenchLaunch {
  return { ...layers.get(cwd) };
}

export function setWorkbenchLaunch(cwd: string, next: WorkbenchLaunch): WorkbenchLaunch {
  if (!open.has(cwd))
    throw new PbError('E_STATE', 'no Workbench is open in this folder, so nothing would keep the choice', {
      possibleCause:
        'this may be because it is to be started first (npx playblocks workbench); one run takes a setting from its variable (PLAYBLOCKS_STEP_PAUSE=300 npx playblocks test)',
    });
  const v: WorkbenchLaunch = { ...next };
  if (!v.projects?.length) delete v.projects;
  if (!v.baseUrl) delete v.baseUrl;
  if (!v.headed) delete v.headed;
  if (!v.workers) delete v.workers;
  if (!v.settings || !Object.keys(v.settings).length) delete v.settings;
  layers.set(cwd, v);
  return v;
}

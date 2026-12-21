// The Workbench's layer of the launch block: the
// person's own choices for Workbench runs (headed, base address, which Playwright projects,
// workers, and any setting such as the pace between steps). It replaces `.playblocks/prefs.json`:
// it is never saved to a file. It lives while the Workbench runs, and each Workbench run gets it
// as its launch block's last layer (settings through PLAYBLOCKS_LAUNCH; Playwright's own options
// as the run's options, where Playwright takes them at the start).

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

/** The person's own choices (what a Workbench run sets by itself, the settings table's rows say). */
export function workbenchLaunch(cwd: string): WorkbenchLaunch {
  return { ...layers.get(cwd) };
}

export function setWorkbenchLaunch(cwd: string, next: WorkbenchLaunch): WorkbenchLaunch {
  const v: WorkbenchLaunch = { ...next };
  if (!v.projects?.length) delete v.projects;
  if (!v.baseUrl) delete v.baseUrl;
  if (!v.headed) delete v.headed;
  if (!v.workers) delete v.workers;
  if (!v.settings || !Object.keys(v.settings).length) delete v.settings;
  layers.set(cwd, v);
  return v;
}

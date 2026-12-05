// The Workbench's layer of the launch block (Dan, voice, 2026-12-04 16:23 to 16:33, locked): the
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

/**
 * The Workbench layer's own defaults (Dan, voice, 2026-12-05 10:28): Workbench runs update the
 * local dashboard. The person can switch it off for their runs like any other choice.
 */
export const WORKBENCH_DEFAULTS: Record<string, unknown> = { localDashboard: true };

export function workbenchLaunch(cwd: string): WorkbenchLaunch {
  const v = layers.get(cwd) ?? {};
  return { ...v, settings: { ...WORKBENCH_DEFAULTS, ...(v.settings ?? {}) } };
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

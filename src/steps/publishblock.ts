// Publishing is run-wide: the publish setting is set on the root profile or the launch block, and
// the run's results are added to the target when the run ends. The worker only notes the request
// in the test's record; the reporter, which writes the record, publishes once the run's records are
// complete. The local dashboard is rebuilt at the run's end when localDashboard is on.
import type { Scope } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { currentSettings, type PublishSetting } from './settings.ts';

/** A publish setting as a target and its token's variable, or nothing when it is off. */
export function publishTarget(v: PublishSetting | undefined): { to: string; token?: string } | undefined {
  if (!v || v === 'off') return undefined;
  if (typeof v === 'string') return { to: v.trim() };
  return { to: v.to.trim(), ...(v.token ? { token: v.token } : {}) };
}

function note(t: { to: string; token?: string }): void {
  recordEvent({ type: 'publish', to: t.to, ...(t.token ? { token: t.token } : {}), level: 'run' });
}

/** At a test's end: the run's publish and the local dashboard, from the root profile or the launch block. */
export function notePublishAtTestEnd(testScope: Scope): void {
  const above = currentSettings(testScope.parent ?? testScope);
  const run = publishTarget(above.publish);
  if (run) note(run);
  if (above.localDashboard) recordEvent({ type: 'publish', local: true, level: 'run' });
}

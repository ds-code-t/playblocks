// The publish block (Dan, voice, 2026-12-05 10:20 to 10:28, locked): a setting that sits at the
// start of what it covers and acts when that finishes. On a step, a block or a flow, at that
// block's end; on a test, at the test's end; on the master or launch block, at the end of the run.
// The worker only notes the request in the test's record; the reporter, which writes the record,
// publishes once the record is complete (the run's own at the run's end). The local dashboard is
// rebuilt at the run's end when the launch block's localDashboard setting is on.
import { onScopeEnd, type Scope } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { MASTER_NAME } from './master.ts';
import {
  currentSettings,
  onSettingsSet,
  ownSettings,
  type PublishSetting,
  type Settings,
} from './settings.ts';

/** A publish setting as a target and its token's variable, or nothing when it is off. */
export function publishTarget(v: PublishSetting | undefined): { to: string; token?: string } | undefined {
  if (!v || v === 'off') return undefined;
  if (typeof v === 'string') return { to: v.trim() };
  return { to: v.to.trim(), ...(v.token ? { token: v.token } : {}) };
}

function note(
  t: { to: string; token?: string },
  level: 'step' | 'test' | 'run',
  s: Settings,
  block?: string,
): void {
  recordEvent({
    type: 'publish',
    to: t.to,
    ...(t.token ? { token: t.token } : {}),
    level,
    keepDays: s.keepRunsDays,
    keepSize: s.keepRunsSize,
    ...(block ? { block } : {}),
  });
}

const isMaster = (s: Scope) =>
  s.name === MASTER_NAME && (s.parent?.kind === 'worker' || s.parent?.kind === 'run');
const watched = new WeakSet<Scope>();

// A step, block or flow that sets publish publishes when it ends.
onSettingsSet((scope, patch) => {
  if (!('publish' in patch) || watched.has(scope)) return;
  if (scope.kind === 'test' || scope.kind === 'worker' || scope.kind === 'run' || isMaster(scope)) return;
  watched.add(scope);
  onScopeEnd(scope, async () => {
    const t = publishTarget(ownSettings(scope)?.publish);
    if (t) note(t, 'step', currentSettings(scope), scope.name);
  });
});

/** At a test's end: its own publish, the run's (from the master or launch block), the local dashboard. */
export function notePublishAtTestEnd(testScope: Scope): void {
  const own = ownSettings(testScope);
  const mine = own && 'publish' in own ? publishTarget(own.publish) : undefined;
  if (mine) note(mine, 'test', currentSettings(testScope));
  const above = currentSettings(testScope.parent ?? testScope);
  const run = publishTarget(above.publish);
  if (run) note(run, 'run', above);
  if (above.localDashboard) recordEvent({ type: 'publish', local: true, level: 'run' });
}

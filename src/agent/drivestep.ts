// Reusable step sentences run on any driver (browser or desktop) through the snapshot
// engine: each phrase finds its element in a fresh snapshot and acts by ref. This is how
// pb() sentences run on desktop targets, where there are no Playwright locators.
import { defineOp } from '../registry/index.ts';
import { type DriverHost, runOnDriver as runOnHost } from '../steps/index.ts';
import { sessionsOf } from './ops.ts';
import type { Session, SessionManager } from './sessions.ts';

/** A Workbench session as a driver host: its snapshots are saved, its input goes through the gate. */
export function sessionHost(m: SessionManager, s: Session): DriverHost {
  return {
    driver: s.driver,
    kind: s.kind,
    cwd: m.cwd,
    page: s.page,
    get last() {
      return s.last;
    },
    snap: () => m.snap(s),
    input: (fn) => m.input(s, fn),
  };
}

/** Run one sentence on a session through its driver (the Library's runner). Returns saved values. */
export function runOnDriver(
  m: SessionManager,
  s: Session,
  sentence: string,
  opts: { mode?: 'human' | 'full'; timeout?: number } = {},
): Promise<{ done: string[]; saved: Record<string, string> }> {
  return runOnHost(sessionHost(m, s), sentence, opts);
}

export const stepOp = defineOp({
  name: 'step',
  summary:
    'Run a reusable step sentence on the session (browser or desktop) through its driver, e.g. click the "Save" Button, then ensure the "Saved" Text is visible',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  host: 'session',
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    timeout: { type: 'number', default: 5000, desc: 'ms for waits and checks' },
    session: { type: 'string', desc: 'session id (default: current)' },
  },
  async run(i: { sentence: string; timeout: number; session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    m.gate?.(s, 'agent');
    return runOnDriver(m, s, i.sentence, { mode: ctx.mode ?? 'human', timeout: i.timeout });
  },
});

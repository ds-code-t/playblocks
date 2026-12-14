// Per-step counters on a live session. The reads and the change are the watch module's core
// (src/watch/counters.ts); this file keeps the session's one DevTools connection.
import { readSample, counterDelta, type StepCounters, watchTimeline } from '../watch/index.ts';
import { sessionCdp } from './cdpsession.ts';
import type { Session } from './sessions.ts';

export { counterDelta, readSample, type StepCounters, watchTimeline };

/** Start before a step and finish after it. The session stays the owner of the DevTools session. */
export async function captureStepCounters(s: Session): Promise<{ finish: () => Promise<StepCounters> }> {
  const client = await sessionCdp(s);
  const ready = { on: s.countersReady === true };
  const t0 = Date.now();
  const before = await readSample(client, ready);
  s.countersReady = ready.on;
  const timeline = await watchTimeline(client);
  const setupMs = Date.now() - t0;
  return {
    async finish() {
      const t1 = Date.now();
      const during = timeline.stop();
      const after = await readSample(client, { on: true });
      const out = counterDelta(before, after, during);
      out.ms = setupMs + (Date.now() - t1);
      return out;
    },
  };
}

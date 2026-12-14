// Per-step counters from Chrome, read outside the page. The step record keeps the change, not the
// raw samples. PerformanceTimeline is experimental: when this Chrome lacks it, the note says so.
import type { CDPSession } from '@playwright/test';
import { sessionCdp } from './cdpsession.ts';
import type { Session } from './sessions.ts';

export interface StepCounters {
  nodes?: number;
  listeners?: number;
  documents?: number;
  heapBytes?: number;
  scriptMs?: number;
  taskMs?: number;
  layouts?: number;
  styleRecalcs?: number;
  layoutShift?: number;
  lcpMs?: number;
  /** Set when the page grew. */
  flag?: string;
  /** Set when a source this Chrome does not have was skipped. */
  note?: string;
  /** Milliseconds the reads took, not the step. */
  ms?: number;
}

interface Sample {
  nodes?: number;
  listeners?: number;
  documents?: number;
  heapBytes?: number;
  scriptMs?: number;
  taskMs?: number;
  layouts?: number;
  styleRecalcs?: number;
}

const METRIC: Record<string, keyof Sample> = {
  Nodes: 'nodes',
  JSEventListeners: 'listeners',
  JSHeapUsedSize: 'heapBytes',
  ScriptDuration: 'scriptMs',
  TaskDuration: 'taskMs',
  LayoutCount: 'layouts',
  RecalcStyleCount: 'styleRecalcs',
};

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** One sample. Enables the domains once per session. */
export async function readSample(client: CDPSession, ready: { on: boolean }): Promise<Sample> {
  if (!ready.on) {
    await Promise.all([
      client.send('Performance.enable').catch(() => {}),
      client.send('Runtime.enable').catch(() => {}),
    ]);
    ready.on = true;
  }
  const [metrics, dom, heap] = await Promise.all([
    client.send('Performance.getMetrics').catch(() => undefined),
    client.send('Memory.getDOMCounters').catch(() => undefined),
    client.send('Runtime.getHeapUsage').catch(() => undefined),
  ]);
  const sample: Sample = {};
  for (const m of metrics?.metrics ?? []) {
    const key = METRIC[m.name];
    if (!key) continue;
    const v = m.value;
    sample[key] = key === 'scriptMs' || key === 'taskMs' ? Math.round(v * 1000) : Math.round(v);
  }
  if (dom) {
    sample.documents = dom.documents;
    sample.nodes = dom.nodes;
    sample.listeners = dom.jsEventListeners;
  }
  const used = num(heap?.usedSize);
  if (used !== undefined) sample.heapBytes = Math.round(used);
  return sample;
}

/** The change from one sample to the next, plus what the timeline saw in between. */
export function counterDelta(before: Sample, after: Sample, during: StepCounters = {}): StepCounters {
  const out: StepCounters = {};
  const keys = [
    'nodes',
    'listeners',
    'documents',
    'heapBytes',
    'scriptMs',
    'taskMs',
    'layouts',
    'styleRecalcs',
  ] as const;
  for (const k of keys) {
    const a = before[k];
    const b = after[k];
    if (a === undefined || b === undefined) continue;
    const d = Math.round(b - a);
    if (d !== 0) out[k] = d;
  }
  if (during.layoutShift) out.layoutShift = during.layoutShift;
  if (during.lcpMs) out.lcpMs = during.lcpMs;
  if (during.note) out.note = during.note;
  const grew: string[] = [];
  if ((out.nodes ?? 0) > 0) grew.push('nodes');
  if ((out.listeners ?? 0) > 0) grew.push('listeners');
  if (grew.length) out.flag = grew.join('+');
  return out;
}

interface TimelineEvent {
  name?: string;
  type?: string;
  entryType?: string;
  value?: number;
  startTime?: number;
  duration?: number;
  hadRecentInput?: boolean;
}

/** Layout shift and LCP from outside the page. A missing domain leaves a note and an empty stop. */
export async function watchTimeline(client: CDPSession): Promise<{ stop: () => StepCounters }> {
  let layoutShift = 0;
  let lcp = 0;
  let note: string | undefined;
  const on = (payload: { event?: TimelineEvent } & TimelineEvent) => {
    const e = payload.event ?? payload;
    const type = e.entryType ?? e.type ?? e.name ?? '';
    if (type === 'layout-shift' && !e.hadRecentInput && typeof e.value === 'number') layoutShift += e.value;
    if (type === 'largest-contentful-paint' && typeof e.startTime === 'number')
      lcp = Math.max(lcp, e.startTime);
  };
  try {
    await client.send('PerformanceTimeline.enable', {
      eventTypes: ['layout-shift', 'largest-contentful-paint'],
    });
    client.on('PerformanceTimeline.timelineEventAdded', on as never);
  } catch {
    note = 'PerformanceTimeline is not in this Chrome';
  }
  return {
    stop() {
      client.off('PerformanceTimeline.timelineEventAdded', on as never);
      const out: StepCounters = {};
      if (layoutShift) out.layoutShift = Math.round(layoutShift * 1000) / 1000;
      if (lcp) out.lcpMs = Math.round(lcp);
      if (note) out.note = note;
      return out;
    },
  };
}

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

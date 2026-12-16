// OTLP-JSON, HAR and a Perfetto trace, built from a run's own records. No library and no network call.
import { createHash } from 'node:crypto';

const SECRET = /^(authorization|cookie|set-cookie|x-api-key|x-auth-token|x-csrf-token)$/i;

export function redactHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers ?? {})) out[k] = SECRET.test(k) ? '[redacted]' : v;
  return out;
}

export interface HarRow {
  method?: string;
  url: string;
  status?: number;
  headers?: Record<string, string>;
  started?: string;
  ms?: number;
}

/** HAR 1.2. Secret headers are replaced. The body is not copied. */
export function harOf(rows: HarRow[], started = new Date(0).toISOString()): unknown {
  return {
    log: {
      version: '1.2',
      creator: { name: 'playblocks', version: '0.0.0' },
      entries: rows.map((r) => ({
        startedDateTime: r.started ?? started,
        time: r.ms ?? 0,
        request: {
          method: r.method ?? 'GET',
          url: r.url,
          headers: objectHeaders(redactHeaders(r.headers)),
          queryString: [],
          headersSize: -1,
          bodySize: -1,
        },
        response: {
          status: r.status ?? 0,
          statusText: '',
          headers: [],
          content: { size: 0, mimeType: '' },
          headersSize: -1,
          bodySize: -1,
        },
        cache: {},
        timings: { send: 0, wait: r.ms ?? 0, receive: 0 },
      })),
    },
  };
}

function objectHeaders(h: Record<string, string>): { name: string; value: string }[] {
  return Object.entries(h).map(([name, value]) => ({ name, value }));
}

export interface OtelStep {
  title: string;
  ms: number;
  ok: boolean;
  err?: string;
  file?: string;
  line?: number;
  /** Set when this step is an agent tool call. */
  tool?: string;
}

export interface OtelLog {
  ms: number;
  msg: string;
  /** 1-based step index, when the entry belongs to a step. */
  step?: number;
}

function hex(text: string, bytes: number): string {
  return createHash('sha256')
    .update(text)
    .digest('hex')
    .slice(0, bytes * 2);
}

function attr(key: string, value: string | number | boolean): unknown {
  const v =
    typeof value === 'number'
      ? { intValue: String(Math.round(value)) }
      : typeof value === 'boolean'
        ? { boolValue: value }
        : { stringValue: value };
  return { key, value: v };
}

/**
 * One trace (the run is the root span, each step a child) and one log list.
 * Times are nanoseconds as strings. A tool step carries the GenAI tool name.
 */
export function otelOf(
  run: { id: string; title: string; ms: number; startedAt: string },
  steps: OtelStep[],
  logs: OtelLog[],
): { traces: unknown; logs: unknown } {
  const traceId = hex(run.id, 16);
  const root = hex(`${run.id}:root`, 8);
  const start = Date.parse(run.startedAt);
  const t0 = Number.isNaN(start) ? 0 : start * 1_000_000;
  const spans = [
    {
      traceId,
      spanId: root,
      name: run.title,
      kind: 1,
      startTimeUnixNano: String(t0),
      endTimeUnixNano: String(t0 + run.ms * 1_000_000),
      attributes: [attr('gen_ai.operation.name', 'invoke_agent')],
      status: { code: 1 },
    },
    ...steps.map((s, i) => ({
      traceId,
      spanId: hex(`${run.id}:${i}`, 8),
      parentSpanId: root,
      name: s.title,
      kind: 1,
      startTimeUnixNano: String(t0),
      endTimeUnixNano: String(t0 + s.ms * 1_000_000),
      attributes: [
        ...(s.file ? [attr('code.filepath', s.file)] : []),
        ...(s.line ? [attr('code.lineno', s.line)] : []),
        ...(s.err ? [attr('error.message', s.err)] : []),
        ...(s.tool ? [attr('gen_ai.operation.name', 'execute_tool'), attr('gen_ai.tool.name', s.tool)] : []),
      ],
      status: { code: s.ok ? 1 : 2 },
    })),
  ];
  const records = logs.map((l) => ({
    timeUnixNano: String(t0 + l.ms * 1_000_000),
    traceId,
    spanId: l.step ? hex(`${run.id}:${l.step - 1}`, 8) : root,
    body: { stringValue: l.msg },
  }));
  return {
    traces: {
      resourceSpans: [
        {
          resource: { attributes: [attr('service.name', 'playblocks')] },
          scopeSpans: [{ scope: { name: 'playblocks' }, spans }],
        },
      ],
    },
    logs: {
      resourceLogs: [
        {
          resource: { attributes: [attr('service.name', 'playblocks')] },
          scopeLogs: [{ scope: { name: 'playblocks' }, logRecords: records }],
        },
      ],
    },
  };
}

/** One log entry as the Perfetto trace reads it: when (ms from the run's start), how long, what. */
export interface TraceEntry {
  id: number;
  t: number;
  ms?: number;
  k: string;
  msg: string;
  p?: number;
  lvl?: string;
  ok?: false;
}

/**
 * A trace for Perfetto (ui.perfetto.dev) and chrome://tracing, in the Trace Event JSON format: each
 * run is a thread of its own, an entry that lasts (a test, a step, a phrase, a call) is a slice
 * nested by time, and one that does not (a log line, a save, an error) is an instant on its run.
 * Times are microseconds from the earliest run's start.
 */
export function perfettoOf(runs: { id: string; title: string; startedAt: string; entries: TraceEntry[] }[]): {
  traceEvents: unknown[];
  displayTimeUnit: 'ms';
} {
  const starts = runs.map((r) => Date.parse(r.startedAt)).filter((x) => !Number.isNaN(x));
  const zero = starts.length ? Math.min(...starts) : 0;
  const events: unknown[] = [{ ph: 'M', pid: 1, name: 'process_name', args: { name: 'playblocks' } }];
  runs.forEach((r, i) => {
    const tid = i + 1;
    const base = Number.isNaN(Date.parse(r.startedAt)) ? 0 : Date.parse(r.startedAt) - zero;
    const us = (ms: number) => Math.round((base + ms) * 1000);
    events.push({ ph: 'M', pid: 1, tid, name: 'thread_name', args: { name: r.title || r.id } });
    for (const e of r.entries) {
      const args = {
        id: e.id,
        ...(e.p !== undefined ? { parent: e.p } : {}),
        ...(e.lvl ? { level: e.lvl } : {}),
        ...(e.ok === false ? { ok: false } : {}),
        run: r.id,
      };
      // A test and a step are written when they start; anything else that lasts, when it ends.
      const from =
        typeof e.ms === 'number' && e.k !== 'test' && e.k !== 'step' ? Math.max(0, e.t - e.ms) : e.t;
      if (typeof e.ms === 'number')
        events.push({
          ph: 'X',
          pid: 1,
          tid,
          ts: us(from),
          dur: Math.max(1, Math.round(e.ms * 1000)),
          name: e.msg,
          cat: e.k,
          args,
        });
      else events.push({ ph: 'i', s: 't', pid: 1, tid, ts: us(e.t), name: e.msg, cat: e.k, args });
    }
  });
  return { traceEvents: events, displayTimeUnit: 'ms' };
}

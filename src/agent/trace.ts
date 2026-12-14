// Performance insights from a Chrome trace. The heavy read stays here; the reply is a few lines.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

export interface TraceEvent {
  name?: string;
  dur?: number;
  args?: { url?: string; data?: { url?: string } };
}

/** Events from a trace file Chrome wrote (an array, or an object with traceEvents). */
export function traceEvents(json: unknown): TraceEvent[] {
  if (Array.isArray(json)) return json as TraceEvent[];
  const events = (json as { traceEvents?: TraceEvent[] } | null)?.traceEvents;
  return events ?? [];
}

/** The longest main-thread tasks, at most five, with the script url when the event has one. */
export function taskLines(events: TraceEvent[]): string[] {
  const rows = events
    .filter((e) => {
      const name = e.name ?? '';
      return (
        (name === 'RunTask' || name === 'FunctionCall' || name === 'EvaluateScript') && (e.dur ?? 0) >= 50_000
      );
    })
    .map((e) => ({
      ms: Math.round((e.dur ?? 0) / 1000),
      url: e.args?.data?.url || e.args?.url || '',
    }))
    .sort((a, b) => b.ms - a.ms);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const key = `${r.ms}:${r.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(`${r.ms} ms${r.url ? ` ${r.url}` : ''}`);
    if (out.length === 5) break;
  }
  return out;
}

/** At most five lines and under 2 KB: the trace engine's failures, then the longest tasks. */
export async function insightLines(file: string): Promise<string[]> {
  const json = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) as unknown;
  const events = traceEvents(json);
  const lines: string[] = [];
  try {
    const mod = '@paulirish/trace_engine/analyze-trace.mjs';
    const { analyzeEvents } = (await import(mod)) as {
      analyzeEvents: (e: unknown[]) => Promise<{
        parsedTrace: {
          insights?: Map<string, { model: Record<string, { state?: string; strings?: { title?: string } }> }>;
        };
      }>;
    };
    const { parsedTrace } = await analyzeEvents(events);
    for (const [, set] of parsedTrace.insights ?? []) {
      for (const [name, m] of Object.entries(set.model)) {
        if (m.state !== 'fail') continue;
        lines.push(m.strings?.title ?? name);
        if (lines.length === 5) break;
      }
      if (lines.length === 5) break;
    }
  } catch (e) {
    lines.push(`trace engine: ${(e as Error).message.split('\n')[0]}`);
  }
  for (const task of taskLines(events)) {
    if (lines.length === 5) break;
    lines.push(task);
  }
  let text = lines.join('\n');
  if (text.length > 2000) text = `${text.slice(0, 1990)}…`;
  return text ? text.split('\n') : ['no insights'];
}

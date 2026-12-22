// The envelope as key=value lines. One implementation for the CLI (--lines) and MCP
// (encoding: "lines"). JSON stays the default on both.
import type { Envelope } from './registry.ts';

/** A value as a bare token when that is unambiguous, else as JSON. */
function token(v: unknown): string {
  if (typeof v === 'string' && /^[\w./:@+-]+$/.test(v) && !/^(true|false|null|-?\d[\d.e+-]*)$/.test(v))
    return v;
  return JSON.stringify(v);
}

/** One item as key=value pairs (nested values as JSON); a plain value as itself. */
function itemLine(it: unknown): string {
  // A one-line text item (an outline line, a glance's) is printed as itself: no quotes, no escapes.
  if (typeof it === 'string' && !it.includes('\n') && it.trim() === it && it !== '') return it;
  if (it === null || typeof it !== 'object' || Array.isArray(it)) return token(it);
  return Object.entries(it as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${token(v)}`)
    .join(' ');
}

/** The envelope as lines: a head line, then one line per item, then next and truncation. */
export function asLines(env: Envelope): string {
  const out = [`ok=${env.ok} op=${env.op} ms=${env.ms}`];
  if (env.err) {
    const { glance, ...err } = env.err;
    out.push(`err ${itemLine(err)}`, ...(glance ?? []));
  }
  // A single result with rows (watch) or text (diagnose) prints those directly.
  const only = env.items?.length === 1 ? (env.items[0] as Record<string, unknown> | null) : undefined;
  const rows =
    only && typeof only === 'object' && Array.isArray(only.rows) ? (only.rows as unknown[]) : undefined;
  if (rows) for (const it of rows) out.push(itemLine(it));
  else if (only && typeof only === 'object' && typeof only.text === 'string')
    out.push(String(only.text).trimEnd());
  else for (const it of env.items ?? []) out.push(itemLine(it));
  const next = env.next ?? (only && typeof only === 'object' ? only.next : undefined);
  if (next !== undefined) out.push(`next=${token(next)}`);
  if (env.trunc) out.push(`trunc ${itemLine(env.trunc)}`);
  for (const flag of env.attention ?? []) out.push(`attention ${itemLine(flag)}`);
  return out.join('\n');
}

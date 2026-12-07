// The optional trace reader (Dan, 2026-12-06 20:45, batch 4, G98): when a project keeps Playwright's
// trace, PlayBlocks takes from it the one thing no public API gives, the waiting log of every call
// (passing calls too: "waiting for element to be visible ... element is not visible ... retrying").
// It reads only trace.trace from the zip, checks the trace's format version, and matches each log to
// a call by its start time. An unknown version is skipped with a note; PlayBlocks never needs a trace.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** Trace format versions this reader knows (Playwright 1.50 to 1.65 write 7 to 10). */
const KNOWN = new Set([7, 8, 9, 10]);

/** The files in a zip, by name (stored or deflated entries; enough for Playwright's traces). */
export function unzipEntries(buf: Buffer, want: (name: string) => boolean): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  // The end of central directory record.
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return out;
  const count = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < count && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const lh = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(lh, lh + size);
    out.set(name, method === 0 ? Buffer.from(data) : method === 8 ? inflateRawSync(data) : Buffer.alloc(0));
  }
  return out;
}

/**
 * Each call's waiting log, by the order of the calls given (their start times, epoch ms). Calls
 * with no log in the trace get none.
 */
export function traceWaitLogs(
  file: string,
  calls?: { at: number; title?: string }[],
): { calls: string[][]; note?: string } | undefined {
  let zip: Buffer;
  try {
    zip = readFileSync(file);
  } catch {
    return undefined;
  }
  const files = unzipEntries(zip, (n) => /(^|\/)(\d+-)?trace\.trace$/.test(n));
  const starts: { wall: number; logs: string[]; method: string }[] = [];
  for (const [, data] of files) {
    let wall0 = 0;
    let mono0 = 0;
    const byCall = new Map<string, { wall: number; logs: string[]; method: string }>();
    for (const line of data.toString('utf8').split('\n')) {
      if (!line) continue;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.type === 'context-options') {
        if (!KNOWN.has(Number(ev.version)))
          return {
            calls: [],
            note: `the trace's format version ${ev.version} is not known to this PlayBlocks: its waiting logs were skipped`,
          };
        wall0 = Number(ev.wallTime ?? 0);
        mono0 = Number(ev.monotonicTime ?? 0);
      } else if (ev.type === 'before') {
        const c = {
          wall: wall0 + Number(ev.startTime ?? 0) - mono0,
          logs: [] as string[],
          method: String(ev.method ?? ''),
        };
        byCall.set(String(ev.callId), c);
        starts.push(c);
      } else if (ev.type === 'log') {
        const c = byCall.get(String(ev.callId));
        if (c && c.logs.length < 40) c.logs.push(String(ev.message ?? '').slice(0, 200));
      }
    }
  }
  if (!calls) return { calls: starts.map((s) => s.logs) };
  // Each call takes the trace call of the same kind in the same order ("Click" is the nth click);
  // a call whose kind can't be told takes the one that started nearest to it (within 250 ms).
  const methodOf = (title?: string) => {
    const words = (title ?? '').split(/["'(]/)[0]!.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '';
    if (/^navigate$/i.test(words[0]!)) return 'goto';
    return words
      .map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
      .join('');
  };
  starts.sort((a, b) => a.wall - b.wall);
  const used = new Set<(typeof starts)[number]>();
  return {
    calls: calls.map((c) => {
      const m = methodOf(c.title);
      let best = m ? starts.find((s) => !used.has(s) && s.method === m && s.wall >= c.at - 1000) : undefined;
      if (!best)
        for (const s of starts)
          if (
            !used.has(s) &&
            Math.abs(s.wall - c.at) <= 250 &&
            (!best || Math.abs(s.wall - c.at) < Math.abs(best.wall - c.at))
          )
            best = s;
      if (best) used.add(best);
      return best?.logs ?? [];
    }),
  };
}

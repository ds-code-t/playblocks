// Chrome's performance trace of a failure (packed, megabytes long) without the secrets told since it was
// written: every address a page asked stands in it. It has an event to a line, and nearly none of them holds a
// secret. So it is looked through once as a whole, which takes a tenth of a second, and only the lines that hold
// one are masked, text by text.
import { gunzipSync, gzipSync } from 'node:zlib';

/** How every one of them begins. */
const BEGINS = '{"traceEvents"';

/** The text of a packed file; undefined for one that is none, or is cut off. */
function unpacked(bytes: Buffer): string | undefined {
  try {
    return gunzipSync(bytes).toString('utf8');
  } catch {
    return undefined;
  }
}

/** Whether a packed file is such a trace, and a text in it is one of these. */
export function perfTraceHolds(packed: Buffer, holds: (text: string) => boolean): boolean {
  const text = unpacked(packed);
  return !!text?.startsWith(BEGINS) && holds(text);
}

/**
 * The bytes of such a trace, each line in which a secret stands (`places`) as `mask` gives it; undefined for
 * one that holds none, and for any other file.
 */
export function maskedPerfTrace(
  packed: Buffer,
  places: (text: string) => [from: number, to: number][],
  mask: (json: string) => string,
): Buffer | undefined {
  const text = unpacked(packed);
  if (!text?.startsWith(BEGINS)) return undefined;
  const lines = new Map<number, number>();
  for (const [from, to] of places(text)) {
    const end = text.indexOf('\n', to);
    lines.set(text.lastIndexOf('\n', from) + 1, end < 0 ? text.length : end);
  }
  if (!lines.size) return undefined;
  let out = '';
  let done = 0;
  for (const [from, end] of [...lines].sort((a, b) => a[0] - b[0])) {
    const line = text.slice(from, end);
    // What follows an event in the list is no part of it.
    const [event, after] = line.endsWith(',') ? [line.slice(0, -1), ','] : [line, ''];
    out += text.slice(done, from) + mask(event) + after;
    done = end;
  }
  return gzipSync(out + text.slice(done));
}

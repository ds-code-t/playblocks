// Links between a run record's streams, written as fields on the entries they belong to: a request
// and the element that asked for it by its address. A request started by the page's markup (a
// picture, a style sheet, a form) matches the `src`, `href` or `action` of an element in the frame
// of that moment, at every density. Who started a request a script sent (its async stack) is the
// watch's, at the density dense; it rides on the request's own rows.
import { existsSync } from 'node:fs';
import { frameFile, readFrame } from '../snapshot/index.ts';

/** A request's element: its ref in a frame, the attribute that named the address, and the frame. */
export interface RequestLink {
  el: string;
  attr: 'src' | 'href' | 'action';
  frame: string;
}

const ADDRESS = /<[a-z][\w-]*\s+data-pb-id="([^"]+)"([^>]*)>/g;
const ATTR = /\s(src|href|action)="([^"]*)"/g;

const fromAttr = (v: string): string =>
  v
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** An address as it is compared: resolved against the page's, without its fragment. */
function addressOf(v: string, base: string | undefined): string | undefined {
  try {
    const u = new URL(v, base);
    if (!/^https?:$/.test(u.protocol)) return undefined;
    u.hash = '';
    return u.href;
  } catch {
    return undefined;
  }
}

/** The elements of a frame that name an address, in the frame's order. */
function addresses(
  html: string,
  base: string | undefined,
): { el: string; attr: RequestLink['attr']; url: string }[] {
  const out: { el: string; attr: RequestLink['attr']; url: string }[] = [];
  for (const m of html.matchAll(ADDRESS))
    for (const a of m[2]!.matchAll(ATTR)) {
      const url = addressOf(fromAttr(a[2]!), base);
      if (url) out.push({ el: m[1]!, attr: a[1] as RequestLink['attr'], url });
    }
  return out;
}

/**
 * Links requests to elements by address, against the frames a test kept (its `frame` events, by
 * time): the first frame kept at or after the request, else the last before it (an element added
 * by the step that sent the request is in the frame after it). A form's `action` matches a request
 * to the same address with any query.
 */
export function requestLinker(
  launchDir: string,
  events: Record<string, unknown>[],
): (url: string, at: number) => RequestLink | undefined {
  const frames = events
    .filter((e) => e.type === 'frame' && typeof e.frame === 'string')
    .map((e) => ({ at: Number(e.at), id: String(e.frame) }))
    .sort((a, b) => a.at - b.at);
  const read = new Map<string, ReturnType<typeof addresses>>();
  const of = (id: string) => {
    let list = read.get(id);
    if (!list) {
      list = [];
      try {
        const file = frameFile(launchDir, id);
        if (existsSync(file)) {
          const f = readFrame(file);
          list = addresses(f.html, f.meta?.url);
        }
      } catch {}
      read.set(id, list);
    }
    return list;
  };
  return (url, at) => {
    if (!frames.length) return undefined;
    const want = addressOf(url, undefined);
    if (!want) return undefined;
    const bare = want.split('?')[0];
    const after = frames.find((f) => f.at >= at);
    const before = [...frames].reverse().find((f) => f.at < at);
    for (const f of [after, before]) {
      if (!f) continue;
      const hit = of(f.id).find(
        (a) => a.url === want || (a.attr === 'action' && a.url.split('?')[0] === bare),
      );
      if (hit) return { el: hit.el, attr: hit.attr, frame: f.id };
    }
    return undefined;
  };
}

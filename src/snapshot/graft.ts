// The embedded web graft: an Electron or WebView2 app
// PlayBlocks launched opens a DevTools port on 127.0.0.1; the page's own capture (the browser
// driver's, with roles, names, hit tests and boxes) replaces the accessibility tree's copy of the
// web content inside the desktop snapshot, at the host element, scaled and moved into the window.
// Pure: no driver, no Playwright.
import { apartMark, type HeldRead, heldRead, holdRead, withApart } from './held.ts';
import { ATTR, type SnapshotFile } from './model.ts';
import { parseMarkup } from './snapshot.ts';
import { bodyOf, wroteAs } from './written.ts';

interface GraftPlace {
  /** The desktop node that shows the web content (a Document or a pane); none: the window itself. */
  host?: string;
  /** Where the page's (0, 0) is in the window, and the window pixels per page pixel. */
  x: number;
  y: number;
  scale: number;
}

const ID_ATTRS = [ATTR.id, ATTR.cover, ATTR.taker, ATTR.against, ATTR.flat] as const;

/**
 * Put a page's capture into a desktop snapshot. Its refs get the prefix (`w0` + `n12` = `w0n12`),
 * its boxes are moved into the window's coordinates, and the host's own children (the same content
 * as the accessibility tree saw it) give way to it. The grafted root says where it came from. What
 * the reads of both hold in memory goes with it.
 */
export function graftPage(
  desktop: SnapshotFile,
  page: SnapshotFile,
  prefix: string,
  at: GraftPlace,
): SnapshotFile {
  const d = parseMarkup(
    /<html[\s>]/i.test(desktop.html) ? desktop.html : `<html><body>${desktop.html}</body></html>`,
  );
  const p = parseMarkup(page.html);
  const host = at.host ? d.querySelector(`[${ATTR.id}="${at.host}"]`) : d.body.firstElementChild;
  if (!host) return desktop;
  const box = (v: string) =>
    v
      .split(',')
      .map(Number)
      .map((n, i) => Math.round((i < 2 ? (i ? at.y : at.x) + n * at.scale : n * at.scale) * 10) / 10)
      .join(',');
  for (const el of [...p.querySelectorAll('*')]) {
    for (const a of ID_ATTRS) {
      const v = el.getAttribute(a);
      if (v) el.setAttribute(a, `${prefix}${v}`);
    }
    const b = el.getAttribute(ATTR.box);
    if (b) el.setAttribute(ATTR.box, box(b));
    const wrote = el.getAttribute(ATTR.wrote);
    if (wrote)
      el.setAttribute(
        ATTR.wrote,
        wroteAs(wrote, (ref) => prefix + ref),
      );
  }
  const root = d.createElement('pb-web');
  root.setAttribute(ATTR.src, 'cdp');
  root.setAttribute('aria-label', page.meta?.title ?? 'web content');
  root.setAttribute('role', 'document');
  if (page.meta?.url) root.setAttribute('data-pb-url', page.meta.url);
  const shown = bodyOf(p);
  root.append(...(shown?.childNodes ?? []));
  for (const a of [ATTR.id, ATTR.wrote, ATTR.root, ATTR.left]) {
    const v = shown?.getAttribute(a);
    if (v) root.setAttribute(a, v);
  }
  if (at.host) {
    // The host itself gives way (a Document reads as a text area, which holds no elements): the
    // graft takes its place, its ref, box and native path.
    for (const a of [ATTR.id, ATTR.box, 'data-pb-path']) {
      const v = host.getAttribute(a);
      if (v) root.setAttribute(a, v);
    }
    host.replaceWith(root);
  } else host.appendChild(root);
  const [ours, its] = [heldRead(desktop), heldRead(page)];
  /** A text with the places it keeps for what stands apart under the refs they have here. */
  const placed = (text: string): string => withApart(text, (ref) => apartMark(`${prefix}${ref}`));
  const both = <T>(part: (read: HeldRead) => Map<string, T> | undefined, as = (x: T): T => x) =>
    new Map([
      // The host's own value was the tree's word for the page.
      ...[...((ours && part(ours)) ?? [])].filter(([ref]) => ref !== at.host),
      ...[...((its && part(its)) ?? [])].map(([ref, x]): [string, T] => [`${prefix}${ref}`, as(x)]),
    ]);
  const own = (refs: ReadonlySet<string>) =>
    new Set([...refs].filter((ref) => ref.startsWith(prefix)).map((ref) => ref.slice(prefix.length)));
  const less: HeldRead['less'] = (away, shown) => [
    ...(ours?.less?.(away, shown) ?? []),
    ...[...(its?.less?.(own(away), own(shown)) ?? [])].map(([ref, text]): [string, string] => [
      `${prefix}${ref}`,
      placed(text),
    ]),
  ];
  const html = d.body.innerHTML;
  const grafted: SnapshotFile = {
    ...desktop,
    html,
    // The page is a space of its own inside the window: its own units to the window's.
    frames: [
      ...(desktop.frames ?? []),
      { prefix, ref: root.getAttribute(ATTR.id) ?? '', offset: { x: at.x, y: at.y }, scale: at.scale },
    ],
    sources: [
      ...(desktop.sources ?? []),
      {
        name: 'cdp',
        ms: page.sources?.reduce((n, s) => n + (s.ms ?? 0), 0) ?? 0,
        nodes: p.querySelectorAll(`[${ATTR.id}]`).length,
        note: `graft ${prefix} ${page.meta?.url ?? ''}`.trim(),
      },
    ],
  };
  const attributes = both((read) => read.attributes);
  // What the page's body has marks of stands under the ref of the element that took its place.
  const left = attributes.get(shown?.getAttribute(ATTR.id) ?? '');
  if (left) attributes.set(root.getAttribute(ATTR.id) ?? '', left);
  return holdRead(
    grafted,
    (ours || its) && {
      values: both((read) => read.values),
      drawn: both((read) => read.drawn, placed),
      attributes,
      ...(ours?.less || its?.less ? { less } : {}),
    },
  );
}

/** Which desktop node shows a page of this size: a document (or pane) as big as its viewport. */
export function graftHost(
  nodes: { ref: string; type: string; rect?: [number, number, number, number] }[],
  viewport: { width: number; height: number },
  dpr: number,
): { ref: string; rect: [number, number, number, number] } | undefined {
  const w = viewport.width * dpr;
  const h = viewport.height * dpr;
  let best: { ref: string; rect: [number, number, number, number]; d: number } | undefined;
  for (const n of nodes) {
    if (!n.rect || !/^(Document|Pane|Group|Custom)$/.test(n.type)) continue;
    const d = Math.abs(n.rect[2] - w) + Math.abs(n.rect[3] - h) + (n.type === 'Document' ? 0 : 4);
    if (d <= 16 && (!best || d < best.d)) best = { ref: n.ref, rect: n.rect, d };
  }
  return best && { ref: best.ref, rect: best.rect };
}

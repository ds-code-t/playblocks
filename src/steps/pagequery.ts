import { type WorldEngine, worldEngine } from '../driver-browser/index.ts';
import {
  badgeCss,
  CONTAINER_SEL,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  keyBook,
  keyEntry,
  MEMBER_SEL,
  sameOf,
  xpathEngine,
} from '../snapshot/index.ts';
import { type Node, namedSelectors, operandKind, parseQuery } from '../select/index.ts';
import { feedMarksSource } from '../watch/index.ts';

/** Source of the pb= engine: the pins and the one identity check. */
function engineSource(): string {
  const fn = (f: (...a: never[]) => unknown) => f.toString();
  return `(() => {
  // Whether a document is as it was: asked of the page's change feed, whose observer is the only
  // one a page carries (this engine watches nothing itself).
  const marksOf = ${feedMarksSource()};
  const PINS = new Map();
  const KEY_ATTRS = ${JSON.stringify(KEY_ATTRS)};
  const MEMBER_SEL = ${JSON.stringify(MEMBER_SEL)};
  const sameOf = ${fn(sameOf)};
  const keyEntry = ${fn(keyEntry)};
  const BOOK = ${JSON.stringify({
    member: MEMBER_SEL,
    container: CONTAINER_SEL,
    order: IDENTITY_KEYS,
    groupMax: KEY_GROUP_MAX,
    spotMax: KEY_SPOTS_MAX,
    badge: badgeCss(),
  })};
  // A document's own tree is as it was while the feed's count stands; a shadow root's insides are read
  // again in each task (the count holds no change in a closed root, nor in one made late and not looked for).
  const book = (${fn(keyBook)})(BOOK, (root) => {
    const m = marksOf(root.nodeType === 9 ? root : root.ownerDocument || document);
    return root.nodeType === 9 ? m.any : 't' + m.turn;
  });
  let bookNow = JSON.stringify(BOOK);
  // The trusted list and limits a pin was taken under (the profile's, the settings').
  function useCfg(c) {
    const next = { ...BOOK, ...(c || {}) };
    const k = JSON.stringify(next);
    if (k !== bookNow) {
      bookNow = k;
      book.use(next);
    }
    return next;
  }
  function factsOf(el, order) {
    const item = el.closest(MEMBER_SEL);
    let key;
    for (const a of item ? KEY_ATTRS : []) { const v = order.includes(a) && item.getAttribute(a); if (v) { key = a + '=' + v; break; } }
    const f = { tag: el.tagName };
    if (key) f.key = key;
    return f;
  }
  function take(p, el, led) {
    useCfg(p.cfg);
    let e = el;
    for (; e.parentNode && e.parentNode.nodeType === 1; e = e.parentNode);
    const t = book.take(el, led);
    Object.assign(p, { el, tag: el.tagName, top: e, home: el.getRootNode(), was: t, want: { ...factsOf(el, p.order), at: t.at, keys: t.keys, own: t.own } });
  }
  function pinSet(el, id, cfg, led, anew = 0) {
    // Chained on every match, the first in reading order is held.
    if ((PINS.get(id)?.anew ?? -1) >= anew) return;
    const p = { cfg, anew, order: useCfg(cfg).order };
    take(p, el, led);
    PINS.set(id, p);
    if (PINS.size > 5000) PINS.delete(PINS.keys().next().value);
  }
  function within(root, el) {
    for (let e = el; e; e = e.parentNode || e.host) if (e === root) return true;
    return false;
  }
  /** The held element now, by the one check (only the members inside \`inside\`, where it was dropped). */
  function resolvePin(p, inside) {
    const el = p.el;
    // Still in the page, its row's key agreeing: the same element.
    if (!inside && el.isConnected && 'at' in sameOf({ ...p.want, live: '0' }, [{ ...factsOf(el, p.order), live: '0' }], p.order))
      return el;
    useCfg(p.cfg);
    const top = inside || (p.top && p.top.isConnected ? p.top : document.documentElement);
    const cands = [...top.getElementsByTagName(p.tag)].slice(0, 20000);
    const facts = cands.map((c) => factsOf(c, p.order));
    if (p.want.keys.length) {
      // Which member holds each key now; each candidate says its member and its place in it.
      const home = p.home && (p.home === document || p.home.isConnected !== false) ? p.home : document;
      const { kind, called, stands, standEls, groupEl } = p.was;
      const still = (e, s) => e === standEls[stands.indexOf(s)];
      const groups = groupEl && groupEl.isConnected ? [groupEl] : book.groupsBy(home, p.was, still);
      const held = book.holders(home, p.want.keys, kind, groups, inside);
      // Where it was dropped, it stands in another box than it did.
      const others = new Set([...held.values()].filter((m) => book.isOther(m, { called, stands: inside ? [] : stands }, still)));
      const members = new Map();
      cands.forEach((c, i) => {
        const pl = book.placeOf(c);
        if (!members.has(pl.member)) members.set(pl.member, members.size);
        facts[i].member = members.get(pl.member);
        facts[i].at = pl.at;
        facts[i].holds = p.want.keys.filter((k) => held.get(k) === pl.member);
        facts[i].other = others.has(pl.member);
      });
    }
    const r = sameOf(p.want, facts, p.order);
    return 'at' in r ? cands[r.at] : null;
  }
  function pinGet(root, id) {
    const p = PINS.get(id);
    if (!p) return [];
    const el = resolvePin(p);
    if (!el) return [];
    p.el = el;
    return within(root, el) ? [el] : [];
  }
  function pinRetake(root, id) {
    const p = PINS.get(id);
    if (!p) return [];
    // Where it is now: by its identity anywhere, else, chained on where it was dropped, there.
    const el = resolvePin(p) || (root.nodeType === 1 && root !== document.documentElement ? resolvePin(p, root) : null);
    if (!el) return [];
    const { stands, standEls } = p.was;
    take(p, el, book.ledNow(el, p.was, (e, s) => e === standEls[stands.indexOf(s)]));
    return [el];
  }
  function queryAll(root, body) {
    const t = JSON.parse(body);
    if (t.pin) return pinGet(root, t.pin);
    if (t.pinRetake) return pinRetake(root, t.pinRetake);
    if (t.pinSet) { if (root.nodeType === 1) pinSet(root, t.pinSet, t.cfg, t.led, t.anew); return root.nodeType === 1 ? [root] : []; }
    return [];
  }
  return {
    queryAll,
    query(root, body) { return queryAll(root, body)[0] || null; },
  };
})()`;
}

/** The pb= engine, made the first time it is asked for: once per process, before a browser context is. */
export const pinEngine = (): WorldEngine => {
  pins ??= worldEngine('pb', engineSource());
  return pins;
};
let pins: WorldEngine | undefined;

/** Make the pb= engine now, for the browser contexts made after it. */
export const registerEngine = (): Promise<void> => pinEngine().made;

// ---------- picture operands on a live page ----------

/** True when a query (or a named selector it uses) has a picture operand. */
export function hasPicture(q: string): boolean {
  const walk = (n: Node, seen: string[] = []): boolean => {
    if (n.op === 'operand') {
      const m = /^@([\w.-]+)$/.exec(n.src);
      if (m && !seen.includes(m[1])) {
        const body = namedSelectors()[m[1]];
        return !!body && walk(parseQuery(body), [...seen, m[1]]);
      }
      // Picture operands and XPath 3 run on a snapshot taken of the page, not in the page.
      return operandKind(n.src).cost === 'pixels' || xpathEngine(n.src.trim())?.engine === 'xpath3';
    }
    if (n.op === 'not') return walk(n.arg, seen);
    if (n.op === 'within') return walk(n.scope, seen) || walk(n.inner, seen);
    return n.args.some((a) => walk(a, seen));
  };
  try {
    return walk(parseQuery(q));
  } catch {
    return false;
  }
}

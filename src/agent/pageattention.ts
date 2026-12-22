// What shouts on a page: the attention rules that read the page (`page` in src/agent/attention.ts),
// asked of two snapshots of it, the one seen before and the one now. A rule tells a thing only where
// it came, went or changed; one thing that meets several rules is told once, at its loudest.
import {
  type Change,
  changesBetween,
  isControl,
  lineOf,
  NAME_LENGTH,
  query,
  sameDocument,
  severityOf,
  type SNode,
  type Snapshot,
} from '../snapshot/index.ts';
import type { FlagRule, Rank } from './attention.ts';
import { RANKS } from './attention.ts';

/** One thing on the page that shouts. */
export interface Shout {
  /** It came, it went, it says something else now, or it stands on a page nothing was told of yet. */
  how: 'new' | 'gone' | 'changed' | 'there';
  rank: Rank;
  /** The rule that names it. */
  rule: string;
  /** What it is, as an outline line says it: `n26 text "Card declined"`. */
  said: string;
  /** The element: on the page now, or as it was when it is gone. */
  n?: SNode;
  /** What its going means (`page ready`). */
  means?: string;
  /** It came and went between two looks at the page. */
  passed?: true;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A text longer than this is something to read, not a message. */
const MESSAGE_LENGTH = 200;

const patterns = new Map<string, RegExp>();
/** In front of a word, or after it, what says that there is none of it: `no errors`, `without any errors`, `nothing failed`, `Errors: 0`. */
const NONE_BEFORE = '(?<!\\b(?:no|0|zero|without|not|nothing|none|never)\\s(?:any\\s|more\\s)?)';
const NONE_AFTER = '(?!\\s*[:=(-]?\\s*(?:0(?![\\w]|[.,]\\d)|zero\\b|none\\b))';
/** Whether a text says one of a rule's words, whole, and not that there is none of it. */
function says(text: string, words: string[]): boolean {
  const key = words.join('|');
  let re = patterns.get(key);
  if (!re) {
    const any = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|');
    patterns.set(key, (re = new RegExp(`${NONE_BEFORE}(?<![\\w-])(?:${any})(?![\\w-])${NONE_AFTER}`, 'i')));
  }
  return re.test(text.replace(/[‘’]/g, "'"));
}

/** Whether a text's colour is red or green, as a person would call it; undefined for any other. */
function tint(c: [number, number, number] | undefined): 'red' | 'green' | undefined {
  if (!c) return undefined;
  const [r, g, b] = c.map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const spread = max - min;
  if (spread < 0.2 || light < 0.15 || light > 0.8) return undefined;
  if (max === r && Math.abs(g - b) < spread * 0.35) return 'red';
  if (max === g && b < r + spread * 0.6 && r < b + spread * 0.6) return 'green';
  return undefined;
}

/** Whether a text on show is drawn in another red or green than before. */
const recoloured = (was: SNode | undefined, n: SNode): boolean =>
  !!was?.fg && !!n.fg && was.fg.some((x, i) => x !== n.fg![i]) && !!tint(n.fg) && tint(was.fg) !== tint(n.fg);

/** The texts that say the same and took on a colour that shouts: no change of what an element says. */
function turnedBetween(before: Snapshot, now: Snapshot, known: Change[]): Change[] {
  const told = new Set(known.flatMap((c) => (c.kind === 'gone' ? [] : [c.n])));
  return now.nodes.flatMap((n) => {
    if (!n.fg || n.level === 'hidden' || told.has(n)) return [];
    const was = before.byRef.get(n.ref);
    return was && was.level !== 'hidden' && recoloured(was, n) ? [{ kind: 'changed' as const, n, was }] : [];
  });
}

const louder = (a: Rank, b: Rank): Rank => (RANKS.indexOf(a) <= RANKS.indexOf(b) ? a : b);

/** How a text ranks by the word rules: the loudest whose word it says. */
export function rankOfWords(rules: FlagRule[], text: string): { rank: Rank; rule: FlagRule } | undefined {
  if (!text || text.length > MESSAGE_LENGTH) return undefined;
  let best: { rank: Rank; rule: FlagRule } | undefined;
  for (const rule of rules) {
    if (!rule.on || !rule.page?.words || !says(text, rule.page.words)) continue;
    const rank = rule.rank ?? 'info';
    if (!best || louder(rank, best.rank) !== best.rank) best = { rank, rule };
  }
  return best;
}

/**
 * How a message the page marks ranks: by the severity its own look says (its class, its icon), else
 * by its words, else by its role alone.
 */
function rankOfMessage(rules: FlagRule[], n: SNode): Rank {
  const looks = severityOf(n.el);
  const plain = n.role === 'status' ? 'info' : 'error';
  const words = rankOfWords(rules, squash(n.text))?.rank;
  if (looks && looks !== plain) return looks;
  return words ?? looks ?? plain;
}

/** A menu or a tip that is always there lies over nothing: it counts where it covers something. */
const FLOATS = /^(menu|listbox|tooltip)$/;
const topLayer = (n: SNode) => n.el.getAttribute('data-pb-top') === '1';

/** What the hit tests found on top of other elements: each cover whole, not the part that was hit. */
function coversOf(snap: Snapshot): Set<SNode> {
  const out = new Set<SNode>();
  for (const n of snap.nodes) {
    // A clear sheet lies over the page where it takes the clicks of its controls.
    const cover = snap.byRef.get(n.cover ?? (n.taker && isControl(snap, n) ? n.taker : ''));
    // The place of a control the page draws itself is under its drawing.
    if (!cover || n.level === 'hidden' || n.press) continue;
    let e = cover.el;
    if (e.contains(n.el)) continue;
    while (e.parentElement && !e.parentElement.contains(n.el)) e = e.parentElement;
    const whole = snap.byEl.get(e);
    if (whole) out.add(whole);
  }
  return out;
}

/** What lies over the page: a dialog, what the browser draws in its top layer, and what covers other elements. */
export function overlaysOf(snap: Snapshot): SNode[] {
  const covers = coversOf(snap);
  const over = (n: SNode) => covers.has(n) || topLayer(n) || /^(dialog|alertdialog)$/.test(n.role);
  const out = new Set(
    snap.nodes.filter((n) => n.level !== 'hidden' && !/^(html|body)$/.test(n.tag) && over(n)),
  );
  // A backdrop says nothing, and a part of an overlay is told with it.
  return [...out].filter(
    (n) =>
      (squash(n.text) !== '' || [...n.el.querySelectorAll('*')].some((e) => holdsControl(snap, e))) &&
      !snap.ancestors(n).some((a) => out.has(a)),
  );
}
const holdsControl = (snap: Snapshot, e: Element) => {
  const n = snap.byEl.get(e);
  return !!n && n.level !== 'hidden' && isControl(snap, n);
};

/**
 * How an element ranks as it stands: by the rules that mark it (`mine`), else by its own words. One
 * with no such words does not shout.
 */
export function rankOfElement(rules: FlagRule[], n: SNode, mine: FlagRule[]): Rank;
export function rankOfElement(rules: FlagRule[], n: SNode, mine?: FlagRule[]): Rank | undefined;
export function rankOfElement(rules: FlagRule[], n: SNode, mine?: FlagRule[]): Rank | undefined {
  return mine ? loudest(rules, mine, n).rank : rankOfWords(rules, squash(ownText(n)))?.rank;
}

/** What a page holds that a rule names whatever its words: its messages, its overlays, its spinners. */
export function marksOf(rules: FlagRule[], snap: Snapshot): Map<SNode, FlagRule[]> {
  const out = new Map<SNode, FlagRule[]>();
  const add = (n: SNode | undefined, rule: FlagRule) => {
    if (!n || n.level === 'hidden') return;
    out.set(n, [...(out.get(n) ?? []), rule]);
  };
  for (const rule of rules) {
    if (!rule.on || !rule.page) continue;
    if (rule.page.roles) {
      const roles = new Set(rule.page.roles);
      for (const n of snap.nodes) if (roles.has(n.role) && squash(n.text)) add(n, rule);
    }
    if (rule.page.over) for (const n of overlaysOf(snap)) if (!FLOATS.test(n.role)) add(n, rule);
    if (rule.page.thing)
      for (const m of query(snap, rule.page.thing, { mode: 'human' })) add(snap.byRef.get(m.ref), rule);
  }
  return out;
}

const bare = { fp: false } as const;
/** The roles that hold their words in parts: such an element is said by all of them. */
const HOLDERS = /^(generic|none|presentation|status|alert|alertdialog|dialog|menu|tooltip|region|log)$/;
/** An element as a shout says it: its ref (a page of another run has none here), its role and its words. */
export function said(snap: Snapshot, n: SNode, ref = true): string {
  const line = lineOf(snap, n, bare).replace(/ ~.*$/, '');
  const words = (n.name || squash(n.text)).slice(0, NAME_LENGTH);
  const role = /^(generic|none|presentation)$/.test(n.role) ? 'text' : n.role;
  const whole = HOLDERS.test(n.role) ? `${n.ref} ${role}${words ? ` ${JSON.stringify(words)}` : ''}` : line;
  return ref ? whole : whole.slice(n.ref.length + 1);
}

/** The rank and rule of a mark, the loudest of the rules it meets. */
function loudest(rules: FlagRule[], mine: FlagRule[], n: SNode): { rank: Rank; rule: FlagRule } {
  return mine
    .map((rule) => ({ rule, rank: rule.rank ?? rankOfMessage(rules, n) }))
    .reduce((a, b) => (louder(a.rank, b.rank) === a.rank ? a : b));
}

/** A field near a text that says it is wrong: one marked invalid in the same small part of the page. */
function besideInvalid(snap: Snapshot, n: SNode): boolean {
  let e = n.el.parentElement;
  for (let up = 0; e && up < 2; up++, e = e.parentElement)
    if ([...e.children].some((c) => snap.byEl.get(c)?.states.includes('invalid'))) return true;
  return false;
}

/** What shouts on a page as it stands, with nothing to compare it with. */
export const shoutsOn = (rules: FlagRule[], now: Snapshot): Shout[] =>
  shoutsFrom(rules, undefined, now).map((s) => ({ ...s, how: 'there' }));

/** What shouts on the page now that did not before, what went, and what changed. */
export const shoutsBetween = (
  rules: FlagRule[],
  before: Snapshot,
  now: Snapshot,
  changes = sameDocument(before, now) ? changesBetween(before, now, bare) : undefined,
): Shout[] => shoutsFrom(rules, changes && { before, changes }, now);

/**
 * What shouts on a page, against the same page before. With none before (it is another page): every
 * text on it is new, so a word shouts only where the look of the text agrees, and nothing is told as
 * gone.
 */
function shoutsFrom(
  rules: FlagRule[],
  earlier: { before: Snapshot; changes: Change[] } | undefined,
  now: Snapshot,
): Shout[] {
  const same = !!earlier;
  const out: Shout[] = [];
  const was = earlier ? marksOf(rules, earlier.before) : new Map<SNode, FlagRule[]>();
  const marks = marksOf(rules, now);
  /** The marks that came or changed: a text inside one is told with it. */
  const told = new Set<SNode>();
  for (const [n, mine] of marks) {
    const old = earlier?.before.byRef.get(n.ref);
    const oldRules = old && was.get(old);
    // Only what appeared: a header that a scroll put over a row was there before.
    const there = old && old.level !== 'hidden' && (oldRules || squash(old.text) !== '');
    if (there && squash(old.text) === squash(n.text)) continue;
    // On another page a menu that is there is a part of it, and none that opened.
    if (!same && FLOATS.test(n.role)) continue;
    const top = loudest(rules, mine, n);
    told.add(n);
    out.push({ how: there ? 'changed' : 'new', rank: top.rank, rule: top.rule.id, said: said(now, n), n });
  }
  for (const [n, mine] of was) {
    const now1 = now.byRef.get(n.ref);
    if (now1 && marks.has(now1)) continue;
    if (now1 && now1.level !== 'hidden' && squash(now1.text) !== '' && !mine.some((r) => r.page?.thing))
      continue;
    const rule = mine.find((r) => r.gone) ?? mine[0]!;
    told.add(n);
    // Ready only once nothing the same rule names is left.
    const left = [...marks.values()].some((rs) => rs.some((r) => r.id === rule.id));
    out.push({
      how: 'gone',
      rank: 'info',
      rule: rule.id,
      said: rule.page?.thing && !squash(n.text) ? `${n.ref} spinner` : said(earlier!.before, n),
      n,
      ...(rule.gone && !left ? { means: rule.gone } : {}),
    });
  }
  const came: Change[] = earlier
    ? [...earlier.changes, ...turnedBetween(earlier.before, now, earlier.changes)]
    : textsOf(now);
  for (const c of came) {
    const n = c.kind === 'gone' ? c.was : c.n;
    const text = squash(n.role === 'generic' ? ownText(n) : n.name || ownText(n));
    const inside = [n, ...(c.kind === 'gone' ? earlier!.before : now).ancestors(n)];
    if (
      !text ||
      inside.some((a) => told.has(a)) ||
      inside.some((a) => /^(button|link|option|cell|textbox)$/.test(a.role))
    )
      continue;
    const words = rankOfWords(rules, text);
    if (c.kind === 'gone') {
      if (words?.rule.gone)
        out.push({
          how: 'gone',
          rank: 'info',
          rule: words.rule.id,
          said: said(earlier!.before, n),
          n,
          means: words.rule.gone,
        });
      continue;
    }
    const colour = tint(n.fg);
    const fresh = c.kind === 'added' || squash(ownText(c.was)) !== squash(ownText(n));
    const turned = colour && (fresh || tint((c as { was?: SNode }).was?.fg) !== colour) ? colour : undefined;
    const byColour = rules.find((r) => r.on && r.page?.turned && r.page.turned === turned);
    const byWords = fresh ? words : undefined;
    // On another page a word alone is only a word of it: its look has to agree.
    const agrees = same || !!turned || !!severityOf(n.el);
    if (!byColour && !(byWords && agrees)) continue;
    if (!same && !byWords) continue;
    let rank = byWords ? byWords.rank : (byColour!.rank ?? 'info');
    if (byColour)
      rank = louder(rank, turned === 'red' && besideInvalid(now, n) ? 'error' : (byColour.rank ?? rank));
    // A text that confirms in red is red; one that says it worked, in green, only says it worked.
    out.push({
      how: c.kind === 'added' || !squash(ownText(c.was)) ? 'new' : 'changed',
      rank,
      rule: (byWords?.rule ?? byColour!).id,
      said: `${said(now, n)}${turned ? ` turned ${turned}` : ''}`,
      n,
    });
  }
  return out;
}

const ownText = (n: SNode): string =>
  [...n.el.childNodes]
    .filter((c) => c.nodeType === 3)
    .map((c) => c.textContent)
    .join(' ');

/** Whether an element's words say to wait: a rule's words for it, or a text that is not finished (`Paying...`). */
export function saysWait(rules: FlagRule[], n: SNode): boolean {
  const text = squash(n.name || n.text);
  const waiting = rules.filter((r) => r.on && r.gone);
  return /(?:…|\.{3})$/.test(text) || !!rankOfWords(waiting, text);
}

/**
 * Whether what changed says to wait, so that the page's answer is still to come: the control acted on
 * is switched off or busy, something loads, or a text now says so (`Please wait`, `Paying...`).
 */
export function saysToWait(
  rules: FlagRule[],
  before: Snapshot,
  now: Snapshot,
  changes: Change[],
  shouts: Shout[],
  acted?: string,
): boolean {
  const loads = (s: Shout) => rules.some((r) => r.id === s.rule && r.gone);
  if (shouts.some((s) => s.how !== 'gone' && !s.passed && loads(s))) return true;
  const says = (n: SNode) => saysWait(rules, n);
  const off = (n: SNode | undefined) => !!n?.states.some((s) => /^(disabled|busy|inert)$/.test(s));
  const answered = shouts.some(
    (s) => s.how !== 'gone' && !s.passed && s.rank !== 'info' && s.n && !says(s.n),
  );
  if (answered) return false;
  const [was, is] = [before, now].map((p) => (acted ? p.byRef.get(acted) : undefined));
  if (off(is) && !off(was)) return true;
  // Its words gave way to something drawn (a turning ring): it is under way.
  if (is && was && squash(was.text) && !squash(is.text) && is.role === was.role) return true;
  return changes.some((c) => c.kind !== 'gone' && says(c.n) && (c.kind === 'added' || !says(c.was)));
}

/** Every text of a page, as if it had just come. */
const textsOf = (snap: Snapshot): { kind: 'added'; n: SNode }[] =>
  snap.nodes
    .filter((n) => n.level !== 'hidden' && squash(ownText(n)) !== '')
    .map((n) => ({ kind: 'added' as const, n }));

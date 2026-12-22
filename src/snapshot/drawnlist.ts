// A drop-down the page draws round a text box (Ant Design, react-select, PrimeReact): the box is a
// combobox that shows nothing itself, often see-through or out of sight, and what is chosen is words drawn
// where the box stands. A person sees one drop-down that says what is chosen, so that is what the text
// box says and where it is pressed. An ordinary combobox, which shows what is typed in it, is none.
import { ICON_MEANINGS, iconNamesOf } from '../element-types/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import { CONTROLS, type Known, norm } from './roles.ts';

/** What is drawn is looked for around the text box this many elements up. */
const UP = 6;
/** The least it takes to be a control, and the most: one line, or several of things chosen (CSS pixels). */
const LEAST = { w: 24, h: 12 };
const ONE_LINE = 64;
const LINES = 240;
/** How much bigger than what is chosen the whole control is, at most: its padding, its arrow. */
const ROUND = { w: 100, h: 24 };
/** More elements than this in it, and it is no control. */
const MANY = 400;

/** Why a text box in a wrapper of no size is out of sight: it says nothing of where the control is. */
const CLIPPED = 'clipped to nothing';

/** What the page draws for a combobox that shows nothing itself. */
interface DrawnList {
  /** The words chosen, several with a comma between; none is ''. */
  chosen: string;
  /** What it says while nothing is chosen (`Pick a city`). */
  prompt?: string;
  /** The smallest thing drawn that holds the text box and what is chosen, as visible as the drop-down is. */
  drawn: SNode;
  /** The whole control as a person sees it. */
  box: Box;
  /** Where a press on it goes, where the text box does not take the pointer itself. */
  press?: SNode;
}

interface Tree {
  byEl: Map<Element, SNode>;
}

interface Lists {
  ancestors(n: SNode): SNode[];
}

type Shown = SNode & { box: Box };
const shown = (n: SNode | undefined): n is Shown => !!n?.box && n.level !== 'hidden';
const meet = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const holds = (a: Box, x: number, y: number): boolean =>
  x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h;

/** Words drawn in an element, and the element they stand in. */
interface Part {
  at: Shown;
  words: string;
}

/** The words a person reads in an element, part by part. */
function partsIn(tree: Tree, el: Element): Part[] {
  const out: Part[] = [];
  const walk = (e: Element): void => {
    const n = tree.byEl.get(e);
    const own = [...e.childNodes].some((c) => c.nodeType === 3 && (c as Text).data.trim());
    // A cross written as a sign is no word chosen.
    if (own && shown(n) && n.text && !signs.has(n.text)) {
      out.push({ at: n, words: n.text });
      return;
    }
    for (let c = e.firstElementChild; c; c = c.nextElementSibling) walk(c);
  };
  walk(el);
  return out;
}

/** The names and the signs of what takes a thing away again. */
const TAKES_AWAY = ['close', 'remove', 'delete'];
const signs = new Set(TAKES_AWAY.flatMap((m) => ICON_MEANINGS[m]!.glyphs).filter((g) => !/\w/.test(g)));

/** Whether an element with no words is there to take away what stands beside it (a cross on a tag). */
function takesAway(el: Element): boolean {
  const words = (el.textContent ?? '').trim();
  if (words) return signs.has(words);
  const names = new Set(TAKES_AWAY.flatMap(iconNamesOf).filter((name) => /^\w{2,}$/.test(name)));
  return [el, ...el.querySelectorAll('*')].some((e) =>
    ['class', 'aria-label', 'title', 'data-testid', 'data-icon', 'href'].some((a) =>
      (e.getAttribute(a) ?? '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .split(/[^a-z]+/)
        .some((w) => names.has(w)),
    ),
  );
}

/** The tag a part is the words of (one of several things chosen, with what takes it away), in a control. */
function tagOf(p: Part, control: Element): Element | undefined {
  for (let e: Element | null = p.at.el; e && e !== control; e = e.parentElement) {
    const beside = [...(e.parentElement?.children ?? [])].filter((c) => c !== e);
    if (e.parentElement !== control && beside.some(takesAway)) return e.parentElement!;
    if ([...e.children].some(takesAway)) return e;
  }
  return undefined;
}

/** What the markup calls the words that ask for a choice, and those that are one. */
const PROMPT = /placeholder/i;
const CHOSEN = /(select(ed|ion)|single|chosen)[-_]*(item|value|text|label)/i;

/** Whether a part of a control is called so by its own markup. */
function isCalled(as: RegExp, p: Part, control: Element): boolean {
  for (let e: Element | null = p.at.el; e && e !== control; e = e.parentElement)
    if (as.test(`${e.getAttribute('class') ?? ''} ${e.getAttribute('id') ?? ''}`)) return true;
  return false;
}

/** What the page draws for a combobox that shows nothing itself; undefined for any other element. */
export function drawnList(tree: Tree, n: SNode, known: Known): DrawnList | undefined {
  const away = n.level === 'hidden';
  if (n.role !== 'combobox' || n.tag !== 'input' || n.el.hasAttribute('list')) return undefined;
  if ((n.value && !away) || n.el.closest('[aria-hidden="true"]')) return undefined;
  // One that is taken away stays away, but where it is only switched off; one out of sight is drawn by
  // something else.
  const off = n.why === 'visibility hidden' && n.el.hasAttribute('disabled');
  if (away && !off && (n.why === 'display none' || n.why === 'visibility hidden')) return undefined;
  // One a person sees and types in: words drawn over it are a hint, a unit or a count, unless they are
  // called chosen.
  const typed = !away && !!n.box && n.box.w >= LEAST.w && !n.el.hasAttribute('readonly');
  const labels = [
    n.el.closest('label'),
    ...known.labelsOf(n.el),
    ...(n.el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => known.byId(n.el, id)),
  ].filter((l): l is Element => !!l);
  /** An element that may still be the control: it holds no label of it and nothing else a person fills in. */
  const control = (e: Element | null): Shown | undefined => {
    const at = e ? tree.byEl.get(e) : undefined;
    if (!e || !at || at.role === 'form' || labels.some((l) => e.contains(l))) return undefined;
    const all = e.querySelectorAll('*');
    if (all.length > MANY) return undefined;
    for (const x of all) {
      const o = tree.byEl.get(x);
      if (o && o !== n && o.level !== 'hidden' && CONTROLS.has(o.role)) return undefined;
    }
    return shown(at) ? at : undefined;
  };
  const inPlace = n.why !== CLIPPED && n.box && n.box.w >= 1 && n.box.h >= LEAST.h;
  const field = inPlace ? n.box : undefined;
  /** Whether what is drawn is what the text box holds, out of sight: all that is chosen, one thing or several. */
  const isHeld = (said: Part[]) => {
    const all = norm(n.value).toLowerCase();
    return !!all && said.length > 0 && said.every((p) => all.includes(norm(p.words).toLowerCase()));
  };
  /** The nearest thing of a control's size round it, for one that says nothing at all. */
  let bare: Shown | undefined;
  let e = n.el.parentElement;
  for (let up = 0; up < UP && e; up++, e = e.parentElement) {
    const at = control(e);
    // What holds it may have no box of its own (a wrapper clipped to nothing).
    if (!at) {
      if (labels.some((l) => e!.contains(l)) || tree.byEl.get(e)?.level !== 'hidden') break;
      continue;
    }
    const parts = partsIn(tree, e);
    if (!parts.length) {
      if (at.box.w >= LEAST.w && at.box.h >= LEAST.h && at.box.h <= ONE_LINE) bare ??= at;
      continue;
    }
    const prompts = parts.filter((p) => isCalled(PROMPT, p, e!));
    const said = parts.filter((p) => !prompts.includes(p));
    if (typed && !said.every((p) => isCalled(CHOSEN, p, e!))) return undefined;
    const tags = said.map((p) => tagOf(p, e!)).filter((t): t is Element => !!t);
    // Words that stand where the text box does, or beside it with a cross each, or that it holds, are what
    // is chosen; any others are about something else (what the drop-down is for, a hint).
    const there = said.every((p) => field && meet(p.at.box, field));
    const several = tags.length > 0 || (said.length > 1 && isHeld(said));
    if (!(there || several || isHeld(said) || (!field && said.length === 1))) break;
    if (at.box.h > (several ? LINES : ONE_LINE)) break;
    const words = parts.length;
    let whole = at;
    for (let up2 = 0; up2 < UP; up2++) {
      const round = control(whole.el.parentElement);
      if (!round || round.box.w > at.box.w + ROUND.w || round.box.h > at.box.h + ROUND.h) break;
      if (partsIn(tree, round.el).length !== words) break;
      whole = round;
    }
    return {
      chosen: said.map((p) => p.words).join(several ? ', ' : ' '),
      ...(prompts.length ? { prompt: prompts.map((p) => p.words).join(' ') } : {}),
      drawn: at,
      box: whole.box,
      ...pressed(tree, n, at, parts),
    };
  }
  return away && bare ? { chosen: '', drawn: bare, box: bare.box, ...pressed(tree, n, bare, []) } : undefined;
}

/**
 * Where a press goes: the text box where it takes the pointer, else the middle of the drawing; the words on
 * it where something with none stands in the middle, which may take away what is chosen (a cross).
 */
function pressed(tree: Tree, n: SNode, at: Shown, parts: Part[]): { press?: SNode } {
  const [b, hit] = [n.box, n.el.getAttribute(ATTR.hit)];
  if (b && n.why !== CLIPPED && b.w >= 4 && b.h >= 4 && meet(b, at.box) && hit !== '0') return {};
  const [x, y] = [at.box.x + at.box.w / 2, at.box.y + at.box.h / 2];
  const wordless = [...at.el.querySelectorAll('*')].some((e) => {
    const o = tree.byEl.get(e);
    const words = norm(e.textContent);
    return shown(o) && (!words || signs.has(words)) && holds(o.box, x, y);
  });
  return { press: (wordless && parts[0]?.at) || at };
}

/** How far the wheel takes the list an option is in, each way it goes on: less than what shows of it. */
export function goesOn(snap: Lists, n: SNode, option?: SNode): { up?: number; down?: number } {
  for (const a of option ? snap.ancestors(option) : []) {
    if (a.el.contains(n.el)) break;
    const [, top, , whole, , shows] = (a.el.getAttribute(ATTR.scroll) ?? '').split(',').map(Number);
    if (!(whole! > shows! + 1)) continue;
    const by = Math.max(20, Math.round(shows! * 0.8));
    return { ...(top! > 1 ? { up: by } : {}), ...(top! + shows! < whole! - 1 ? { down: by } : {}) };
  }
  return {};
}

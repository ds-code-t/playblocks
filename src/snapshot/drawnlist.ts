// A drop-down the page draws round a text box (Ant Design, react-select, PrimeReact): the box is a
// combobox that shows nothing itself, often see-through or out of sight, and what is chosen is words drawn
// where the box stands. A person sees one drop-down that says what is chosen, so that is what the text
// box says and where it is pressed. An ordinary combobox, which shows what is typed in it, is none. One
// with no text box (Angular Material) says what is drawn in it, less its prompt and the list it opens.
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
  /** Whether it is open, where the arrow drawn in it says so and the text box does not. */
  open?: boolean;
}

interface Tree {
  byEl: Map<Element, SNode>;
}

interface Refs {
  byRef: Map<string, SNode>;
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

/** The elements in one whose own words a person reads, in the page's order. */
export const wordsDrawn = (tree: Tree, el: Element): SNode[] => partsIn(tree, el).map((p) => p.at);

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
const CHOSEN = /(select(ed|ion)|single|chosen)[-_]*(item|value|text|label)|has[-_]?value/i;
/** What it calls words of either kind while they only ask (Element Plus calls both by both names). */
const FAINT = /transparent/i;

/** The words of what is chosen in the lists a control names, as each option says it of itself. */
function chosenIn(el: Element, known: Known): Set<string> {
  const ids = `${el.getAttribute('aria-controls') ?? ''} ${el.getAttribute('aria-owns') ?? ''}`.split(/\s+/);
  const options = ids.flatMap((id) => [
    ...((id && known.byId(el, id)?.querySelectorAll('[aria-selected="true"]')) || []),
  ]);
  return new Set(options.map((o) => norm(o.textContent)));
}

/** What a part of a control is called by its own markup, from the element its words stand in outwards. */
function* callings(p: Part, control: Element): Generator<string> {
  let e: Element | null = p.at.el;
  do yield `${e.getAttribute('class') ?? ''} ${e.getAttribute('id') ?? ''}`;
  while (e !== control && (e = e.parentElement) && e !== control);
}

/**
 * Whether an element from the words of a part up to the control says that it shows what asks for a choice
 * (`data-placeholder`, as Radix marks it while nothing is chosen): with no words, or with those very ones.
 */
function marksPrompt(p: Part, control: Element): boolean {
  for (let e: Element | null = p.at.el; e; e = e === control ? null : e.parentElement) {
    const says = e.getAttribute('data-placeholder');
    if (says !== null && (/^(?:true)?$/.test(says) || norm(says) === norm(p.words))) return true;
  }
  return false;
}

const isChosen = (p: Part, control: Element): boolean =>
  [...callings(p, control)].some((c) => CHOSEN.test(c));

/**
 * Whether a part only asks for a choice: its markup calls it so, and not a choice as well. One in the words
 * of what is chosen in its list is that choice, drawn faint while the list is open (Element Plus).
 */
const asks = (p: Part, control: Element, chosen: Set<string>): boolean =>
  !chosen.has(norm(p.words)) &&
  (marksPrompt(p, control) ||
    [...callings(p, control)].some((c) => PROMPT.test(c) && (!CHOSEN.test(c) || FAINT.test(c))));

/** Whether parts are several things chosen, a chip each: each stands alone in a box made as those beside it are. */
function inChips(parts: Part[]): boolean {
  const [first, ...rest] = parts;
  let round = rest.length ? first!.at.el.parentElement : null;
  while (round && !round.contains(rest[0]!.at.el)) round = round.parentElement;
  const chips = [...(round?.children ?? [])].filter((c) => parts.some((p) => c.contains(p.at.el)));
  const made = chips[0]?.getAttribute('class');
  return (
    !!made &&
    chips.length === parts.length &&
    chips.every((c) => c.tagName === chips[0]!.tagName && c.getAttribute('class') === made)
  );
}

/** What a drop-down with no text box says; undefined where the words in it are all of one thing chosen. */
function saidIn(tree: Tree, n: SNode, known: Known): DrawnList | undefined {
  if (!shown(n) || n.value !== undefined || n.tag === 'select' || n.tag.startsWith('pb-')) return undefined;
  const lists = [...n.el.querySelectorAll('[role="listbox"]')];
  const parts = partsIn(tree, n.el).filter((p) => !lists.some((l) => l.contains(p.at.el)));
  const inList = chosenIn(n.el, known);
  const prompts = parts.filter((p) => asks(p, n.el, inList));
  const chosen = parts.filter((p) => !prompts.includes(p));
  const several = inChips(chosen);
  if (!lists.length && !prompts.length && !several) return undefined;
  const words = (some: Part[]) => some.map((p) => p.words).join(several ? ', ' : ' ');
  return {
    chosen: words(chosen),
    ...(prompts.length ? { prompt: words(prompts) } : {}),
    drawn: n,
    box: n.box,
  };
}

/** The labels of a control: what it stands in one of, those that name it, and those it names. */
const labelsOf = (n: SNode, known: Known): Element[] =>
  [
    n.el.closest('label'),
    ...known.labelsOf(n.el),
    ...(n.el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => known.byId(n.el, id)),
  ].filter((l): l is Element => !!l);

/** An element round a control that may still be that control: it holds no label of it and nothing else a person fills in. */
function controlRound(tree: Tree, n: SNode, labels: Element[], e: Element | null): Shown | undefined {
  const at = e ? tree.byEl.get(e) : undefined;
  if (!e || !at || at.role === 'form' || labels.some((l) => e.contains(l))) return undefined;
  // The options of a hidden list of the browser's own beside it are none of its parts.
  const all = e.querySelectorAll(':not(option)');
  if (all.length > MANY) return undefined;
  for (const x of all) {
    const o = tree.byEl.get(x);
    if (o && o !== n && o.level !== 'hidden' && CONTROLS.has(o.role)) return undefined;
  }
  return shown(at) ? at : undefined;
}

/** Whether something is as big as a control of one line. */
const isLine = ({ box }: Shown): boolean => box.w >= LEAST.w && box.h >= LEAST.h && box.h <= ONE_LINE;

/**
 * What a person sees of a drop-down with no text box while nothing is chosen, where its place for that is
 * faded out (PrimeVue): the box round it, with the arrow in it.
 */
function emptyRound(tree: Tree, n: SNode, known: Known): DrawnList | undefined {
  if (n.why !== 'transparent' || n.tag === 'select') return undefined;
  const labels = labelsOf(n, known);
  let e = n.el.parentElement;
  for (let up = 0; up < UP && e; up++, e = e.parentElement) {
    const at = controlRound(tree, n, labels, e);
    if (!at || partsIn(tree, e).length) return undefined;
    const beside = [...e.children].some((c) => !c.contains(n.el) && shown(tree.byEl.get(c)));
    if (beside && isLine(at))
      return { chosen: '', drawn: at, box: at.box, ...pressed(tree, n, at, []), ...opened(n, at) };
  }
  return undefined;
}

/** What the page draws for a combobox that shows nothing itself; undefined for any other element. */
export function drawnList(tree: Tree, n: SNode, known: Known): DrawnList | undefined {
  if (n.role === 'combobox' && n.tag !== 'input') return saidIn(tree, n, known) ?? emptyRound(tree, n, known);
  const away = n.level === 'hidden';
  if (n.role !== 'combobox' || n.tag !== 'input' || n.el.hasAttribute('list')) return undefined;
  if ((n.value && !away) || n.el.closest('[aria-hidden="true"]')) return undefined;
  // One that is taken away stays away, but where it is only switched off; one out of sight is drawn by
  // something else.
  const off = n.why === 'visibility hidden' && n.el.hasAttribute('disabled');
  if (away && !off && (n.why === 'display none' || n.why === 'visibility hidden')) return undefined;
  // One a person sees and types in: words drawn over it are a hint, a unit or a count, unless they are
  // called chosen or have a cross each.
  const typed = !away && !!n.box && n.box.w >= LEAST.w && !n.el.hasAttribute('readonly');
  const labels = labelsOf(n, known);
  const control = (e: Element | null) => controlRound(tree, n, labels, e);
  const inPlace = n.why !== CLIPPED && n.box && n.box.w >= 1 && n.box.h >= LEAST.h;
  const field = inPlace ? n.box : undefined;
  /** Whether what is drawn is what the text box holds, out of sight: all that is chosen, one thing or several. */
  const isHeld = (said: Part[]) => {
    const all = norm(n.value).toLowerCase();
    return !!all && said.length > 0 && said.every((p) => all.includes(norm(p.words).toLowerCase()));
  };
  const inList = chosenIn(n.el, known);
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
      if (isLine(at)) bare ??= at;
      continue;
    }
    const prompts = parts.filter((p) => asks(p, e!, inList));
    const said = parts.filter((p) => !prompts.includes(p));
    if (typed && !said.every((p) => isChosen(p, e!) || tagOf(p, e!))) return undefined;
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
      // The page may draw the comma between two itself.
      chosen: several
        ? said.map((p) => p.words.replace(/\s*,$/, '')).join(', ')
        : said.map((p) => p.words).join(' '),
      ...(prompts.length ? { prompt: prompts.map((p) => p.words).join(' ') } : {}),
      drawn: at,
      box: whole.box,
      ...pressed(tree, n, at, parts),
      ...opened(n, whole),
    };
  }
  return away && bare
    ? { chosen: '', drawn: bare, box: bare.box, ...pressed(tree, n, bare, []), ...opened(n, bare) }
    : undefined;
}

/** How far from a drop-down the list it opens is drawn, at most: under it or over it (CSS pixels). */
const BESIDE = 12;

/**
 * The list an open drop-down has open where the page does not say which (PrimeReact): of those that are no
 * other's, the one that shows right under it or over it, with what is drawn round it (a box to search in it).
 */
export function listBeside(tree: Tree, n: SNode, lists: SNode[]): SNode | undefined {
  if (!shown(n)) return undefined;
  const { x, y, w, h } = n.box;
  const near = lists.filter((l) => {
    if (l.el.contains(n.el) || n.el.contains(l.el)) return false;
    for (let e: Element | null = l.el; e && !e.contains(n.el); e = e.parentElement) {
      const b = tree.byEl.get(e)?.box;
      const apart = b && Math.min(Math.abs(b.y - y - h), Math.abs(y - b.y - b.h));
      if (b && apart! <= BESIDE && b.x < x + w && x < b.x + b.w) return true;
    }
    return false;
  });
  return near.length === 1 ? near[0] : undefined;
}

/** What the markup calls an option that is chosen, where that is all there is to say so. */
const PICKED = /(^|[-_\s])selected(\s|$)/i;

/**
 * What is chosen in the lists a drop-down has open, where the options drawn there have no role to say it with
 * and only their markup's own word does (Ant Design 6).
 */
export function pickedIn(tree: Tree, n: SNode, lists: Element[]): SNode[] {
  for (const list of lists)
    for (let e: Element | null = list; e && !e.contains(n.el); e = e.parentElement) {
      const all = [...e.querySelectorAll('[class*="selected" i]:not([role], [aria-selected])')];
      const picked = all.filter((o) => PICKED.test(o.getAttribute('class') ?? ''));
      if (picked.length) return picked.flatMap((o) => tree.byEl.get(o) ?? []);
    }
  return [];
}

/** Whether a drop-down is open, as the one arrow drawn in it says where the text box says nothing (PrimeReact). */
function opened(n: SNode, whole: SNode): { open?: boolean } {
  if (n.el.hasAttribute('aria-expanded')) return {};
  const arrows = whole.el.querySelectorAll('[aria-haspopup="listbox"][aria-expanded]');
  return arrows.length === 1 ? { open: arrows[0]!.getAttribute('aria-expanded') === 'true' } : {};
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
    // What holds the text box is no sign: it opens the list.
    if (e.contains(n.el)) return false;
    const o = tree.byEl.get(e);
    const words = norm(e.textContent);
    return shown(o) && (!words || signs.has(words)) && holds(o.box, x, y);
  });
  return { press: (wordless && parts[0]?.at) || at };
}

/**
 * What holds a combobox's text box and takes the press a style lets through it (Vuetify), where that is one
 * control's size: a person presses there. Undefined where the box takes it itself.
 */
export function pressedThrough(tree: Tree & Refs, n: SNode): SNode | undefined {
  if (n.role !== 'combobox' || n.tag !== 'input' || !n.taker) return undefined;
  const at = tree.byRef.get(n.taker);
  return shown(at) && at.el.contains(n.el) && at.box.h <= ONE_LINE ? at : undefined;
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

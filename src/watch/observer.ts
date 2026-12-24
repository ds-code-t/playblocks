// The one observer a page carries. It runs in the change feed's isolated world (src/watch/feed.ts
// puts it there), so the page's own scripts find no name, no mark and no listener of it; where a
// browser has no DevTools the same script runs in the page. It serves every part that needs what
// cannot be read from outside:
//   log    what appeared, changed or went away, for checks about the past (kept in this world,
//          read when asked);
//   input  the person's trusted clicks, keys, typing, changes and pointer path, and summarised
//          page changes, sent up at once;
//   perf   a small ring of slow frames, layout shifts and slow interactions (read when asked);
//   count  nothing more: the count alone, for a read kept while the stamp holds.
// Whatever the parts, it counts every change of the document and of each open shadow root in it,
// so the feed's stamp and the selector engine can ask whether the page is as it was.

import type { SecretFieldDef } from '../driver/index.ts';
import type { StoodKeeper, StoodRules } from './stood.ts';
import type { Turning } from './turning.ts';

/** The parts of the observer a page may carry; a part costs nothing until something keeps it. */
export interface FeedParts {
  log?: boolean;
  input?: boolean;
  perf?: boolean;
  count?: boolean;
}

/** One entry of the change log. */
export interface ChangeEntry {
  t: number;
  kind: 'appear' | 'change' | 'hide';
  text: string;
  name: string;
  role: string;
  value?: string;
  /** Its element is a password box: dots are drawn for what it holds. */
  dots?: true;
}

/** An entry with the words its own stood among. */
export interface PlacedEntry extends ChangeEntry {
  /** The page's texts on either side of its own, as they follow each other: a value may begin or go on there (`Sek<b>ret</b>`). */
  beside?: [before: string[], after: string[]];
  /** The text as the page wrote it, where a style draws other letters: a mask looks for what was written. */
  written?: string;
}

/** An entry as the observer keeps it. */
export interface KeptEntry extends PlacedEntry {
  /** Its element, by number. */
  el: number;
  /** When its element was taken out of the document, where it was. */
  gone?: number;
  /** The page may not have answered a secret typed into it yet: words beside its own may tell how that begins. */
  early?: true;
}

/** What the change log answers. */
export interface KeptLog {
  /** The document whose log it is: a name of its own. */
  doc: string;
  entries: KeptEntry[];
}

/** A document that goes sends its log up: what it kept from a moment on, in place of what it sent of that before. */
export interface LeftLog {
  kind: 'left';
  doc: string;
  from: number;
  /** When it was sent. */
  t: number;
  entries: KeptEntry[];
}

/** An element that holds a frame: its document's name, and its number there. */
export interface HolderName {
  doc: string;
  el: number;
}

/** A frame's element came on show, or went: sent up as it does; the first says how it was when first looked at. */
export interface TurnRow extends HolderName {
  kind: 'turn';
  t: number;
  on: boolean;
}

/** Where a node stood in each frame since a moment: the box round all its places, in its document's window. */
export interface Trail {
  key: string;
  /** For so many ms it was looked at. */
  ago: number;
  /** It stood at one place alone, where it stood anywhere. */
  still: boolean;
  /** Left, top, right and bottom; none where it was put away all that time. */
  round?: [number, number, number, number];
}

export interface ObserverConfig {
  /** The name the observer answers under in its own world. */
  name: string;
  /** The function that takes a row up (a binding of this world). */
  send: string;
  /** The event another world asks the counts with, and the event that answers. */
  ask: string;
  answer: string;
  /** The definitions of which fields hold a secret: those of everyone who asked something of the page. */
  secretFields: readonly SecretFieldDef[];
  /** What the markup of how the page stood is written by. */
  stood: StoodRules;
  parts: FeedParts;
}

/** What the observer answers to, in its world. */
export interface ObserverApi {
  use(parts: FeedParts, secretFields: readonly SecretFieldDef[]): void;
  /**
   * Counts, scroll, window size and the document's start, as one text; where a style moves something by
   * itself, what (`Turning`), as JSON on a line below.
   */
  at(): string;
  /** Count the open shadow roots given to elements that stood there already; whether there was one. */
  roots(): boolean;
  /** Take up a closed shadow root, which no script finds by itself: it is counted and kept as an open one is. Whether it was new here. */
  closed(root: ShadowRoot): boolean;
  /**
   * The change log from a moment on, with what was never told before, as JSON (`KeptLog`): each entry
   * is told once at least, so each is looked through for a known secret whatever moment is asked from.
   */
  log(since: number): string;
  /** How the document stood since a moment, as JSON (`StoodPage`). */
  stood(since: number): string;
  /** What the turns of an element that holds a frame are told by, as JSON (`HolderName`). */
  holder(el: Element): string;
  /** These elements (by number) hold a secret: what the log kept of them is redacted, and what it keeps from now on. */
  secret(els: number[]): void;
  /**
   * A text is typed from now on: its number, and each secret in it (the text up to its end, and where
   * in it it starts). Nothing is noted until it is whole (`typed`), and no text that tells how a
   * secret begins until the page has answered what it asked meanwhile (`answered`). It answers how many
   * letters of each stand in the page's own words and markup, as JSON.
   */
  typing(typing: number, secrets: { text: string; from: number }[]): string;
  typed(): void;
  answered(): void;
  /** A text goes into a field from now on. */
  begins(): void;
  /**
   * Of the first field that had any of it since: whether it had it whole, by its letters or, where they are not told,
   * by the value it holds, and whether the page has drawn it away; as JSON, undefined where none had any.
   */
  wentIn(letters: number | null, value?: string): string | undefined;
  /**
   * This node shows what no picture may: where it stands is noted in each frame, till nobody has asked for
   * its trail (`trails`) for a second.
   */
  trail(node: Node, key: string): void;
  /** Where each such node stood since so many ms ago, as JSON (`Trail`); one that has gone is left out. */
  trails(ago: number): string;
  /** So many ms ago something was last written or scrolled here, or a style's move ended. */
  changedAgo(): number;
  /** What a script moved by an animation of its own since so many ms ago, as JSON (`Turning`): nothing tells of the end of one. */
  ran(ago: number): string;
  /**
   * Whether the field that has the focus in this document holds a secret, by the definitions of who asks; undefined where no field that takes text has it, or it is where nothing here sees (a closed
   * shadow root nobody took up).
   */
  secretFocus(fields: readonly SecretFieldDef[]): boolean | undefined;
  /** The ring of slow frames, layout shifts and slow interactions, as JSON. */
  perf(): string;
}

/**
 * Runs in the tab (serialized: nothing outside its body is used). Values of secret fields (the one
 * rule PlayBlocks uses everywhere: passwords, card numbers, one-time codes ...) are never kept:
 * their entries say "[redacted]".
 */
export function feedObserver(
  cfg: ObserverConfig,
  isSecretField: (el: Element, fields: readonly SecretFieldDef[]) => boolean,
  begins: (text: string, typed: string, from: number, own?: number) => boolean,
  repeated: (text: string, secret: string, seen: Map<string, number[]>) => unknown,
  cutShort: (text: string, n: number, longest?: number) => string,
  stoodKeeper: (
    doc: string,
    rules: StoodRules,
    numberOf: (el: Element) => number,
    isSecret: (el: Element) => boolean,
    styledLetters: (text: string, transform: string) => string,
    roots: () => ShadowRoot[],
    rootIn: (el: Element) => ShadowRoot | null,
    runs: (a: Animation) => void,
  ) => StoodKeeper,
): void {
  const g = globalThis as unknown as Record<string, unknown>;
  const had = g[cfg.name] as ObserverApi | undefined;
  if (had) {
    had.use(cfg.parts, cfg.secretFields);
    return;
  }
  const parts: FeedParts = {};
  let secretFields: readonly SecretFieldDef[] = [];
  const isSecret = (el: Element) => isSecretField(el, secretFields);
  const send = (row: object) => {
    try {
      (g[cfg.send] as (text: string) => void)(JSON.stringify(row));
    } catch {}
  };
  const ours = (el: Element | null) => !!el?.closest?.('[data-pb-overlay]');

  // ---- a secret being typed ----
  // Between two letters the page shows a beginning of the secret wherever it repeats what is typed, and
  // its server's answer to an early letter may show one long after the last. Nothing is noted while it
  // is typed: what changed is looked at once the text is whole. From then until the page has answered,
  // an element that shows how the secret begins waits for its next change. Whether the page repeats it
  // is looked for as long as the document lives: nothing tells when a timer of its own is over.
  interface Secret {
    typing: number;
    text: string;
    from: number;
    /** So many of its letters stand in the page's own words before it is typed. */
    own: number;
  }
  let secrets: Secret[] = [];
  /** Those the page was not seen to repeat, each with the words that held letters of it (`repeated`). */
  let followed: { typing: number; secret: string; seen: Map<string, number[]> }[] = [];
  let holding = false;
  let typingNow = 0;
  /** How the page stood, from the log's start: what a check of the past is asked of. */
  let stood: StoodKeeper | undefined;
  /** Each secret typed into this document: by which typing, and its letters and digits. */
  const typedHere: { typing: number; letters: string }[] = [];
  const lettersOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  /**
   * What a secret was typed into, or says the letters of one: it holds that secret from then on, however
   * the page's own script writes it, until it is emptied: no letter or digit is left there (a mask keeps
   * its signs, `__.__.____`), or what stood there before (`$0.00`). `all`: nothing else was typed there. `told`:
   * what it held when that was last told.
   */
  const given = new Map<Element, { typing: number; all: boolean; told: string }>();
  /** The field a secret goes into, and what stood there before its first letter, unless that said the secret. */
  let before: { el: Element; value: string } | undefined;
  const heldBy = (el: Element) =>
    typeof (el as HTMLInputElement).value === 'string'
      ? (el as HTMLInputElement).value
      : (el.textContent ?? '');
  /** Tell what the fields a secret went into hold now, each time it is another text: that is masked wherever it stands. */
  const tellGiven = () => {
    if (holding) return;
    for (const [el, got] of given) {
      const value = heldBy(el);
      const emptied = !lettersOf(value) || (el === before?.el && value === before.value);
      if (emptied || !el.isConnected) given.delete(el);
      else if (value !== got.told) send({ kind: 'holds', typing: got.typing, all: got.all, text: value });
      got.told = value;
    }
  };
  const late = new Set<Element>();
  /** The texts under a node, each by itself: two that stand side by side are not one word. */
  const textsOf = (n: Node): string[] => {
    if (n.nodeType === 3) return [(n as Text).data];
    const out: string[] = [];
    const walk = document.createTreeWalker(n, 4);
    while (out.length < 300 && walk.nextNode()) out.push((walk.currentNode as Text).data);
    return out;
  };
  /** Whether an element shows how a secret begins, in its texts or in what else is said of it. */
  const telling = (el: Element, ...said: string[]) => {
    if (!secrets.length) return false;
    const text = [...textsOf(el), ...said].join(' ');
    return secrets.some((s) => begins(text, s.text, s.from, s.own));
  };
  /** How many of a secret's first letters stand in a text, the whole of it left out. */
  const lettersIn = (text: string, secret: string) => {
    const rest = text.split(secret).join(' ').toLowerCase();
    const sought = secret.toLowerCase();
    let n = 0;
    while (n < sought.length && rest.includes(sought.slice(0, n + 1))) n++;
    return n;
  };
  /**
   * A page repeats a secret when the same words show it twice, once with more of its letters: that is
   * told at once, and from then on how the secret begins is masked wherever the secret is.
   */
  const watchFor = (texts: string[]) => {
    for (const f of followed) {
      if (!texts.some((text) => repeated(text, f.secret, f.seen))) continue;
      const { typing } = f;
      send({ kind: 'repeats', typing });
      // Told once, for each secret of that text.
      followed = followed.filter((x) => x.typing !== typing);
    }
  };
  /** The texts a batch of changes wrote. */
  const written = (list: MutationRecord[]): string[] => {
    const out: string[] = [];
    for (const m of list) {
      if (out.length > 300) break;
      if (m.type === 'characterData') out.push((m.target as Text).data);
      else if (m.type === 'attributes') out.push((m.target as Element).getAttribute(m.attributeName!) ?? '');
      else for (const n of Array.from(m.addedNodes)) out.push(...textsOf(n));
    }
    return out;
  };

  /** An element's number, its own for as long as it lives. */
  const numbers = new WeakMap<Element, number>();
  let lastNumber = 0;
  const numberOf = (el: Element) => {
    let n = numbers.get(el);
    if (!n) numbers.set(el, (n = ++lastNumber));
    return n;
  };

  // ---- every change of the document, counted ----
  let any = 0;
  let tree = 0;
  /** When something was last written or scrolled, or a style's move ended. */
  let changedAt = performance.now();
  const count = () => {
    any++;
    changedAt = performance.now();
  };
  // A document written in place (document.open) loses every listener: each is kept here and put
  // back when the document's own children change.
  const heard: [EventTarget, string, EventListener, AddEventListenerOptions][] = [];
  const listen = () => {
    for (const [target, type, fn, o] of heard) target.addEventListener(type, fn, o);
  };
  const hear = (
    target: EventTarget,
    type: string,
    fn: (e: never) => void,
    o: AddEventListenerOptions = {},
  ) => {
    heard.push([target, type, fn as EventListener, { capture: true, ...o }]);
  };
  // A document still being read is not noted node by node: what it holds is read once it is whole.
  let ready = document.readyState !== 'loading';
  /** The accordions opened or shut lately, each with when. */
  const folded = new Map<Element, number>();
  const folds = (list: MutationRecord[]) => {
    for (const { type, attributeName, target } of list)
      if (type === 'attributes' && attributeName === 'open' && (target as Element).localName === 'details')
        folded.set(target as Element, performance.now());
  };
  const changed = (list: MutationRecord[]) => {
    if (!list.length) return;
    count();
    folds(list);
    if (followed.length) watchFor(written(list));
    let kids = false;
    let rewritten = false;
    for (const m of list)
      if (m.type === 'childList') {
        kids = true;
        if (m.target === document) rewritten = true;
      }
    if (kids) tree++;
    if (rewritten) {
      listen();
      ready = document.readyState !== 'loading';
    }
    if (parts.log && ready) logged(list);
    if (parts.input && ready) summarise(list);
  };
  const every = { subtree: true, childList: true, characterData: true, attributes: true };
  // Each open shadow root is counted too, found as its element comes in: a change there, an attribute
  // nothing draws included, moves the count as one in the document does. One given to an element that
  // stood there already (a component defined later) tells no one: it is looked for after a read of the
  // page (`roots`). A closed root no script finds: a read of the page names it, and it is taken up then
  // (`closed`); until that what is drawn there moves Chrome's counters alone, which the stamp reads too.
  const rooted = new WeakSet<ShadowRoot>();
  const closedRoots = new WeakMap<Element, ShadowRoot>();
  const rootIn = (el: Element): ShadowRoot | null => el.shadowRoot ?? closedRoots.get(el) ?? null;
  const allRoots: WeakRef<ShadowRoot>[] = [];
  const rootsHere = () => allRoots.flatMap((r) => r.deref() ?? []);
  let found = false;
  // What no mutation tells, though it changes what a read of the page holds: a list, a table or a
  // panel that scrolled (the window's own scroll is read with the stamp), and what no attribute says
  // of a field (what is typed or set in it, a box ticked, or ticked partly, one the page calls
  // invalid), which at most repaints it: that is looked for with the stamp.
  let scrolls = 0;
  const scrolled = (e: Event) => {
    if (e.target !== document) scrolls++;
    changedAt = performance.now();
  };
  hear(document, 'scroll', scrolled, { passive: true });
  // One that fades in or out is drawn by the compositor, which moves no counter: a read made meanwhile
  // holds it half drawn, and is over once it has come or gone.
  const FADES = ['transitionend', 'animationend', 'transitioncancel', 'animationcancel'];
  for (const type of FADES) hear(document, type, count, { passive: true });
  // The first field that had any of a text since one began to go in, and how many letters of it.
  let into: { el: Element; letters: number } | undefined;
  const goesInto = (el: Element, letters: number) => {
    into ??= { el, letters: 0 };
    if (into.el === el) into.letters += letters;
  };
  // A paste that the page takes itself puts nothing in: it has it whole. Kept from when a text goes in until that is asked.
  let pastes: { el: Element; e: Event }[] | undefined;
  for (const type of ['paste', 'beforeinput'])
    hear(document, type, (e: Event) => {
      const el = e.composedPath()[0];
      const pasted = type === 'paste' || (e as InputEvent).inputType === 'insertFromPaste';
      if (pasted && el instanceof Element) pastes?.push({ el, e });
    });
  hear(document, 'input', (e: Event) => {
    const el = e.composedPath()[0];
    if (!(el instanceof Element)) return;
    const { inputType: how, data } = e as InputEvent;
    const breaks = /^insert(LineBreak|Paragraph)$/.test(how);
    // A value set by a script comes whole, with no word of how.
    goesInto(
      el,
      /^delete/.test(how) ? 0 : data ? Array.from(data).length : breaks ? 1 : Number.POSITIVE_INFINITY,
    );
    fills(el, e);
  });
  /** A field takes what is typed into it: the secret, or another text beside it. */
  function fills(el: EventTarget | undefined, e: Event) {
    if (!(el instanceof Element)) return;
    const got = given.get(el);
    if (holding) given.set(el, { typing: typingNow, all: 'value' in el, told: '' });
    else if (got && (e.isTrusted || (e as InputEvent).inputType === 'insertFromPaste')) got.all = false;
  }
  const UNSAID = [
    'input[type="checkbox" i]:indeterminate',
    ':is(input, select, textarea):user-invalid',
    ':not(:defined)',
  ];
  let fields = '';
  const held = new WeakMap<Element, string>();
  /**
   * How long after the fields were looked at they are looked at again in each frame (ms), so many of them: a value
   * that a script sets is told by no event, and it may be gone again before anybody asks.
   */
  const FIELDS_FOR = 2000;
  const FIELDS_MOST = 300;
  let fieldsHere: Element[] = [];
  let fieldsTo = 0;
  const lookAtField = (e: Element) => {
    const { value, checked } = e as HTMLInputElement;
    const holds = checked ? `${value}\0` : value;
    const was = held.get(e);
    if (was === holds) return;
    held.set(e, holds);
    any++;
    if (was !== undefined && parts.log && ready) {
      pending.add(e);
      later();
    }
    stood?.again(e);
    // A page may write the secret into another field, one it puts in the place of the first among them.
    const says = typedHere.length && !given.has(e) ? lettersOf(value) : '';
    const of = says && typedHere.find((t) => t.letters && says.includes(t.letters));
    if (of) given.set(e, { typing: of.typing, all: false, told: '' });
  };
  const fieldsEachFrame = () => {
    if (performance.now() > fieldsTo) fieldsHere = [];
    for (const e of fieldsHere) if (e.isConnected) lookAtField(e);
    if (fieldsHere.length) requestAnimationFrame(fieldsEachFrame);
  };
  const lookAtFields = () => {
    let now = '';
    const roots: ParentNode[] = [document, ...rootsHere()];
    const all = roots.flatMap((r) => Array.from(r.querySelectorAll('input, textarea, select')));
    for (const e of all) lookAtField(e);
    tellGiven();
    if (parts.log && all.length) {
      if (!fieldsHere.length) requestAnimationFrame(fieldsEachFrame);
      fieldsHere = all.slice(0, FIELDS_MOST);
      fieldsTo = performance.now() + FIELDS_FOR;
    }
    for (const selector of UNSAID) {
      now += ';';
      try {
        for (const r of roots)
          for (const e of Array.from(r.querySelectorAll(selector))) now += `${numberOf(e)},`;
      } catch {
        // A browser without the word for it: the read does not know it there either.
      }
    }
    if (now === fields) return;
    fields = now;
    any++;
  };
  const changedInRoots = (list: MutationRecord[]) => {
    if (!list.length) return;
    count();
    folds(list);
    if (followed.length) watchFor(written(list));
    rootsIn(list);
    if (parts.log && ready) logged(list);
  };
  const inRoots = new MutationObserver(changedInRoots);
  const rootOf = (el: Element) => {
    const r = rootIn(el);
    if (!r) return;
    if (!rooted.has(r)) {
      rooted.add(r);
      allRoots.push(new WeakRef(r));
      inRoots.observe(r, every);
      r.addEventListener('scroll', scrolled, { capture: true, passive: true });
      for (const type of FADES) r.addEventListener(type, count, { capture: true, passive: true });
      // Out here nobody is told which field in it an event is of.
      if (r.mode === 'closed') r.addEventListener('input', (e) => fills(e.composedPath()[0], e), true);
      found = true;
      stood?.again(el);
    }
    for (const e of Array.from(r.querySelectorAll('*'))) rootOf(e);
  };
  /** The element that has the focus, in whichever root. */
  const inFocus = (): Element | null => {
    let el = document.activeElement;
    for (let inner = el; inner; inner = rootIn(inner)?.activeElement ?? null) el = inner;
    return el;
  };
  const rootsUnder = (n: Node) => {
    if (n.nodeType !== 1) return;
    rootOf(n as Element);
    for (const e of Array.from((n as Element).querySelectorAll('*'))) rootOf(e);
  };
  function rootsIn(list: MutationRecord[]) {
    for (const m of list) if (m.type === 'childList') for (const n of Array.from(m.addedNodes)) rootsUnder(n);
  }
  const mo = new MutationObserver((list) => {
    rootsIn(list);
    changed(list);
  });
  mo.observe(document, every);
  if (document.documentElement) rootsUnder(document.documentElement);
  /** Changes made in this very task are counted before anything is answered. */
  const upToDate = () => {
    changedInRoots(inRoots.takeRecords());
    const list = mo.takeRecords();
    rootsIn(list);
    changed(list);
  };
  // Another world (the selector engine's) asks with one event and is answered with another: both
  // on the document, under names of this process's, which the page cannot know.
  hear(document, cfg.ask, () => {
    upToDate();
    document.dispatchEvent(new ProgressEvent(cfg.answer, { loaded: any, total: tree }));
  });

  // ---- what turns by itself (`turning.ts`) ----
  /** What moves or hides an element alone, and nothing that stands beside it. */
  const ALONE =
    /^(transform|translate|rotate|scale|perspective|offset|opacity|visibility|clip|filter|backdrop|mask|background|fill|stroke|outline|inset|top$|right$|bottom$|left$|zIndex|boxShadow|textShadow|border.*(Color|Radius)|.*[cC]olor$)/;
  /** What a keyframe says beside what it draws. */
  const OF_KEYFRAME = ['offset', 'computedOffset', 'easing', 'composite'];
  /** So many are told; the page may have moved anything where there are more. */
  const TURNING = 300;
  /** What takes an element round, or an easing that goes beyond its end and back: not one way on a leg. */
  const goesRound = (says: string) => /rotate|matrix|skew|var\(/.test(says);
  const goesBeyond = (easing: string) =>
    /^linear\(/.test(easing) ||
    (/^cubic-bezier\((.+)\)$/.exec(easing)?.[1] ?? '')
      .split(',')
      .some((n, i) => i % 2 === 1 && (Number(n) < 0 || Number(n) > 1));
  /** The page's `@keyframes`, by name, and those of them that set a property of its own; looked for again once there are more rules or fewer. */
  let keyframes = { rules: -1, all: new Set<string>(), own: new Set<string>() };
  /**
   * Whether the `@keyframes` of a name set a property of the page's own (`--x`): an effect leaves that out of what
   * it says it draws, and whatever reads the property moves by it. Undefined where they stand in a sheet from
   * elsewhere, which the browser lets nobody read.
   */
  const setsOwnProperty = (name: string): boolean | undefined => {
    const rulesOf = (of: { cssRules: CSSRuleList } | null | undefined): CSSRule[] => {
      try {
        return Array.from(of?.cssRules ?? []);
      } catch {
        return [];
      }
    };
    const top = [document, ...rootsHere()]
      .flatMap((r) => [...Array.from(r.styleSheets), ...Array.from(r.adoptedStyleSheets ?? [])])
      .flatMap(rulesOf);
    if (top.length !== keyframes.rules) {
      const [all, own] = [new Set<string>(), new Set<string>()];
      const look = (rule: CSSRule): void => {
        if (rule instanceof CSSKeyframesRule) {
          all.add(rule.name);
          const sets = rulesOf(rule).flatMap((k) => Array.from((k as CSSKeyframeRule).style));
          if (sets.some((property) => property.startsWith('--'))) own.add(rule.name);
        } else if (rule instanceof CSSImportRule) rulesOf(rule.styleSheet).forEach(look);
        else if (rule instanceof CSSGroupingRule) rulesOf(rule).forEach(look);
      };
      top.forEach(look);
      keyframes = { rules: top.length, all, own };
    }
    return keyframes.own.has(name) || (keyframes.all.has(name) ? false : undefined);
  };
  /**
   * Of `@keyframes` that nobody can read, by name: the element they are followed on, what the properties of the
   * page's own were there, how each part of its way from one keyframe to the next began and ended, and whether
   * these change on it.
   */
  const unread = new Map<string, { on: WeakRef<Element>; was: string; ends: Set<number>; sets?: boolean }>();
  /**
   * Whether these may set such a property, asked of an element they move as it is now: they do where one changed,
   * and do not where each stayed on all of the way.
   */
  const maySetOwn = (el: Element, name: string, stops: number[], progress: number | null): boolean => {
    let u = unread.get(name);
    if (u?.sets !== undefined) return u.sets;
    if (progress === null || (u?.on.deref()?.isConnected && u.on.deref() !== el)) return true;
    const own: string[] = [];
    for (const [property, value] of (el as HTMLElement).computedStyleMap?.() ?? [])
      if (property.startsWith('--')) own.push(`${property}:${value}`);
    const now = own.join();
    if (u?.on.deref() !== el)
      unread.set(name, (u = { on: new WeakRef(el), was: now, ends: new Set<number>() }));
    if (now !== u.was) return (u.sets = true);
    // A value that is put in place at once is so in the middle, wherever an easing has that.
    const i = stops.filter((at) => at <= progress).length;
    const [from, to] = [stops[i - 1] ?? 0, stops[i] ?? 1];
    const part = (progress - from) / (to - from || 1);
    if (part < 0.25 || part >= 0.75) u.ends.add(2 * i + Number(part >= 0.75));
    if (u.ends.size >= 2 * Math.max(1, stops.length - 1)) u.sets = false;
    return u.sets ?? true;
  };
  /** What a keyframe says of an element's size, which pushes what stands round it. */
  const SIZE =
    /^((min|max)?(width|height|inlineSize|blockSize)|padding.*|fontSize|lineHeight|letterSpacing|wordSpacing)$/i;
  /**
   * For each animation's effect: where its keyframes stand, whether it moves its element alone, or changes its
   * size and nothing else, whether it goes one way from each to the next, and whether it sets a property of the
   * page's own (`setsOwnProperty`).
   */
  const framed = new WeakMap<
    AnimationEffect,
    { stops: number[]; alone: boolean; grows: boolean; oneWay: boolean; own: boolean | undefined }
  >();
  const framesOf = (effect: KeyframeEffect, name: string | undefined) => {
    let f = framed.get(effect);
    if (!f) {
      const frames = effect.getKeyframes();
      const drawn = frames.flatMap((k) => Object.keys(k).filter((p) => !OF_KEYFRAME.includes(p)));
      const easings = [effect.getTiming().easing ?? 'linear', ...frames.map((k) => k.easing)];
      f = {
        stops: frames.map((k) => k.computedOffset),
        // One that says nothing of what it draws sets a property of the page's own.
        alone: drawn.length > 0 && drawn.every((p) => ALONE.test(p)),
        grows: drawn.length > 0 && drawn.every((p) => ALONE.test(p) || SIZE.test(p)),
        oneWay:
          !easings.some(goesBeyond) &&
          !drawn.some((p) => /^(rotate|offset)/.test(p)) &&
          !frames.some((k) => goesRound(String(k.transform ?? ''))),
        own: name ? setsOwnProperty(name) : false,
      };
      framed.set(effect, f);
    }
    return f;
  };
  /**
   * What an element that changes its size moves at most: the nearest thing round it whose own size and place are
   * none of its doing, so nothing beside that moves (a bar in its track, dots in a line of a fixed height). None
   * where that is not told, by a style that lets something round it take its size or its place from what it holds.
   */
  const pushedIn = (el: Element): Element | undefined => {
    if (getComputedStyle(el).float !== 'none') return undefined;
    let held: Element | undefined;
    const upOf = (e: Element) => e.parentElement ?? (e.getRootNode() as ShadowRoot).host;
    for (let at: Element | undefined = upOf(el); at; at = upOf(at)) {
      const { position, display, float } = getComputedStyle(at);
      // One out of the flow moves nothing round it, whatever its size.
      if (/^(absolute|fixed)$/.test(position)) return held ?? at;
      if (float !== 'none' || (held && !/^(block|flow-root|list-item)$/.test(display))) return undefined;
      const said = (at as HTMLElement).computedStyleMap?.();
      if (!held && /^(block|flow-root|list-item|flex|grid)$/.test(display))
        if ((said?.get('height') as CSSUnitValue | undefined)?.unit === 'px') held = at;
      if (held && /content/.test(String(said?.get('width')))) return undefined;
      if (at === document.body) return held;
    }
    return undefined;
  };
  /** What a style writes in front of an element, or behind it. */
  const writtenBy = (el: Element, pseudo: string): string =>
    (getComputedStyle(el, pseudo).content.match(/"(?:[^"\\]|\\.)*"/g) ?? [])
      .map((text) => text.slice(1, -1).replace(/\\(.)/g, '$1'))
      .join('');
  /** What is drawn in something: its words in a row and each by itself, and what its fields hold in a row with those round it. */
  type Drawn = Pick<Turning, 'says' | 'fields' | 'beside'>;
  const FIELDS = 'input, textarea, select';
  /** What a field shows; nothing of one that shows dots, or none. */
  const shownBy = (e: Element): string => {
    const { value, type } = e as HTMLInputElement;
    if (typeof value !== 'string' || /^(password|hidden)$/.test(type)) return '';
    return dotsBy(getComputedStyle(e)) ? '' : value;
  };
  /** What the fields of an element hold, among the nearest of those before and after it. */
  const fieldsRound = (mine: Element[]): Turning['fields'] => {
    if (!mine.length) return undefined;
    const all = Array.from((mine[0].getRootNode() as Document | ShadowRoot).querySelectorAll(FIELDS));
    const [first, last] = [all.indexOf(mine[0]), all.indexOf(mine[mine.length - 1])];
    if (all.length < 2 || first < 0) return undefined;
    const told = (of: Element[]) => of.map((e) => (secretEls.has(e) || isSecret(e) ? '' : shownBy(e)));
    const before = told(all.slice(Math.max(0, first - 12), first));
    const own = told(mine);
    return {
      texts: [...before, ...own, ...told(last < 0 ? [] : all.slice(last + 1, last + 13))],
      from: before.length,
      to: before.length + own.length,
    };
  };
  /** An element's as it was last looked through, which stands until something is written. */
  const drawnThen = new WeakMap<Element, { any: number; drawn: Drawn | undefined }>();
  /**
   * What is drawn in an element: the words in it as the page wrote them, and as a style draws them where that
   * is in other letters, those a style writes among them, what stands in a component's own part and in its
   * slots, and what its fields and pictures say. None where that is not told: a frame, a field that holds a
   * secret, or more than is asked for.
   */
  const drawnIn = (el: Element): Drawn | undefined => {
    const then = drawnThen.get(el);
    if (then?.any === any) return then.drawn;
    const words: string[] = [];
    const styled: string[] = [];
    const said: string[] = [];
    const own: Element[] = [];
    let many = 0;
    let letters = 0;
    const word = (text: string, transform: string) => {
      if (!text) return;
      letters += text.length;
      words.push(text);
      styled.push(styledLetters(text, transform));
    };
    /** Whether all of it could be told. */
    const look = (n: Node, transform: string): boolean => {
      if (n.nodeType === 3) word((n as Text).data, transform);
      if (n.nodeType !== 1) return true;
      const e = n as Element;
      if (/^(script|style|template|noscript)$/.test(e.localName)) return true;
      if (++many > 500 || letters > 2000 || /^(iframe|frame|object|embed)$/.test(e.localName)) return false;
      const by = getComputedStyle(e).textTransform;
      for (const name of ['placeholder', 'alt', 'label']) {
        const text = e.getAttribute(name);
        if (text) said.push(text, styledLetters(text, by));
      }
      if (e.matches(FIELDS)) {
        const value = shownBy(e);
        if (value && (secretEls.has(e) || isSecret(e))) return false;
        own.push(e);
        if (value) said.push(value, styledLetters(value, by));
        if (e.localName !== 'select') return true;
      }
      const filled = e instanceof HTMLSlotElement ? e.assignedNodes() : [];
      const inside = filled.length ? filled : Array.from((rootIn(e) ?? e).childNodes);
      word(writtenBy(e, '::marker') + writtenBy(e, '::before'), by);
      const told = inside.every((k) => look(k, by));
      word(writtenBy(e, '::after'), by);
      return told;
    };
    const told = look(el, '');
    const says = [words.join('')];
    if (words.length > 1) says.push(words.join(' '));
    if (styled.some((text, i) => text !== words[i])) says.push(styled.join(''), styled.join(' '));
    says.push(...new Set(said));
    const beside =
      says[0].length < 100 ? { beside: wordsRound(el).map((t) => t.join('')) as [string, string] } : {};
    const drawn = told ? { says, fields: fieldsRound(own), ...beside } : undefined;
    drawnThen.set(el, { any, drawn });
    return drawn;
  };
  /** How long what a style moves there takes (ms), by its lists of times. */
  const lasting = (css: CSSStyleDeclaration): number => {
    const times = (list: string) =>
      list.split(',').map((t) => Number.parseFloat(t) * (/\dms$/.test(t.trim()) ? 1 : 1000) || 0);
    const longest = (takes: string, waits: string, rounds: string) => {
      const [delays, many] = [times(waits), rounds.split(',').map(Number.parseFloat)];
      return Math.max(
        ...times(takes).map(
          (ms, i) => ms && ms * (many[i % many.length] || Infinity) + delays[i % delays.length]!,
        ),
      );
    };
    return Math.max(
      longest(css.transitionDuration, css.transitionDelay, '1'),
      longest(css.animationDuration, css.animationDelay, css.animationIterationCount),
    );
  };
  /** A frame or two until the browser begins such a move (ms). */
  const BEGINS = 50;
  /**
   * Whether an accordion opens or shuts now: the browser lists no move of what stands in it
   * (`::details-content`), nor tells its end, so it may have moved anything for as long as its style says.
   */
  const folding = (): boolean => {
    let on = false;
    for (const [el, at] of folded) {
      const takes = el.isConnected ? lasting(getComputedStyle(el, '::details-content')) : 0;
      const over = at + takes + BEGINS;
      if (takes && performance.now() < over) {
        on = true;
        changedAt = performance.now();
        continue;
      }
      folded.delete(el);
      if (!takes) continue;
      any++;
      changedAt = Math.max(changedAt, over);
    }
    return on;
  };
  /** A view transition in a document: while it runs the page shows a picture of how it was. */
  const TRANSITION = ':active-view-transition';
  const hasTransitions = CSS.supports(`selector(${TRANSITION})`);
  /** What else no list of a document's animations has, a drawing's own (SVG) and a `<marquee>`: those here since something was last written. */
  let unlistedThen: { any: number; all: Element[] } = { any: -1, all: [] };
  const unlistedHere = (): Element[] => {
    if (unlistedThen.any !== any) {
      const all = [document, ...rootsHere()].flatMap((r) =>
        Array.from(r.querySelectorAll('animate, animateTransform, animateMotion, set, marquee')),
      );
      unlistedThen = { any, all };
    }
    return unlistedThen.all;
  };
  /** What one of these moves, and the leg it is on; nothing where it moves nothing now. */
  const unlisted = (e: Element): (Drawn & { leg: string | number }) | undefined => {
    if (!(e instanceof SVGAnimationElement)) return { leg: performance.now(), ...drawnIn(e) };
    const target = e.targetElement;
    if (!target) return undefined;
    const now = e.getCurrentTime();
    let began: number;
    try {
      began = e.getStartTime();
    } catch {
      // It has not begun, or is over.
      return undefined;
    }
    if (began > now) return undefined;
    // One with no length puts a value in place, once.
    let length = Number.POSITIVE_INFINITY;
    try {
      length = e.getSimpleDuration();
    } catch {}
    const oneWay =
      (e.getAttribute('values') ?? '').split(';').length < 3 &&
      e.localName !== 'animateMotion' &&
      e.getAttribute('type') !== 'rotate';
    const pass = length < Number.POSITIVE_INFINITY ? Math.floor((now - began) / length) : 0;
    // A drawing moves nothing around it but by its own size.
    const grows =
      !target.ownerSVGElement && /^(width|height|style|class)$/.test(e.getAttribute('attributeName') ?? '');
    return { leg: `${numberOf(e)}.${began}.${oneWay ? pass : now}`, ...(grows ? {} : drawnIn(target)) };
  };
  /** What is drawn in all that an animation moves, as it stands now; none where that may be anything. */
  const drawnWith = (a: Animation, effect: KeyframeEffect, el: Element): Drawn | undefined => {
    const name = (a as CSSAnimation).animationName;
    const { stops, alone, grows, own } = framesOf(effect, name);
    const { pseudoElement } = effect;
    const sets =
      own ?? ((alone || grows) && maySetOwn(el, name, stops, effect.getComputedTiming().progress ?? null));
    // One out of the flow moves nothing around it, whatever of it changes.
    const flies = /^(absolute|fixed)$/.test(getComputedStyle(el, pseudoElement).position);
    const moved =
      flies || (alone && !sets) ? el : grows && !sets && !pseudoElement ? pushedIn(el) : undefined;
    return moved && (pseudoElement ? { says: [writtenBy(el, pseudoElement)] } : drawnIn(moved));
  };
  /** What scripts moved lately, each seen as it ran: no event of the document says that one of these is over. */
  let ranLately: { t: number; drawn: Drawn }[] = [];
  const RAN = 2000;
  const runs = (a: Animation) => {
    const effect = a.effect as KeyframeEffect | null;
    if (!effect?.target || a instanceof CSSAnimation || a instanceof CSSTransition || ours(effect.target))
      return;
    const t = performance.now();
    ranLately = ranLately.filter((r) => t - r.t < RAN).slice(-200);
    ranLately.push({ t, drawn: drawnWith(a, effect, effect.target) ?? {} });
  };
  const turning = () => {
    const out: Turning[] = [];
    /** Whether so many are told already; the last then says that the page may have moved anything. */
    const add = (leg: string | number, { says, fields, beside }: Drawn): boolean => {
      if (says && !says.some((text) => text.trim())) return false;
      if (out.length === TURNING) {
        out.push({ leg: `${doc}.${performance.now()}` });
        return true;
      }
      out.push({
        leg: `${doc}.${leg}`,
        says,
        ...(fields ? { fields } : {}),
        ...(beside ? { beside } : {}),
      });
      return false;
    };
    if (folding()) add(performance.now(), {});
    for (const e of unlistedHere()) {
      const moves = ours(e) ? undefined : unlisted(e);
      if (moves && add(moves.leg, moves)) return out;
    }
    for (const r of [document, ...rootsHere()]) {
      const transition = hasTransitions && r.querySelector(TRANSITION);
      if (transition && add(performance.now(), {})) return out;
      for (const a of r.getAnimations?.() ?? []) {
        const effect = a.effect as KeyframeEffect | null;
        const el = effect?.target;
        if (!effect || !el || a.playState === 'finished' || ours(el)) continue;
        const { stops, oneWay } = framesOf(effect, (a as CSSAnimation).animationName);
        const { pseudoElement } = effect;
        const { currentIteration, progress } = effect.getComputedTiming();
        const drawn = drawnWith(a, effect, el);
        const stop = stops.filter((at) => at <= (progress ?? -1)).length;
        // One that goes by a scroll, or stands still until a script goes on with it, is where it is.
        const clocked = oneWay && a.playState === 'running' && a.timeline === document.timeline;
        const leg = [
          numberOf(el),
          pseudoElement,
          a.startTime,
          currentIteration,
          stop,
          clocked ? '' : progress,
        ];
        if (add(leg.join('.'), drawn || {})) return out;
      }
    }
    return out;
  };

  // ---- where what no picture may show stands, frame by frame ----
  /** How long a node is looked at after its trail was last asked for (ms). */
  const TRAILED = 1000;
  type Placed = NonNullable<Trail['round']>;
  const trailed = new Map<
    string,
    { node: Node; of: Element | Range; began: number; been: { t: number; at?: Placed }[] }
  >();
  const isAt = (a: Placed | undefined, b: Placed | undefined) =>
    a === b || (!!a && !!b && a.every((n, i) => n === b[i]));
  let trailedTo = 0;
  let trailing = false;
  /** Where each of them stands now, noted where that is another place, or none: it may be put away for a while. */
  const place = () => {
    for (const trail of trailed.values()) {
      const { node, of, been } = trail;
      if (!node.isConnected) continue;
      const { left, top, right, bottom } = of.getBoundingClientRect();
      const at: Placed | undefined =
        left === right && top === bottom ? undefined : [left, top, right, bottom];
      if (been.length && isAt(been[been.length - 1].at, at)) continue;
      been.push({ t: performance.now(), at });
      if (been.length > 200) trail.began = been.splice(0, 100)[99]!.t;
    }
  };
  const eachFrame = () => {
    trailing = performance.now() < trailedTo;
    if (!trailing) return trailed.clear();
    place();
    requestAnimationFrame(eachFrame);
  };

  // ---- log: what appeared, changed or went away ----
  // Labels found from the labels' side: Chromium's element.labels walks the whole document the
  // first time it is read for each element.
  const labelsOf = (e: Element): HTMLLabelElement[] => {
    const r = e.getRootNode() as Document | ShadowRoot;
    const all =
      'getElementsByTagName' in r
        ? (r as Document).getElementsByTagName('label')
        : r.querySelectorAll('label');
    const out: HTMLLabelElement[] = [];
    for (const l of Array.from(all))
      if ((l as HTMLLabelElement).control === e) out.push(l as HTMLLabelElement);
    return out;
  };
  /** So many letters at least are kept of what stands before an element's text, and as many of what comes after it. */
  const LETTERS_ROUND = 80;
  /**
   * The page's words before an element's text and after it, whatever elements they stand in: a value the page
   * cuts into elements, one inside another too, is whole there, and each of them says a part of it. The last of
   * these texts goes on to the end of its word, however long, and so do they together where all of them are one
   * word (a long key in lines of its own): one cut there would keep a part of a secret, and nobody finds that by
   * itself.
   */
  const wordsRound = (el: Element): [before: string[], after: string[]] => {
    const walker = document.createTreeWalker(el.getRootNode(), NodeFilter.SHOW_TEXT);
    /** The texts on one side, the nearest first; `cut` gives of one no more than so many letters and the word there. */
    const said = (next: () => Node | null, cut: (text: string, most: number) => string): string[] => {
      const texts: string[] = [];
      let letters = 0;
      let oneWord = true;
      for (let i = 0, t = next(); t && i < 50 && (letters < LETTERS_ROUND || oneWord); i++, t = next()) {
        if (/^(script|style|template|noscript|textarea)$/.test(t.parentElement?.localName ?? '')) continue;
        const words = (t as Text).data.replace(/\s+/g, ' ');
        const text = cut(words, Math.max(0, LETTERS_ROUND - letters));
        letters += text.length;
        oneWord &&= !words.includes(' ');
        if (text) texts.push(text);
      }
      return texts;
    };
    walker.currentNode = el;
    const before = said(
      () => walker.previousNode(),
      (text, most) =>
        text.length > most ? text.slice(text.lastIndexOf(' ', text.length - most - 1) + 1) : text,
    );
    let last: Node = el;
    while (last.lastChild) last = last.lastChild;
    walker.currentNode = last;
    const after = said(
      () => walker.nextNode(),
      (text, most) => {
        const end = text.indexOf(' ', most);
        return end < 0 ? text : text.slice(0, end);
      },
    );
    return [before.reverse(), after];
  };
  const log: KeptEntry[] = [];
  const elOf = new WeakMap<KeptEntry, Element>();
  const secretEls = new WeakSet<Element>();
  const shown = new WeakMap<Element, string>();
  const ROLE: Record<string, string> = {
    BUTTON: 'button',
    A: 'link',
    INPUT: 'textbox',
    TEXTAREA: 'textbox',
    SELECT: 'combobox',
    H1: 'heading',
    H2: 'heading',
    H3: 'heading',
    H4: 'heading',
    IMG: 'img',
    DIALOG: 'dialog',
  };
  // The same text as src/driver/letters.ts (in-page code cannot import it; a test there checks they match).
  const styledLetters = (text: string, as: string): string => {
    const dot = /disc/.test(as) ? '•' : /circle/.test(as) ? '◦' : /square/.test(as) ? '■' : '';
    if (dot) return text.replace(/\P{M}\p{M}*/gu, dot);
    if (/uppercase/.test(as)) return text.toUpperCase();
    if (/lowercase/.test(as)) return text.toLowerCase();
    if (!/capitalize/.test(as)) return text;
    return text.replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
  };
  /** The dots a style draws in the place of the letters in it (`disc`), as in a password box; else nothing. */
  const dotsBy = (css: CSSStyleDeclaration): string =>
    css.getPropertyValue('-webkit-text-security').replace('none', '');
  /**
   * An element's text where its styles draw other letters than the page wrote, else nothing: styles only, no layout.
   * With it, as the page wrote it, but for what stands there as dots: no mask has to find that.
   */
  const drawnLetters = (el: Element): { drawn: string; written: string } | undefined => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let [drawn, written] = ['', ''];
    let other = false;
    for (let t = w.nextNode(); t && drawn.length < 1000; t = w.nextNode()) {
      const { data } = t as Text;
      if (t.parentElement?.localName === 'textarea') continue;
      const css = data.trim() ? getComputedStyle(t.parentElement ?? el) : undefined;
      const dots = css && dotsBy(css);
      const as = css ? styledLetters(data, dots || css.textTransform) : data;
      other ||= as !== data;
      drawn += as;
      written += dots ? as : data;
    }
    return other ? { drawn, written } : undefined;
  };
  /** The words in an element as the page wrote them, less what a text area began with, which is its value. */
  const wordsOf = (el: Element): string => {
    const areas = el.localName === 'textarea' ? [el] : Array.from(el.getElementsByTagName('textarea'));
    if (!areas.some((area) => area.textContent)) return el.textContent ?? '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let out = '';
    for (let t = w.nextNode(); t; t = w.nextNode())
      if (t.parentElement?.localName !== 'textarea') out += (t as Text).data;
    return out;
  };
  const letters = (text: string): string => text.replace(/[^\p{L}\p{N}]+/gu, '');
  /** What an element read as when it was last noted on show, where its styles draw other letters. */
  const lastDrawn = new WeakMap<Element, { drawn: string; written: string }>();
  const visible = (el: Element) =>
    (el as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility?.({
      visibilityProperty: true,
      opacityProperty: true,
    }) ?? !!(el as HTMLElement).offsetParent;
  /** Note what an element says and shows, where that is another thing than before; `stood`: it did so before anybody looked. */
  const note = (el: Element, stood = false) => {
    if (!(el instanceof HTMLElement) || el.id === 'pb-layer') return;
    const raw =
      'value' in el && typeof (el as HTMLInputElement).value === 'string'
        ? (el as HTMLInputElement).value
        : undefined;
    // textContent, not innerText: no layout is forced for the log.
    const said = (t: string) => cutShort(t.replace(/\s+/g, ' '), 200, 2000);
    const own = wordsOf(el);
    const text = said(worded.has(el) ? `${writtenBy(el, '::before')}${own}${writtenBy(el, '::after')}` : own);
    const name =
      el.getAttribute('aria-label') ||
      (el.getAttribute('aria-labelledby') || '')
        .split(/\s+/)
        .map(
          (id) =>
            ((el.getRootNode() as Document).getElementById?.(id) ?? document.getElementById(id))
              ?.textContent ?? '',
        )
        .join(' ')
        .trim() ||
      labelsOf(el)
        .map((l) => l.innerText)
        .join(' ')
        .trim() ||
      el.getAttribute('placeholder') ||
      el.getAttribute('title') ||
      el.getAttribute('alt') ||
      '';
    if (secrets.length && telling(el, name, secretEls.has(el) ? '' : (raw ?? ''))) {
      late.add(el);
      return;
    }
    const value = raw !== undefined && raw !== '' && (secretEls.has(el) || isSecret(el)) ? '[redacted]' : raw;
    const sig = `${text}|${value ?? ''}`;
    const was = shown.get(el);
    const now = visible(el);
    let drawn = lastDrawn.get(el);
    if (now) {
      const as = drawnLetters(el);
      drawn = as && { drawn: said(as.drawn), written: said(as.written) };
      if (drawn) lastDrawn.set(el, drawn);
      else lastDrawn.delete(el);
    }
    /** Whether it is an entry of the log: most of what is looked at says what it said. */
    const noted = now ? was !== sig : was !== undefined;
    const entry = {
      t: Date.now(),
      el: numberOf(el),
      ...(noted && /\S/.test(text) ? { beside: wordsRound(el) } : {}),
      ...(secrets.length ? { early: true as const } : {}),
      text: drawn?.drawn ?? text,
      ...(drawn ? { written: drawn.written } : {}),
      name,
      role: el.getAttribute('role') ?? ROLE[el.tagName] ?? 'generic',
      ...(value !== undefined ? { value } : {}),
      ...((el as HTMLInputElement).type === 'password' ? { dots: true as const } : {}),
    };
    const add = (x: KeptEntry) => {
      elOf.set(x, el);
      log[log.length] = x;
    };
    if (stood && was === undefined) {
      if (now) shown.set(el, sig);
      return;
    }
    if (now && was === undefined) add({ ...entry, kind: 'appear' });
    else if (now && was !== sig) {
      // Typing changes a field once per key: typing on into the same field within a second is one
      // entry (the latest), so a typed word is not twenty entries, the cap lasts, and nothing is kept of
      // how a secret begins that only a later line tells of. What else changed meanwhile stands between
      // (a count beside the field), so its last entry is looked for. A field may write signs of its own
      // round the letters (`12/__`). A value that does not carry on from the last one (cleared, set to
      // something else) is its own entry.
      let at = log.length - 1;
      if (entry.value === undefined || entry.value === '[redacted]') at = -1;
      while (at >= 0 && entry.t - log[at].t < 1000 && elOf.get(log[at]) !== el) at--;
      const last = log[at];
      if (
        last?.kind === 'change' &&
        entry.t - last.t < 1000 &&
        last.value !== undefined &&
        (entry.value!.startsWith(last.value) ||
          letters(entry.value!).startsWith(letters(last.value) || ' ')) &&
        entry.text === last.text
      )
        log.splice(at, 1);
      add({ ...entry, kind: 'change' });
    } else if (!now && was !== undefined) add({ ...entry, kind: 'hide' });
    if (now) shown.set(el, sig);
    else shown.delete(el);
    if (log.length > 2000) log.splice(0, log.length - 2000);
  };
  const doc = `${performance.timeOrigin}.${Math.random()}`;
  // When each frame's element was on show (`onshow.ts`): looked at with every change of the page and at
  // each read, while a secret is typed too, since it holds no text.
  const onShow = new WeakMap<Element, boolean>();
  const noteFrames = () => {
    if (!window.length) return;
    for (const tag of ['iframe', 'frame', 'object', 'embed'])
      for (const el of Array.from(document.getElementsByTagName(tag))) {
        const on = visible(el);
        if (onShow.get(el) === on) continue;
        onShow.set(el, on);
        send({ kind: 'turn', doc, el: numberOf(el), t: Date.now(), on });
      }
  };
  let told = 0;
  const keptFrom = (from: number) =>
    log.filter((e) => e.t >= from).map((e) => ({ ...e, gone: goneAt(elOf.get(e)) }));
  // A document that goes (a page or a frame that goes on, a frame taken out) sends its log up as it
  // leaves, and what it notes until it is gone at once. One that stays after all (a download) sends no
  // more after a while.
  let leaving = false;
  let sent = 0;
  let stoodSent = 0;
  const sendLog = () => {
    // What the page made of a secret typed into a field is told first: the log is masked by it.
    lookAtFields();
    const t = Date.now();
    const page = stood?.told(stoodSent, stoodSent > 0);
    if (page?.states.length) send({ kind: 'stood', t, page });
    stoodSent = t;
    const entries = keptFrom(sent);
    if (!entries.length) return;
    send({ kind: 'left', doc, from: sent, t: Date.now(), entries });
    sent = entries[entries.length - 1].t;
  };
  const leave = () => {
    upToDate();
    if (queued) flush();
    if (!leaving) setTimeout(() => (leaving = false), 10_000);
    leaving = true;
    sendLog();
  };
  const sweep = (root: Element) => {
    note(root);
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length && i < 100; i++) note(all[i]);
  };
  let pending = new Set<Element>();
  let queued = false;
  const flush = () => {
    queued = false;
    noteFrames();
    if (holding) return;
    // At most 200 changed elements per batch: the log stays cheap on big pages.
    const els = [...pending].slice(0, 200);
    pending = new Set();
    for (const el of els) {
      sweep(el);
      // An element's text changed: its ancestors' text did too (a Text element around it).
      for (let p = el.parentElement, n = 0; p && n < 3; p = p.parentElement, n++) note(p);
    }
    if (leaving) sendLog();
  };
  const later = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(flush);
  };
  // The attributes that can show, hide or change what an element holds.
  const LOGGED = new Set(['style', 'class', 'hidden', 'open', 'aria-hidden', 'value', 'disabled']);
  /** Those a style makes words of (`content: attr(data-key)`): what stands in front of their text and after it is told with it. */
  const worded = new WeakSet<Element>();
  /** What a style may write of an element by an attribute that says something, and of so many elements in one go it is asked. */
  const SAID_BY = /^(?:data-|title$|alt$|href$|aria-label$)/;
  const SAID_MOST = 50;
  /** When an element was taken out of the document, with all it holds. */
  const taken = new WeakMap<Node, number>();
  const goneAt = (el: Element | undefined) =>
    !el || el.isConnected ? undefined : taken.get(el.getRootNode());
  /** Changes of the document or of a shadow root in it: how the page stood, and what appeared, changed or went. */
  const logged = (list: MutationRecord[]) => {
    stood?.changed(list);
    logChanges(list);
  };
  const logChanges = (list: MutationRecord[]) => {
    let asked = 0;
    for (const m of list) {
      for (const n of m.removedNodes) taken.set(n, Date.now());
      const el = m.target.nodeType === 1 ? (m.target as Element) : m.target.parentElement;
      if (m.type === 'attributes' && !LOGGED.has(m.attributeName ?? '')) {
        if (!el || !SAID_BY.test(m.attributeName ?? '')) continue;
        if (!worded.has(el)) {
          if (++asked > SAID_MOST || !(writtenBy(el, '::before') || writtenBy(el, '::after'))) continue;
          worded.add(el);
        }
      }
      if (el) pending.add(el);
      for (const n of m.addedNodes) if (n.nodeType === 1) pending.add(n as Element);
    }
    if (pending.size) later();
  };
  const sweepAll = () => {
    stood ??= stoodKeeper(
      doc,
      cfg.stood,
      numberOf,
      (el) => secretEls.has(el) || isSecret(el),
      styledLetters,
      rootsHere,
      rootIn,
      runs,
    );
    stood.goes();
    if (!document.body) return;
    noteFrames();
    sweep(document.body);
  };
  hear(document, 'DOMContentLoaded', () => {
    ready = true;
    if (parts.log) sweepAll();
  });
  const startLog = () => {
    if (window !== window.top) send({ kind: 'frame', doc });
    if (ready) sweepAll();
    // What no mutation tells: something faded in, or a frame's own window came on show or went.
    const redrawn = (e: Event) => {
      const el = e.target === window ? document.body : e.target;
      if (el instanceof Element) {
        pending.add(el);
        stood?.shown(el);
      }
      later();
    };
    for (const type of ['transitionend', 'animationend']) hear(document, type, redrawn, { passive: true });
    hear(window, 'resize', redrawn, { passive: true });
    for (const type of ['focusin', 'focusout', 'change'])
      hear(document, type, (e: Event) => {
        const el = e.composedPath()[0];
        // What it says is known once the event has gone its way, and so is what else it changed: one of
        // several that is chosen lets go of the one before.
        if (el instanceof Element)
          queueMicrotask(() => {
            stood?.again(el);
            lookAtFields();
          });
      });
    // A popover opens with nothing written on it: it shows once the event has gone its way.
    hear(document, 'beforetoggle', (e: Event) => {
      const el = e.target;
      if (el instanceof Element) setTimeout(() => stood?.shown(el), 0);
    });
    // What a rule shows by where the mouse is or by the address, and what a sheet that came styles.
    const anywhere = () => document.documentElement && stood?.shown(document.documentElement);
    hear(document, 'mouseover', anywhere, { passive: true });
    hear(window, 'hashchange', anywhere, { passive: true });
    hear(document, 'load', (e: Event) => {
      if (e.target instanceof HTMLLinkElement) anywhere();
    });
    for (const type of ['beforeunload', 'pagehide']) hear(window, type, leave);
    hear(document, 'input', (e: Event) => {
      if (e.target instanceof Element) {
        pending.add(e.target);
        // What a secret is typed into is a secret field from then on, whatever it keeps of it.
        if (holding && 'value' in e.target) secretEls.add(e.target);
        stood?.again(e.target);
      }
      later();
    });
  };

  // ---- input: the person's trusted input and summarised page changes, sent up at once ----
  const nameOf = (el: Element | null) => {
    if (!el || el.nodeType !== 1) return '';
    const labels = (el as HTMLInputElement).labels;
    const label =
      el.getAttribute('aria-label') ||
      (labels?.[0] && wordsOf(labels[0])) ||
      el.getAttribute('placeholder') ||
      el.getAttribute('name') ||
      (holding || telling(el) ? '' : wordsOf(el).trim());
    const role = el.getAttribute('role') || el.tagName.toLowerCase();
    return role + (label ? ` "${cutShort(String(label), 60)}"` : '') + (el.id ? ` #${el.id}` : '');
  };
  let added = 0;
  let removed = 0;
  let attrs = 0;
  let where = new Set<string>();
  let summaryTimer: ReturnType<typeof setTimeout> | undefined;
  const sendSummary = () => {
    summaryTimer = undefined;
    if (added || removed || attrs)
      send({ kind: 'dom', sub: 'mutation', added, removed, attrs, where: [...where].slice(0, 5) });
    added = removed = attrs = 0;
    where = new Set();
  };
  // The attributes a summary counts: the ones that change what a person can see or do.
  const SUMMED = new Set(['class', 'hidden', 'aria-expanded', 'aria-busy', 'disabled', 'open']);
  const summarise = (list: MutationRecord[]) => {
    let counted = false;
    for (const m of list) {
      if (m.type === 'characterData') continue;
      const attr = m.type === 'attributes' ? (m.attributeName ?? '') : '';
      if (m.type === 'attributes' && !SUMMED.has(attr)) continue;
      const el = m.target.nodeType === 1 ? (m.target as Element) : m.target.parentElement;
      if (ours(el)) continue;
      counted = true;
      added += m.addedNodes.length;
      removed += m.removedNodes.length;
      if (attr) attrs++;
      if (el && where.size < 5) where.add(nameOf(el));
    }
    if (counted && !summaryTimer) summaryTimer = setTimeout(sendSummary, 250);
  };
  const startInput = () => {
    for (const t of ['click', 'dblclick', 'contextmenu', 'change', 'submit', 'focusin'])
      hear(window, t, (e: Event) => {
        const el = e.target as Element;
        if (!e.isTrusted || ours(el)) return;
        const row: Record<string, unknown> = {
          kind: 'input',
          sub: t === 'focusin' ? 'focus' : t,
          target: nameOf(el),
        };
        if ('clientX' in e && t !== 'change' && t !== 'submit') {
          row.x = Math.round((e as MouseEvent).clientX);
          row.y = Math.round((e as MouseEvent).clientY);
        }
        if (t === 'change' && 'value' in el)
          row.value = isSecret(el)
            ? '[redacted]'
            : cutShort(String((el as HTMLInputElement).value), 200, 2000);
        send(row);
      });
    let typed: { target: Element; n: number; timer?: ReturnType<typeof setTimeout> } | null = null;
    hear(window, 'keydown', (e: KeyboardEvent) => {
      if (!e.isTrusted || ours(e.target as Element)) return;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Typing is summarised: one row when the person stops (or moves on).
        if (!typed) typed = { target: e.target as Element, n: 0 };
        const now = typed;
        now.n++;
        clearTimeout(now.timer);
        now.timer = setTimeout(() => {
          send({ kind: 'input', sub: 'type', target: nameOf(now.target), chars: now.n });
          typed = null;
        }, 400);
        return;
      }
      const mods = ['Control', 'Shift', 'Alt', 'Meta'].filter((m) => e.getModifierState(m));
      send({
        kind: 'input',
        sub: 'key',
        key: [...mods, e.key].join('+'),
        target: nameOf(e.target as Element),
      });
    });
    // The input track: the pointer's path with its times, as trusted input of any kind
    // (PlayBlocks', plain Playwright's, a person's): moves sampled at most 20 a second and sent in
    // batches, presses, releases and the wheel at once. Points go up as "ms before they were
    // sent": this world's clock is never trusted.
    let path: [number, number, number][] = [];
    let pathTimer: ReturnType<typeof setTimeout> | undefined;
    let lastMove = 0;
    const sendPath = () => {
      pathTimer = undefined;
      const now = Date.now();
      if (path.length) send({ kind: 'input', sub: 'path', pts: path.map(([pt, x, y]) => [now - pt, x, y]) });
      path = [];
    };
    hear(window, 'pointermove', (e: PointerEvent) => {
      if (!e.isTrusted) return;
      const t = Date.now();
      if (t - lastMove < 50) return;
      lastMove = t;
      path.push([t, Math.round(e.clientX), Math.round(e.clientY)]);
      if (!pathTimer) pathTimer = setTimeout(sendPath, 250);
    });
    for (const t of ['pointerdown', 'pointerup'])
      hear(window, t, (e: PointerEvent) => {
        if (!e.isTrusted || ours(e.target as Element)) return;
        sendPath();
        send({
          kind: 'input',
          sub: t === 'pointerdown' ? 'down' : 'up',
          x: Math.round(e.clientX),
          y: Math.round(e.clientY),
          button: e.button,
        });
      });
    hear(
      window,
      'wheel',
      (e: WheelEvent) => {
        if (!e.isTrusted) return;
        send({
          kind: 'input',
          sub: 'wheel',
          x: Math.round(e.clientX),
          y: Math.round(e.clientY),
          dx: Math.round(e.deltaX),
          dy: Math.round(e.deltaY),
        });
      },
      { passive: true },
    );
  };

  // ---- perf: slow frames, layout shifts and slow interactions ----
  const ring: object[] = [];
  const startPerf = () => {
    const keep = (e: object) => {
      ring.push(e);
      if (ring.length > 200) ring.shift();
    };
    const at = (e: PerformanceEntry) => Date.now() - (performance.now() - e.startTime);
    const tagOf = (n: Node | null | undefined) =>
      n && n.nodeType === 1
        ? (n as Element).tagName.toLowerCase() + ((n as Element).id ? `#${(n as Element).id}` : '')
        : '';
    const on = (type: string, fn: (e: never) => void, o: object = {}) => {
      try {
        new PerformanceObserver((l) => l.getEntries().forEach(fn as (e: PerformanceEntry) => void)).observe({
          type,
          buffered: true,
          ...o,
        });
      } catch {}
    };
    interface Script {
      sourceURL?: string;
      name: string;
      sourceFunctionName?: string;
      duration: number;
      invoker?: string;
    }
    on('long-animation-frame', (e: PerformanceEntry & { blockingDuration?: number; scripts?: Script[] }) =>
      keep({
        kind: 'frame',
        at: at(e),
        ms: Math.round(e.duration),
        blocking: Math.round(e.blockingDuration || 0),
        scripts: (e.scripts || []).slice(0, 3).map((s) => ({
          src: s.sourceURL || s.name,
          fn: s.sourceFunctionName || '',
          ms: Math.round(s.duration),
          invoker: s.invoker || '',
        })),
      }),
    );
    on(
      'layout-shift',
      (e: PerformanceEntry & { hadRecentInput: boolean; value: number; sources?: { node?: Node }[] }) => {
        if (e.hadRecentInput) return;
        keep({
          kind: 'shift',
          at: at(e),
          value: Math.round(e.value * 1000) / 1000,
          sources: (e.sources || []).slice(0, 3).map((s) => tagOf(s.node) || '?'),
        });
      },
    );
    on(
      'event',
      (e: PerformanceEntry & { target?: Node | null }) =>
        keep({
          kind: 'interaction',
          at: at(e),
          ms: Math.round(e.duration),
          name: e.name,
          target: tagOf(e.target),
        }),
      { durationThreshold: 104 },
    );
  };

  const api: ObserverApi = {
    use(want, fields) {
      secretFields = fields;
      if (want.log && !parts.log) {
        parts.log = true;
        startLog();
      }
      if (want.input && !parts.input) {
        parts.input = true;
        startInput();
      }
      if (want.perf && !parts.perf) {
        parts.perf = true;
        startPerf();
      }
      listen();
    },
    at() {
      upToDate();
      lookAtFields();
      const turns = turning();
      const now = `${any}|${scrollX},${scrollY},${scrolls}|${innerWidth}x${innerHeight}|${performance.timeOrigin}`;
      return turns.length ? `${now}\n${JSON.stringify(turns)}` : now;
    },
    roots() {
      upToDate();
      found = false;
      rootsUnder(document.documentElement);
      // What changed in it so far went by unseen.
      if (found) count();
      return found;
    },
    closed(root) {
      if (rooted.has(root) || root.mode !== 'closed') return false;
      upToDate();
      closedRoots.set(root.host, root);
      rootOf(root.host);
      if (parts.log && ready && !holding)
        for (const el of Array.from(root.querySelectorAll('*')).slice(0, 300)) note(el, true);
      count();
      return true;
    },
    log(since) {
      upToDate();
      lookAtFields();
      if (queued) flush();
      noteFrames();
      const from = Math.min(since, told);
      told = Math.max(told, log[log.length - 1]?.t ?? 0);
      return JSON.stringify({ doc, entries: keptFrom(from) });
    },
    stood(since) {
      upToDate();
      lookAtFields();
      return JSON.stringify(stood?.told(since));
    },
    holder(el) {
      return JSON.stringify({ doc, el: numberOf(el) });
    },
    secret(els) {
      for (const e of log)
        if (els.includes(e.el)) {
          const el = elOf.get(e);
          if (el) secretEls.add(el);
          if (e.value !== undefined) e.value = '[redacted]';
        }
    },
    typing(typing, list) {
      upToDate();
      if (queued) flush();
      const said = Array.from(document.querySelectorAll('[aria-label], [placeholder], [title], [alt]'), (e) =>
        ['aria-label', 'placeholder', 'title', 'alt'].map((a) => e.getAttribute(a) ?? '').join(' '),
      ).join(' ');
      const text = `${document.body?.textContent ?? ''} ${said}`;
      const markup = `${document.documentElement?.outerHTML ?? ''} ${text}`;
      const own: number[] = [];
      for (const s of list) {
        const secret = s.text.slice(s.from);
        secrets.push({ ...s, typing, own: lettersIn(text, secret) });
        typedHere.push({ typing, letters: lettersOf(secret) });
        followed = followed.filter((f) => f.secret !== secret);
        followed.push({ typing, secret, seen: new Map() });
        own.push(lettersIn(markup, secret));
      }
      const el = inFocus();
      const value = el && heldBy(el);
      before =
        el && value && !typedHere.some((t) => t.letters && lettersOf(value).includes(t.letters))
          ? { el, value }
          : undefined;
      holding = true;
      stood?.holds();
      typingNow = typing;
      return JSON.stringify(own);
    },
    typed() {
      upToDate();
      holding = false;
      lookAtFields();
      // What came and went between two letters is not looked at: it is gone.
      pending = new Set([...pending].filter((el) => el.isConnected || shown.has(el)));
      flush();
      stood?.goes();
    },
    answered() {
      upToDate();
      secrets = [];
      for (const el of late) pending.add(el);
      late.clear();
      later();
    },
    trail(node, key) {
      let of: Element | Range;
      if (node.nodeType === 1) of = node as Element;
      else {
        of = document.createRange();
        of.selectNodeContents(node);
      }
      const began = performance.now();
      trailed.set(key, { node, of, began, been: [] });
      trailedTo = began + TRAILED;
      place();
      if (!trailing) eachFrame();
    },
    trails(ago) {
      place();
      const now = performance.now();
      if (trailed.size) trailedTo = now + TRAILED;
      const out: Trail[] = [];
      for (const [key, { node, began, been }] of trailed) {
        if (!node.isConnected) continue;
        // The place it stood at then, and each since.
        const since = been.flatMap(({ t, at }, i) =>
          at && (t > now - ago || (been[i + 1]?.t ?? now) > now - ago) ? [at] : [],
        );
        const side = (i: number, of: (...n: number[]) => number) => of(...since.map((at) => at[i]));
        out.push({
          key,
          ago: now - began,
          still: since.every((at) => isAt(at, since[0])),
          ...(since.length
            ? { round: [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)] }
            : {}),
        });
      }
      return JSON.stringify(out);
    },
    changedAgo() {
      upToDate();
      folding();
      return performance.now() - changedAt;
    },
    ran(ago) {
      const since = performance.now() - ago;
      const seen = ranLately.filter((r) => r.t >= since);
      return JSON.stringify(seen.map(({ t, drawn }): Turning => ({ leg: `${doc}.${t}`, ...drawn })));
    },
    begins() {
      into = undefined;
      pastes = [];
    },
    wentIn(letters, value) {
      for (const { el, e } of pastes ?? []) if (e.defaultPrevented) goesInto(el, Number.POSITIVE_INFINITY);
      pastes = undefined;
      if (!into) return undefined;
      const { el } = into;
      const has = letters === null ? (el as HTMLInputElement).value === value : into.letters >= letters;
      return JSON.stringify({ whole: has, gone: !el.isConnected });
    },
    secretFocus(fields) {
      // A frame that had the focus once still names what had it.
      if (window !== window.top && !document.hasFocus()) return undefined;
      const el = inFocus();
      if (!el || !('value' in el || (el as HTMLElement).isContentEditable)) return undefined;
      return isSecretField(el, fields);
    },
    perf() {
      return JSON.stringify(ring);
    },
  };
  Object.defineProperty(g, cfg.name, { value: api, enumerable: false });
  api.use(cfg.parts, cfg.secretFields);
}

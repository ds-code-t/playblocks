// How a page stood, kept in the page by its one observer (`observer.ts`): each element by its own markup
// and what stands in it, from when until when. A state ends as the element changes, or leaves the
// document; put together again for any moment (`past.ts`) they are the page as it was then, which a check
// of the past is asked of. It reads styles, and a place of those alone that a style moves far off or fixes to
// the window.
import type { HoldingStyle, WordsStyle } from '../driver/index.ts';
import type { wroteIn as WroteIn, Writes } from '../snapshot/index.ts';

/** An element as it stood for a while. */
export interface Stood {
  /** The element, by its number; 0 is the document itself. */
  el: number;
  /** From when (ms), and until when it stood so, where that is over. */
  t: number;
  gone?: number;
  /** Its own markup up to the end of its first tag (`<p class="note"`); empty for what has none (a slot). */
  is: string;
  /** What stands in it: a text as markup, an element by its number. */
  has: (string | number)[];
  /** Since when its own markup is so, where only what stands in it is new; its style may have been written later. */
  own?: number;
}

/** How a document stood. */
export interface StoodPage {
  /** The document, by the name its log has. */
  doc: string;
  /** The page's own document, not a frame's. */
  top: boolean;
  /** Every state since then is there; older ones made room. */
  from: number;
  states: Stood[];
}

/** What the markup of an element is written by: the rules every reader of a page has. */
export interface StoodRules {
  /** The attributes the markup leaves out (`DROPPED_ATTRIBUTE`), and those that hold or name an id (`ID_SCOPED`). */
  dropped: string;
  scoped: string;
  /** The inputs whose value is their words (`BUTTON_INPUT`). */
  buttons: string;
  /** PlayBlocks' own marks in the markup, by what each says (`ATTR`), and the one of a shadow root's ids. */
  marks: Record<
    | 'display'
    | 'hidden'
    | 'opacity'
    | 'clipped'
    | 'inkless'
    | 'moved'
    | 'words'
    | 'value'
    | 'secret'
    | 'dots'
    | 'checked'
    | 'modal'
    | 'before'
    | 'after'
    | 'ring'
    | 'waiting'
    | 'field'
    | 'wrote'
    | 'root'
    | 'left'
    | 'words'
    | 'short',
    string
  >;
  scope: string;
  /** What the parts of a frame's document are written as (`FRAMED`): it stands in the markup of the frame's element. */
  framed: Record<string, string>;
  /** Letters drawn smaller than this (px) nobody reads. */
  least: number;
  /** So many letters of a value are kept at most of what is left out (`LEFT_LETTERS`). */
  left: number;
}

/** What the observer of the page asks of its keeper. */
export interface StoodKeeper {
  /** The document changed. */
  changed(list: MutationRecord[]): void;
  /** An element may show, or show no more, with nothing written on it: a style, something faded in. */
  shown(el: Element): void;
  /** What an element says itself changed with nothing written on it: a field typed into, the focus, a root it was given. */
  again(el: Element): void;
  /** Nothing is looked at from now on (a secret is typed), until `goes`. */
  holds(): void;
  /** The page is looked at from here on: all of it now, and what changes. */
  goes(): void;
  /** How the document stood since a moment; `fresh`: only what is new since then. */
  told(since: number, fresh?: boolean): StoodPage;
}

/** Runs in the tab, handed over by its text: nothing outside its body is used. */
export function stoodKeeper(
  doc: string,
  rules: StoodRules,
  numberOf: (el: Element) => number,
  isSecret: (el: Element) => boolean,
  styledLetters: (text: string, transform: string) => string,
  roots: () => ShadowRoot[],
  /** The shadow root of an element, a closed one that was taken up too. */
  rootIn: (el: Element) => ShadowRoot | null,
  /** Told of each animation it sees run. */
  runs: (a: Animation) => void,
  contentWords: (el: Element, content: string) => string | undefined,
  clipsAll: (clip: string, clipPath: string) => boolean,
  /** Whether words drawn so are seen (`src/driver/ink.ts`). */
  inInk: (styles: Iterable<WordsStyle>) => boolean,
  wroteIn: typeof WroteIn,
  /** Whether an element holds what is fixed in it (`src/driver/fixed.ts`). */
  holdsFixed: (style: HoldingStyle) => boolean,
  /** What the markup keeps of an attribute (`attributeKept`). */
  kept: (name: string, value: string, words?: boolean) => string,
): StoodKeeper {
  const DROPPED = new RegExp(rules.dropped, 'i');
  const SCOPED = new RegExp(rules.scoped, 'i');
  const BUTTONS = new RegExp(rules.buttons, 'i');
  const { marks } = rules;
  const LEFT_OUT = new Set(['script', 'style', 'noscript', 'template', 'link', 'meta', 'base']);
  /** Attributes that say something, or draw a shape, and show or hide nothing. */
  const SAYS_ONLY = new Set(
    'value title alt placeholder href src srcset for name content role d points transform viewBox x y x1 x2 y1 y2 cx cy r width height'.split(
      ' ',
    ),
  );
  const FRAMED = window === window.top ? {} : rules.framed;
  /** The most letters and elements the states that are over hold together. */
  const ROOM = 6_000_000;
  /** So many elements are looked at as something changes; more of them a moment later, all at once. */
  const AT_ONCE = 300;

  /** What cuts an element away with all that stands in it, but for what is placed past it. */
  interface Cut {
    /** Whether what is placed `absolute` in it, or `fixed`, stands against something round it, and shows still. */
    absolute: boolean;
    fixed: boolean;
  }
  /** What an element is in: whether what is in it can show, whether its `visibility` hides it, and what cuts it away. */
  interface Around {
    on: boolean;
    unseen: boolean;
    cuts: readonly Cut[];
  }
  interface Kept extends Around {
    el: Element | undefined;
    state: Stood;
    /** The marks that say how it shows. */
    says: string;
    /** What its style said of the letters in it (`lettersBy`) when it last showed: its words are written in those. */
    letters?: string;
  }
  const here = new Map<number, Kept>();
  let over: Stood[] = [];
  let room = 0;
  let from = Date.now();
  let now = from;
  let held = false;

  const SAFE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const safe = (s: string) => (/[&<>"]/.test(s) ? s.replace(/[&<>"]/g, (c) => SAFE[c]!) : s);
  const isElement = (n: Node): n is Element => n.nodeType === 1;
  const keptOf = (el: Element) => here.get(numberOf(el));

  /** The slot that something is given to; that of a closed root it does not say itself. */
  const slotOf = (n: Element | Text): HTMLSlotElement | null => {
    if (n.assignedSlot) return n.assignedSlot;
    const root = n.parentElement && rootIn(n.parentElement);
    if (root?.mode !== 'closed') return null;
    return Array.from(root.querySelectorAll('slot')).find((s) => s.assignedNodes().includes(n)) ?? null;
  };
  /** The element something stands in as a person sees it: its shadow root's host, the slot it is given to. */
  const around = (n: Node): Element | null => {
    const slot = slotOf(n as Element | Text);
    const up = n.parentNode;
    return slot ?? (up && isElement(up) ? up : ((up as ShadowRoot | null)?.host ?? null));
  };

  /** The component whose shadow root something stands in. */
  const hostOf = (n: Node): Element | null => (n.getRootNode() as ShadowRoot).host ?? null;
  /** What a slot is given to show. */
  const assigned = (el: Element): Node[] => (el as HTMLSlotElement).assignedNodes?.() ?? [];
  const OPEN: Around = { on: true, unseen: false, cuts: [] };
  const inside = (el: Element): Around => {
    const up = around(el);
    return (up && keptOf(up)) || OPEN;
  };
  /** So far (px) off its place, what a style draws is off the page. */
  const FAR = -999;
  /** A length of a style (px); 0 for one that is none (`auto`). */
  const px = (v: string): number => Number.parseFloat(v) || 0;
  /** How a style turns and squeezes what it draws, and how far it moves it. */
  const movedBy = ({ transform }: CSSStyleDeclaration): number[] =>
    transform.startsWith('matrix(')
      ? transform.slice(7).split(',').map(Number.parseFloat)
      : [1, 0, 0, 1, 0, 0];
  /** Whether a style leaves nothing of what it draws, nor of what stands in it: cut away, or squeezed to nothing. */
  const cutAway = (css: CSSStyleDeclaration): boolean => {
    const [a, b, c, d] = movedBy(css) as [number, number, number, number];
    return !(a * d - b * c) || /^0(?: |$)/.test(css.scale) || clipsAll(css.clip, css.clipPath);
  };
  /**
   * Whether a box has no room for what it cuts off, a part folded up: `all`, or but for what is `placed` in it, since
   * what stands in it by itself begins below the room its style leaves above.
   */
  const foldedUp = (css: CSSStyleDeclaration): 'all' | 'placed' | undefined => {
    if (css.display === 'inline') return undefined;
    const room = (overflow: string, size: string, before: string, after: string) =>
      overflow === 'visible' || !size.endsWith('px') || px(size) + px(after) > 1
        ? undefined
        : px(before) < 1
          ? 'all'
          : 'placed';
    const down = room(css.overflowY, css.height, css.paddingTop, css.paddingBottom);
    const along = room(css.overflowX, css.width, css.paddingLeft, css.paddingRight);
    return down === 'all' || along === 'all' ? 'all' : (down ?? along);
  };
  /** Whether a style puts the words right on what it draws where nobody sees them: too small, or far out of their box. */
  const wordsAway = (css: CSSStyleDeclaration): boolean =>
    px(css.fontSize) < rules.least || px(css.textIndent) <= FAR;
  /**
   * Whether its style puts what it draws where nobody sees it: squeezed to nothing, cut away, moved off the
   * page or beside the window, or too small to read.
   */
  const putAway = (css: CSSStyleDeclaration): boolean => {
    const [x, y] = movedBy(css).slice(4) as [number, number];
    if (cutAway(css) || wordsAway(css) || x <= FAR || y <= FAR) return true;
    if (foldedUp(css)) return true;
    const [left, top] = [px(css.left), px(css.top)];
    if (css.position === 'absolute') return left <= FAR || top <= FAR;
    if (css.position !== 'fixed') return false;
    return left + px(css.width) <= 0 || top + px(css.height) <= 0 || left >= innerWidth || top >= innerHeight;
  };
  /**
   * Whether a style moves an element where no scroll brings it in: above or left of where the page begins, with
   * all that runs out of it (a row of slides moved along shows the next one), or beside the window it is fixed to.
   */
  const movedOff = (el: Element, css: CSSStyleDeclaration): boolean => {
    const { position } = css;
    const fixed = position === 'fixed';
    const [x, y] = movedBy(css).slice(4) as [number, number];
    const far =
      x <= FAR || y <= FAR || (position === 'absolute' && (px(css.left) <= FAR || px(css.top) <= FAR));
    if (!fixed && !far) return false;
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    if (fixed)
      return (
        width > 1 && height > 1 && (right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight)
      );
    return (
      left + Math.max(width, el.scrollWidth) + scrollX <= 0 ||
      top + Math.max(height, el.scrollHeight) + scrollY <= 0
    );
  };
  /** Those that are out of sight by their size or their place, which what stands beside them may change with nothing told of it. */
  const placedOff = new Set<Element>();
  /** What the page's own two cut off goes to the window; a picture has its size as it comes, and holds nothing. */
  const HOLDS_NOTHING = /^(?:html|body|img|video|canvas|embed|object)$/;
  /** What a style says of the letters in it: their case, and the dots it draws in their place. */
  const lettersBy = (css: CSSStyleDeclaration): string => `${css.textTransform} ${dotsBy(css)}`;
  const dotsBy = (css: CSSStyleDeclaration): string =>
    css.getPropertyValue('-webkit-text-security').replace('none', '');
  /** What cuts an element away, of what cuts away what it stands in and what its own style does. */
  const cutsOn = (el: Element, css: CSSStyleDeclaration, around: readonly Cut[]): readonly Cut[] => {
    const { position } = css;
    const cut = cutAway(css);
    const off = !cut && movedOff(el, css);
    const folded = cut || off || HOLDS_NOTHING.test(el.localName) ? undefined : foldedUp(css);
    if (off || folded) placedOff.add(el);
    else placedOff.delete(el);
    if (!cut && !off && !folded && !around.length) return around;
    const still = around.filter(
      (c) => !(position === 'absolute' && c.absolute) && !(position === 'fixed' && c.fixed),
    );
    const holds = css.display !== 'inline' && holdsFixed(css as unknown as HoldingStyle);
    /** Whether what is placed so in it is placed against something round it. */
    const past = { absolute: !holds && position === 'static', fixed: !holds };
    const cuts: Cut[] = still.map((c) => ({
      absolute: c.absolute && past.absolute,
      fixed: c.fixed && past.fixed,
    }));
    if (cut) cuts.push({ absolute: false, fixed: false });
    else if (off) cuts.push({ absolute: false, fixed: past.fixed });
    else if (folded === 'placed') cuts.push({ absolute: true, fixed: true });
    else if (folded) cuts.push(past);
    return cuts;
  };
  /** The marks of an element that is cut away in what is not, and of one that shows still in what is. */
  const cutMark = (cuts: readonly Cut[], around: readonly Cut[]): string =>
    !cuts.length === !around.length ? '' : ` ${marks.clipped}="${cuts.length ? 1 : 0}"`;
  /** The words its style draws before and after what stands in an element, where they show. */
  const drawn = (el: Element): string => {
    let out = '';
    for (const at of ['before', 'after'] as const) {
      const css = getComputedStyle(el, `::${at}`);
      const { content } = css;
      if (content === 'none' || content === 'normal' || content === '""') continue;
      if (css.display === 'none' || css.visibility !== 'visible' || Number(css.opacity) === 0) continue;
      const words = contentWords(el, content);
      if (words?.trim() && !putAway(css) && inInk(stylesRound(el, css)))
        out += ` ${marks[at]}="${safe(styledLetters(words, lettersBy(css)))}"`;
    }
    return out;
  };
  /** A computed style, whose properties are read by their names in a style sheet: its type does not say those. */
  const styleOf = (css: CSSStyleDeclaration) => css as unknown as WordsStyle;
  /** What words are drawn with, by the style of what they are right on, then by those of what that stands in. */
  function* stylesRound(el: Element, drawnBy?: CSSStyleDeclaration): Generator<WordsStyle> {
    if (drawnBy) yield styleOf(drawnBy);
    for (let e: Element | null = el; e; e = around(e)) yield styleOf(getComputedStyle(e));
  }
  /** That nobody sees the words right on an element, as the reader of the page marks it: in no ink, or put away. */
  const wordsUnseen = (el: Element, css: CSSStyleDeclaration): string => {
    // The words of an <input> that is a button are its value.
    let says = el.localName === 'input' && /^(submit|button|reset)$/.test((el as HTMLInputElement).type);
    for (let n = el.firstChild; n && !says; n = n.nextSibling)
      says = n.nodeType === 3 && /\S/.test((n as Text).data);
    // A drawing's words take their colour as its shapes do.
    if (!says || el.namespaceURI?.endsWith('/svg')) return '';
    if (wordsAway(css)) return ` ${marks.moved}="1"`;
    return inInk(stylesRound(el)) ? '' : ` ${marks.inkless}="words"`;
  };
  /** That a field's placeholder is one nobody sees, as the reader of the page marks it. */
  const unprompted = (el: Element): string => {
    if (!/^(input|textarea)$/.test(el.localName) || !(el as HTMLInputElement).placeholder) return '';
    const css = getComputedStyle(el, '::placeholder');
    const seen = css.visibility === 'visible' && Number(css.opacity) !== 0 && inInk([styleOf(css)]);
    return seen ? '' : ` ${marks.words}=""`;
  };
  /** How an element shows, by the styles, in what it stands in, and what they draw in it. */
  const showing = (
    el: Element,
    { on, unseen, cuts: around }: Around,
  ): Around & Pick<Kept, 'says' | 'letters'> => {
    const up: Around = { on, unseen, cuts: around };
    if (el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true) {
      const css = getComputedStyle(el);
      const cuts = cutsOn(el, css, up.cuts);
      return {
        on: true,
        unseen: false,
        cuts,
        says:
          (up.unseen ? ` ${marks.hidden}="0"` : '') +
          cutMark(cuts, up.cuts) +
          drawn(el) +
          wordsUnseen(el, css) +
          unprompted(el) +
          (/^(input|textarea)$/.test(el.localName) && dotsBy(css) ? ` ${marks.dots}="1"` : ''),
        letters: lettersBy(css),
      };
    }
    if (!up.on) return { ...up, says: '' };
    const style = getComputedStyle(el);
    if (style.display === 'contents')
      return { ...up, says: up.unseen ? '' : drawn(el) + wordsUnseen(el, style), letters: lettersBy(style) };
    if (style.display !== 'none') {
      const instead = style.visibility === 'visible' || Number(style.opacity) === 0 ? '' : drawn(el);
      // Hidden itself, with words its style draws in the place of its own: they are seen, and so is it.
      if (instead) {
        const cuts = cutsOn(el, style, up.cuts);
        const says = `${up.unseen ? ` ${marks.hidden}="0"` : ''}${cutMark(cuts, up.cuts)}${instead} ${marks.moved}="1"`;
        return { on: true, unseen: false, cuts, says };
      }
      if (style.visibility !== 'visible')
        return { ...up, on: true, unseen: true, says: up.unseen ? '' : ` ${marks.hidden}="1"` };
      if (Number(style.opacity) === 0) return { ...up, on: false, says: ` ${marks.opacity}="0"` };
      // An option of a list, and what a shut disclosure holds: the markup says so already.
      if (/^opt(ion|group)$/.test(el.localName) || el.parentElement?.localName === 'details')
        return { ...up, on: false, says: '' };
    }
    return { ...up, on: false, says: ` ${marks.display}="none"` };
  };

  /** What a field holds and how it is ticked, which no attribute says. */
  const holds = (el: Element): string => {
    const tag = el.localName;
    if (tag === 'option') return (el as HTMLOptionElement).selected ? ' selected=""' : '';
    if (tag === 'dialog') return el.matches(':modal') ? ` ${marks.modal}="1"` : '';
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return '';
    const field = el as HTMLInputElement;
    if (tag === 'input' && /^(checkbox|radio)$/.test(field.type))
      return ` ${marks.checked}="${field.indeterminate ? 'mixed' : field.checked}"`;
    // The words on a button, and a prompt, in the letters its style draws.
    const button = BUTTONS.test(field.type);
    const own = tag === 'select' ? '' : button ? field.value : field.placeholder;
    const css = own ? getComputedStyle(el) : undefined;
    // A prompt is never drawn as dots, though what is typed over it is.
    const inLetters = css ? styledLetters(own, button ? lettersBy(css) : css.textTransform) : own;
    const words = inLetters === own ? '' : ` ${marks.words}="${safe(inLetters)}"`;
    const chosen =
      tag === 'select'
        ? Array.from((el as HTMLSelectElement).selectedOptions, (o) => o.text).join(', ')
        : field.value;
    if (tag === 'select' || !isSecret(el)) return `${words} ${marks.value}="${safe(chosen)}"`;
    return ` ${marks.secret}="1"${chosen ? ` ${marks.value}="******"` : ''}`;
  };
  /** What each attribute's name says of it: left out, kept, or kept with whose id it is. */
  const kinds = new Map<string, 'out' | 'kept' | 'id'>();
  const kindOf = (name: string) => {
    let kind = kinds.get(name);
    // A style is told by what it does; an icon's shape says nothing of what it is.
    if (!kind) {
      kind =
        DROPPED.test(name) || /^(?:style|d|points|transform)$/i.test(name)
          ? 'out'
          : SCOPED.test(name)
            ? 'id'
            : 'kept';
      kinds.set(name, kind);
    }
    return kind;
  };
  const hasFocus = (el: Element): boolean => {
    let at = document.activeElement;
    for (let inner = at; inner && at !== el; inner = rootIn(inner)?.activeElement ?? null) at = inner;
    return at === el && el !== document.body;
  };
  /** PlayBlocks' own, which no page wrote. */
  const ours = (el: Element): boolean => el.id === 'pb-layer' || el.hasAttribute('data-pb-overlay');
  /** Whether nothing shows an element where it stands: no slot of its component takes it, or it is a slot's own and that is given something. */
  const hasNoPlace = (el: Element): boolean => {
    const up = el.parentElement;
    return !slotOf(el) && !!up && (!!rootIn(up) || (up.localName === 'slot' && !!assigned(up).length));
  };
  /** Whether the markup leaves an element out, by itself or with what it stands in. */
  const isLeftOut = (el: Element): boolean => {
    for (let at: Element | null = el; at; at = around(at))
      if (LEFT_OUT.has(at.localName) || ours(at) || hasNoPlace(at)) return true;
    return false;
  };
  /** The same of each slot, asked once for all it is given while one element is written. */
  let slotsOut = new Map<Element, boolean>();
  const isSlotOut = (slot: Element): boolean => {
    let out = slotsOut.get(slot);
    if (out === undefined) slotsOut.set(slot, (out = isLeftOut(slot)));
    return out;
  };
  const writes: Writes<Element> = {
    inner: (el) => (el.localName === 'slot' && assigned(el).length ? [] : (rootIn(el) ?? el).children),
    given: (el) => (rootIn(el) ? el.children : undefined),
    words: (el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n as Text).data),
    kind(el) {
      if (ours(el)) return 'none';
      if (el.localName === 'slot') return 'slot';
      const slot = slotOf(el);
      return LEFT_OUT.has(el.localName) || hasNoPlace(el) || (slot && isSlotOut(slot)) ? 'out' : 'kept';
    },
    ref: (el) => `n${numberOf(el)}`,
    said: (el) => [
      el.localName,
      Array.from(el.attributes, ({ name, value }): [string, string] => [name, value]),
    ],
  };
  /** The marks of an element in which the page wrote others than those that stand in it here. */
  const wrote = (el: Element): string => {
    let others = !!rootIn(el);
    for (let c = (rootIn(el) ?? el).firstElementChild; c && !others; c = c.nextElementSibling)
      others = c.localName === 'slot' || LEFT_OUT.has(c.localName);
    if (!others) return '';
    slotsOut = new Map();
    return wroteIn(el, writes, marks, DROPPED, rules.left)
      .map(([mark, value]) => ` ${mark}="${safe(value)}"`)
      .join('');
  };
  /** The components that wait for their definition, whose coming nothing tells of. */
  const waiting = new Set<Element>();
  /** An element's own markup, with the marks that say how it shows. */
  const markup = (el: Element, says: string): string => {
    const tag = el.localName;
    if (tag === 'slot') return '';
    let out = `<${FRAMED[tag] ?? tag}`;
    let named = false;
    let cut = '';
    const { attributes } = el;
    for (let i = 0; i < attributes.length; i++) {
      const { name, value } = attributes[i]!;
      const kind = kindOf(name);
      if (kind === 'out' || (tag === 'option' && name === 'selected')) continue;
      named ||= kind === 'id';
      const secret = name === 'value' && value && isSecret(el);
      const words = name === 'value' && BUTTONS.test(el.getAttribute('type') ?? '');
      const is = secret ? '******' : kept(name, value, words);
      out += ` ${name}="${safe(is)}"`;
      if (!secret && is !== value) cut += `${cut && ' '}${name}`;
    }
    if (cut) out += ` ${marks.short}="${cut}"`;
    const root = named ? el.getRootNode() : undefined;
    const host = (root as ShadowRoot | undefined)?.host;
    if (host) out += ` ${rules.scope}="h${numberOf(host)}"`;
    const focus = hasFocus(el) ? ' data-pb-focused="1"' : '';
    const ring = focus && el.matches(':focus-visible') ? ` ${marks.ring}="1"` : '';
    const isComponent = tag.includes('-');
    const waits = isComponent && !el.matches(':defined') ? ` ${marks.waiting}="1"` : '';
    if (waits) waiting.add(el);
    const field = isComponent && el.matches(':is(:enabled, :disabled)') ? ` ${marks.field}="1"` : '';
    return out + says + focus + ring + waits + field + holds(el) + wrote(el);
  };
  /** What stands in an element: as its state says it, and the elements of it. */
  const contents = (el: Element): { has: Stood['has']; kids: Element[] } => {
    const has: Stood['has'] = [];
    const kids: Element[] = [];
    let letters: string | undefined;
    const add = (n: Node) => {
      if (isElement(n)) {
        if (LEFT_OUT.has(n.localName) || ours(n)) return;
        has.push(numberOf(n));
        kids.push(n);
      } else if (n.nodeType === 3) {
        const { data } = n as Text;
        // What a text area began with is its value.
        if (el.localName === 'textarea' && data && isSecret(el)) has.push('******');
        else if (/\S/.test(data)) {
          letters ??= lettersBy(getComputedStyle(el));
          has.push(safe(styledLetters(data, letters)));
        } else has.push(' ');
      }
    };
    const given = el.localName === 'slot' ? assigned(el) : [];
    if (given.length) for (const n of given) add(n);
    else for (let n = (rootIn(el) ?? el).firstChild; n; n = n.nextSibling) add(n);
    return { has, kids };
  };

  /** A state is over; the oldest make room. */
  const ends = (s: Stood) => {
    if (s.t >= now) return;
    s.gone = now;
    over.push(s);
    room += s.is.length + s.has.reduce<number>((n, x) => n + (typeof x === 'string' ? x.length : 8), 40);
    if (room <= ROOM) return;
    let n = 0;
    for (; room > ROOM / 2; n++) {
      const old = over[n]!;
      room -=
        old.is.length + old.has.reduce<number>((k, x) => k + (typeof x === 'string' ? x.length : 8), 40);
      from = Math.max(from, old.gone!);
    }
    over = over.slice(n);
  };
  /** An element left the document, with what stood in it; one that was put elsewhere stands on. */
  const leaves = (k: number) => {
    const kept = here.get(k);
    if (!kept || kept.el?.isConnected) return;
    here.delete(k);
    ends(kept.state);
    for (const x of kept.state.has) if (typeof x === 'number') leaves(x);
  };
  const stands = (
    k: number,
    el: Element | undefined,
    is: string,
    has: Stood['has'],
    how: Around & Partial<Pick<Kept, 'says' | 'letters'>>,
  ) => {
    const kept = here.get(k);
    const was = kept?.state;
    const { on, unseen, cuts, says = '', letters = kept?.letters } = how;
    if (kept && was!.is === is && was!.has.length === has.length && has.every((x, i) => x === was!.has[i]))
      return Object.assign(kept, { on, unseen, cuts, says, letters });
    if (was) ends(was);
    const own = was?.is === is ? { own: was.own ?? was.t } : {};
    const next = { el, state: { el: k, t: now, is, has, ...own }, on, unseen, cuts, says, letters };
    here.set(k, next);
    return next;
  };
  /** Write an element as it stands now, and what came into it; `whole`: everything in it again. */
  const write = (el: Element, up: Around, whole = false): void => {
    const how = showing(el, up);
    const { has, kids } = contents(el);
    const kept = stands(numberOf(el), el, markup(el, how.says), has, how);
    for (const n of kids) if (whole || !keptOf(n)) write(n, kept, whole);
  };
  /** Look how an element and all in it show; the number of those looked at, or none where they are too many for now. */
  const look = (k: number, up: Around, most: number): number => {
    const kept = here.get(k);
    if (!kept?.el || most <= 0) return 0;
    const how = showing(kept.el, up);
    // What is in one that shows no more, as before, shows no more either.
    const same = kept.on === how.on && kept.unseen === how.unseen && kept.says === how.says;
    // A style that draws its words in other letters, or as dots, writes nothing on it.
    const other = how.letters !== undefined && how.letters !== kept.letters;
    if (!same || other)
      stands(k, kept.el, markup(kept.el, how.says), other ? contents(kept.el).has : kept.state.has, how);
    kept.cuts = how.cuts;
    let n = 1;
    if (same && !how.on) return n;
    for (const x of here.get(k)!.state.has) {
      if (typeof x !== 'number') continue;
      if (n >= most) return most;
      n += look(x, how, most - n);
    }
    return n;
  };

  const large = new Set<Element>();
  let due: ReturnType<typeof setTimeout> | undefined;
  /** How long the last look at all of them took, and when it was over. */
  let took = 0;
  let looked = Number.NEGATIVE_INFINITY;
  const lookLarge = () => {
    clearTimeout(due);
    due = undefined;
    if (held || !large.size) return;
    const t0 = performance.now();
    now = Date.now();
    for (const el of large) if (el.isConnected) look(numberOf(el), inside(el), Number.POSITIVE_INFINITY);
    large.clear();
    looked = performance.now();
    took = looked - t0;
  };
  /** Look at the large ones soon. A page that moves something large all the time is looked at a twentieth of the time. */
  const lookSoon = (ms: number) => {
    due ??= setTimeout(lookLarge, Math.max(ms, looked + took * 20 - performance.now()));
  };
  const shown = (el: Element) => {
    if (look(numberOf(el), inside(el), AT_ONCE) < AT_ONCE) return;
    large.add(el);
    lookSoon(50);
  };
  /** When those out of sight by their place were looked at last. */
  let lookedOff = 0;
  let offDue: ReturnType<typeof setTimeout> | undefined;
  /** Look whether one that was out of sight by its size or its place has come into it: twenty times a second at most, never left out. */
  const lookOff = () => {
    if (!placedOff.size || offDue !== undefined) return;
    const early = lookedOff + 50 - now;
    if (early > 0) {
      offDue = setTimeout(() => {
        offDue = undefined;
        now = Date.now();
        if (!held) lookOff();
      }, early);
      return;
    }
    lookedOff = now;
    for (const el of [...placedOff]) {
      const kept = keptOf(el);
      if (!kept || !el.isConnected) placedOff.delete(el);
      else if (cutsOn(el, getComputedStyle(el), inside(el).cuts).length !== kept.cuts.length) shown(el);
    }
  };
  const again = (el: Element) => {
    // A list says what is chosen by its options.
    if (el.isConnected && keptOf(el)) write(el, inside(el), el.localName === 'select');
  };
  const atRoot = () => {
    const root = document.documentElement;
    stands(0, undefined, '', root ? [numberOf(root)] : [], OPEN);
    if (root && !keptOf(root)) write(root, OPEN);
  };

  /** The page's sheets in force, each with its first rule (one written anew has another) and how many it has. */
  let sheets = new Map<CSSStyleSheet, { first: CSSRule | undefined; count: number }>();
  /** How many there are, one that several roots share counted for each. */
  let given = 0;
  /** Whether they are others than at the last look: a script writes a rule, or gives the page a sheet, with nothing told. */
  const newRules = (): boolean => {
    const were = sheets;
    const had = given;
    sheets = new Map();
    given = 0;
    let other = false;
    const add = (sheet: CSSStyleSheet) => {
      if (sheet.disabled) return;
      given++;
      if (sheets.has(sheet)) return;
      const is = { first: undefined as CSSRule | undefined, count: 0 };
      try {
        const { cssRules } = sheet;
        is.first = cssRules[0];
        is.count = cssRules.length;
      } catch {
        // One of another site tells no rules, and takes none from a script.
      }
      sheets.set(sheet, is);
      const was = were.get(sheet);
      other ||= was?.first !== is.first || was?.count !== is.count;
    };
    for (const root of [document, ...roots()]) {
      const { styleSheets, adoptedStyleSheets } = root;
      for (let i = 0; i < styleSheets.length; i++) add(styleSheets[i]!);
      for (let n = adoptedStyleSheets?.length ?? 0, i = 0; i < n; i++) add(adoptedStyleSheets[i]!);
    }
    return other || given !== had;
  };

  // An animation shows and hides with nothing written and, where a script runs it, with nothing told, and so
  // does a rule a script writes: what moves is looked at a few times a second, and often while it does.
  const moves = () => {
    let moving = false;
    if (held) return void setTimeout(moves, 50);
    now = Date.now();
    if (newRules() && document.documentElement) {
      large.add(document.documentElement);
      lookSoon(0);
    }
    lookOff();
    for (const el of waiting) {
      if (el.isConnected && !el.matches(':defined')) continue;
      waiting.delete(el);
      again(el);
    }
    const all = [document, ...roots()].flatMap((r) => r.getAnimations?.() ?? []);
    for (const a of all.slice(0, 100)) {
      const el = (a.effect as KeyframeEffect | null)?.target;
      if (!el || a.playState === 'finished') continue;
      moving = true;
      runs(a);
      if (keptOf(el)) shown(el);
      ran.add(el);
    }
    // One that has ended leaves its element as its styles have it: the browser looks through all of the page's for
    // each element it is asked of, so the list just taken is asked.
    const has = new Set(all.map((a) => (a.effect as KeyframeEffect | null)?.target));
    for (const el of ran) {
      if (has.has(el)) continue;
      ran.delete(el);
      if (keptOf(el)) shown(el);
    }
    setTimeout(moves, moving ? 50 : 250);
  };
  const ran = new Set<Element>();
  setTimeout(moves, 250);

  return {
    changed(list) {
      if (held) return;
      now = Date.now();
      const rewrite = new Set<Element>();
      const mayShow = new Set<Element>();
      const gone: Element[] = [];
      /** An element is written anew; of a slot and of one that is left out (a `<style>`, what no slot takes) the marks of what it stands in speak. */
      const anew = (el: Element) => {
        rewrite.add(el);
        let at: Element | null = el;
        while (at && (at.localName === 'slot' || isLeftOut(at))) at = at.parentElement ?? hostOf(at);
        if (at) rewrite.add(at);
      };
      /**
       * What is given to a component now shows in its slots, which its own marks tell, and what a slot shows by itself
       * only where it is given nothing. `others`: the slots are others, and may show what they are given another way.
       */
      const slotsOf = (host: Element | null, others = false) => {
        const inner = host && rootIn(host);
        if (!inner) return;
        anew(host);
        for (const s of inner.querySelectorAll('slot')) {
          if (s.firstChild) anew(s);
          else rewrite.add(s);
          if (others) mayShow.add(s);
        }
        // A slot that stands in it hands on what the component round it was given.
        if (host.querySelector('slot')) slotsOf(hostOf(host), true);
      };
      const hasSlot = (n: Node): boolean =>
        isElement(n) && (n.localName === 'slot' || !!n.querySelector('slot'));
      let sheets = false;
      let root = false;
      for (const m of list) {
        const at = m.target;
        const el = isElement(at) ? at : at.nodeType === 11 ? (at as ShadowRoot).host : around(at);
        for (const n of m.removedNodes) if (isElement(n)) gone.push(n);
        if (at === document) root = true;
        if (!el) continue;
        if (el.localName === 'style') sheets = true;
        if (m.type === 'attributes') {
          const name = m.attributeName ?? '';
          const kept = keptOf(el);
          if (name !== 'style') anew(el);
          else if (kept) kept.state.own = now;
          if (!SAYS_ONLY.has(name)) mayShow.add(el);
          if (name === 'slot') slotsOf(el.parentElement);
          if (name === 'name' && el.localName === 'slot') slotsOf(hostOf(el), true);
          continue;
        }
        anew(el);
        // What is given to an element with a root of its own shows in the root's slots.
        if (at === el) slotsOf(el);
        const host = at === el ? hostOf(el) : at.nodeType === 11 ? el : null;
        if (host && [...m.removedNodes, ...m.addedNodes].some(hasSlot)) slotsOf(host, true);
        for (const n of [...m.removedNodes, ...m.addedNodes]) sheets ||= /^(?:STYLE|LINK)$/.test(n.nodeName);
        // One that was put elsewhere may show there.
        for (const n of m.addedNodes) if (isElement(n) && keptOf(n)) mayShow.add(n);
      }
      lookOff();
      for (const el of gone) leaves(numberOf(el));
      if (root) atRoot();
      for (const el of rewrite) again(el);
      // A rule may show what stands beside an element by what the element says (`:checked ~ .panel`).
      for (const el of [...mayShow]) {
        const up = around(el);
        if (up) mayShow.add(up);
      }
      if (sheets && document.documentElement) mayShow.add(document.documentElement);
      for (const el of mayShow) if (el.isConnected && keptOf(el)) shown(el);
    },
    shown(el) {
      if (held) return;
      now = Date.now();
      if (keptOf(el)) shown(el);
    },
    again(el) {
      if (held) return;
      now = Date.now();
      again(el);
      // A rule may show anything by a box that is ticked or a field that has the focus.
      if (document.documentElement) shown(document.documentElement);
    },
    holds() {
      held = true;
    },
    goes() {
      held = false;
      now = Date.now();
      newRules();
      for (const [k, { el }] of here) if (el && !el.isConnected) leaves(k);
      atRoot();
      if (document.documentElement) write(document.documentElement, OPEN, true);
    },
    told(since, fresh = false) {
      // What shows or not with nothing told of it (a rule a script wrote) is seen by now.
      if (!fresh && document.documentElement) large.add(document.documentElement);
      if (!held) lookLarge();
      const states = [...over, ...Array.from(here.values(), (k) => k.state)].filter(
        (s) => (s.gone ?? Number.POSITIVE_INFINITY) > since && (!fresh || s.t >= since || !!s.gone),
      );
      return { doc, top: window === window.top, from, states };
    },
  };
}

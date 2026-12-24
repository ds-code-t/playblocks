// The reader in the page: what a page tells of itself where DevTools does not (Firefox, WebKit, a
// DOMSnapshot call that failed). It gives what DevTools' DOMSnapshot gives, in the same shape, and
// writes no markup: `readDomTree` (domsnap.ts) reads this reply and DevTools' alike, so names,
// labels, colours, covers and what is left out are worked out in one place.
//
// It never changes the page's DOM; the refs it gives are kept in a map on the page's window, under
// Symbol.for('playblocks.refs'). What a page cannot tell stays out and is not guessed: the handlers
// a script adds, the count a style sheet's counter has come to, a list's marks beyond the usual ones.
//
// Both functions run inside the page (Playwright sends them as their own source), so neither may use
// anything outside its own body.
import type { CanvasNotes, DsReply, Focused, Met, SheetText, Written } from './domsnap.ts';

interface InPageOptions {
  /** The prefix of this frame's refs: '' for the top frame, `f12` for the frame whose <iframe> is n12. */
  prefix: string;
  /** The styles read for every element, in this order. */
  styles: string[];
  /** Read the notes of the text drawn on each canvas. */
  canvasText: boolean;
  /** Read the closed shadow roots DevTools handed over (closed.ts). */
  closedRoots: boolean;
}

/** What `readInPage` gives, once read back from its text. */
export interface InPageReply {
  reply: DsReply;
  viewport: { width: number; height: number };
  /** The screen's pixels for one CSS pixel. */
  scale: number;
  /** Elements by their number in the reply. */
  topLayer: number[];
  /** The fields a person left invalid, and the checkboxes the page ticks partly. */
  invalid: number[];
  partly: number[];
  /** The components that wait for their definition, and those that are a field of a form. */
  waiting: number[];
  formed: number[];
  /** The letters a placeholder has of its own, by its field. */
  letters: [number, string][];
  /** How each placeholder is drawn, by its field: its visibility, its opacity and its colour. */
  prompts: [number, Record<string, string>][];
  /** Those the first line of a block has of its own. */
  lines: [number, string][];
  focused?: Focused;
  /** The style sheets a script may read: one of another site it may not. */
  sheets: SheetText[];
  /** What was drawn on each canvas, by its ref. */
  canvases: [string, CanvasNotes][];
  /** Where each frame's page stands in the box of its element, inside its border and its padding. */
  framed: [number, { x: number; y: number; w: number; h: number }][];
  /** What the page wrote in each component, none where its slots show none of it. */
  given: [number, Written[]][];
}

/** An `InPageReply` as text: Playwright takes seconds to hand over the same as an object on a big page. */
export function readInPage(opts: InPageOptions): string {
  const w = window as any;
  const store = { byRef: new Map<string, Element>(), byEl: new WeakMap<Element, string>() };
  w[Symbol.for('playblocks.refs')] = store;
  const closed = opts.closedRoots
    ? (w[Symbol.for('playblocks.closed')] as WeakMap<Element, ShadowRoot> | undefined)
    : undefined;
  const drawnOn = w[Symbol.for('playblocks.canvas')] as WeakMap<Element, CanvasNotes['notes']> | undefined;
  const rootOf = (el: Element): ShadowRoot | null => el.shadowRoot ?? closed?.get(el) ?? null;
  const sx = window.scrollX;
  const sy = window.scrollY;

  const strings: string[] = [];
  const known = new Map<string, number>();
  const str = (t: string): number => {
    let i = known.get(t);
    if (i === undefined) known.set(t, (i = strings.push(t) - 1));
    return i;
  };
  const rare = () => ({ index: [] as number[], value: [] as number[] });
  const nodes = {
    parentIndex: [] as number[],
    nodeType: [] as number[],
    nodeName: [] as number[],
    nodeValue: [] as number[],
    backendNodeId: [] as number[],
    attributes: [] as number[][],
    shadowRootType: rare(),
    textValue: rare(),
    inputValue: rare(),
    inputChecked: { index: [] as number[] },
    optionSelected: { index: [] as number[] },
    isClickable: { index: [] as number[] },
    pseudoType: rare(),
  };
  const layout = {
    nodeIndex: [] as number[],
    styles: [] as number[][],
    bounds: [] as number[][],
    offsetRects: [] as number[][],
    scrollRects: [] as number[][],
    clientRects: [] as number[][],
    text: [] as number[],
    parts: { index: [] as number[], value: [] as number[][][] },
  };
  const textBoxes = {
    layoutIndex: [] as number[],
    bounds: [] as number[][],
    start: [] as number[],
    length: [] as number[],
  };
  const topLayer: number[] = [];
  const invalid: number[] = [];
  const partly: number[] = [];
  const waiting: number[] = [];
  const formed: number[] = [];
  const letters: [number, string][] = [];
  const prompts: InPageReply['prompts'] = [];
  const canvases: [string, CanvasNotes][] = [];
  const framed: InPageReply['framed'] = [];
  const roots: ShadowRoot[] = [];
  const numbers = new Map<Node, number>();

  /** A node, by its number: its place in the reply. `kind` is that of the shadow root it stands in. */
  const add = (parent: number, type: number, name: string, value: string, kind?: string): number => {
    const i = nodes.parentIndex.push(parent) - 1;
    nodes.nodeType.push(type);
    nodes.nodeName.push(str(name));
    nodes.nodeValue.push(value ? str(value) : -1);
    nodes.backendNodeId.push(i);
    nodes.attributes.push([]);
    if (kind) {
      nodes.shadowRootType.index.push(i);
      nodes.shadowRootType.value.push(str(kind));
    }
    return i;
  };
  const boundsOf = (b: DOMRect): number[] => [b.x + sx, b.y + sy, b.width, b.height];
  /** What a node's box is and how it is styled; only what is laid out has one. */
  const lay = (
    i: number,
    bounds: number[],
    css?: CSSStyleDeclaration,
    el?: Element,
    text?: string,
  ): number => {
    const e = el as HTMLElement | undefined;
    layout.styles.push(css ? opts.styles.map((p) => str(css.getPropertyValue(p))) : []);
    layout.bounds.push(bounds);
    layout.offsetRects.push(
      e?.offsetWidth !== undefined ? [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight] : [],
    );
    layout.scrollRects.push(e ? [e.scrollLeft, e.scrollTop, e.scrollWidth, e.scrollHeight] : []);
    layout.clientRects.push(e ? [e.clientLeft, e.clientTop, e.clientWidth, e.clientHeight] : []);
    layout.text.push(text === undefined ? -1 : str(text));
    return layout.nodeIndex.push(i) - 1;
  };

  // The words a style's `content` draws: the same function as src/driver/letters.ts, whose test compares the two.
  const contentWords = (el: Element, content: string): string | undefined => {
    let out = '';
    const re = /"((?:[^"\\]|\\.)*)"|(url|image-set)\([^)]*\)|attr\(\s*([\w-]+)[^)]*\)|(\/)|\s+/gy;
    while (re.lastIndex < content.length) {
      const m = re.exec(content);
      if (!m) return undefined;
      // After the slash comes what a screen reader says instead: it is not drawn.
      if (m[4]) break;
      if (m[1] !== undefined) out += m[1].replace(/\\(.)/g, '$1');
      else if (m[3]) out += el.getAttribute(m[3]) ?? '';
    }
    return out;
  };
  const pseudo = (
    i: number,
    el: Element,
    kind: 'before' | 'after' | 'marker',
    text: string,
    own: number[],
  ) => {
    const css = getComputedStyle(el, `::${kind}`);
    const p = add(i, 1, `::${kind}`, '');
    nodes.pseudoType.index.push(p);
    nodes.pseudoType.value.push(str(kind));
    // Where in its element it stands, a script cannot ask: the element's own box. One placed
    // `absolute` says how far it is from the box it is placed against.
    const by = getComputedStyle(el).position === 'static' ? (el as HTMLElement).offsetParent : el;
    const px = (name: string) => Number.parseFloat(css.getPropertyValue(name)) || 0;
    const sum = (...names: string[]) => names.reduce((n, name) => n + px(name), 0);
    const inner = css.boxSizing === 'border-box' ? [] : ['left', 'right', 'top', 'bottom'];
    const rims = (sides: string[]) => sides.flatMap((s) => [`padding-${s}`, `border-${s}-width`]);
    const [x, y] = by ? boundsOf(by.getBoundingClientRect()) : [];
    const box =
      by && css.position === 'absolute'
        ? [
            x + by.clientLeft + sum('left', 'margin-left'),
            y + by.clientTop + sum('top', 'margin-top'),
            sum('width', ...rims(inner.slice(0, 2))),
            sum('height', ...rims(inner.slice(2))),
          ]
        : own;
    lay(p, box, css, undefined, text);
  };
  /** The next number of each list, as its items come. */
  const counts = new Map<Element, number>();
  /** The mark a list item or a summary is drawn with, of the usual ones. */
  const markOf = (el: Element, css: CSSStyleDeclaration): string => {
    let n = 1;
    const list = el.parentElement;
    if (el.nodeName === 'LI' && list) {
      const ol = list.nodeName === 'OL' ? (list as HTMLOListElement) : undefined;
      const items = () => Array.from(list.children).filter((c) => c.nodeName === 'LI').length;
      const first = ol?.reversed && !ol.hasAttribute('start') ? items() : (ol?.start ?? 1);
      n = el.hasAttribute('value') ? (el as HTMLLIElement).value : (counts.get(list) ?? first);
      counts.set(list, n + (ol?.reversed ? -1 : 1));
    }
    if (css.listStyleImage !== 'none') return '';
    const type = css.listStyleType;
    if (/^".*"$/.test(type)) return contentWords(el, type) ?? '';
    const closedMark = css.direction === 'rtl' ? '◂ ' : '▸ ';
    const usual: Record<string, string> = {
      disc: '• ',
      circle: '◦ ',
      square: '■ ',
      decimal: `${n}. `,
      'disclosure-open': '▾ ',
      'disclosure-closed': closedMark,
    };
    return usual[type] ?? '';
  };

  const range = document.createRange();
  /** The boxes some of a text is drawn in: one for each line it runs over. */
  const boxesOf = (t: Text, from: number, to: number): DOMRect[] => {
    range.setStart(t, from);
    range.setEnd(t, to);
    return Array.from(range.getClientRects()).filter((r) => r.width > 0);
  };
  // The letters a style draws: the same function as src/driver/letters.ts, whose test compares the two.
  const styledLetters = (text: string, as: string): string => {
    const dot = /disc/.test(as) ? '•' : /circle/.test(as) ? '◦' : /square/.test(as) ? '■' : '';
    if (dot) return text.replace(/\P{M}\p{M}*/gu, dot);
    if (/uppercase/.test(as)) return text.toUpperCase();
    if (/lowercase/.test(as)) return text.toLowerCase();
    if (!/capitalize/.test(as)) return text;
    return text.replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
  };
  /** What a style says of the letters in it: their case, and the dots it draws in their place. */
  const lettersBy = (css: CSSStyleDeclaration): string =>
    `${css.textTransform} ${css.getPropertyValue('-webkit-text-security')}`.trim();
  /** A text in the letters its style draws, and its first letter in those of `::first-letter`. */
  const drawnLetters = (t: Text, css: CSSStyleDeclaration): string => {
    const drawn = styledLetters(t.data, lettersBy(css));
    let block = t.parentElement;
    while (block && getComputedStyle(block).display === 'inline') block = block.parentElement;
    if (!block) return drawn;
    const first = lettersBy(getComputedStyle(block, '::first-letter'));
    if (!first || first === lettersBy(getComputedStyle(block))) return drawn;
    // Only the text the block begins with holds its first letter.
    range.setStart(block, 0);
    range.setEnd(t, 0);
    if (range.toString().trim()) return drawn;
    const at = /[^\s\p{P}]/u.exec(t.data);
    return at
      ? drawn.slice(0, at.index) + styledLetters(at[0], first) + drawn.slice(at.index + at[0].length)
      : drawn;
  };
  /**
   * A text as DevTools gives it: the page's own, its case as the style sets it, and the pieces of it
   * that are drawn, each with its box. A piece stands on one line and holds no blank that fell away:
   * one of several, one a line starts or ends with.
   */
  const drawText = (i: number, t: Text, css: CSSStyleDeclaration) => {
    const v = t.data;
    range.selectNodeContents(t);
    if (!range.getClientRects().length) return;
    const box = boundsOf(range.getBoundingClientRect());
    const li = lay(i, box, undefined, undefined, drawnLetters(t, css));
    const boxes = boxesOf(t, 0, v.length);
    const keep = css.getPropertyValue('white-space-collapse') || css.whiteSpace;
    // Which blanks are one where several stand together, and which end a line.
    const pieces = /^(preserve-breaks|pre-line)$/.test(keep)
      ? /^[ \t](?![^ \t\n])|(?:^[ \t])?(?:[^ \t\n]+(?:[ \t](?=[^ \t\n]))?)+[ \t]?/g
      : /^(collapse|normal|nowrap)$/.test(keep)
        ? /^[ \t\n\r\f](?![^ \t\n\r\f])|(?:^[ \t\n\r\f])?(?:[^ \t\n\r\f]+(?:[ \t\n\r\f](?=[^ \t\n\r\f]))?)+[ \t\n\r\f]?/g
        : /[^\n]+/g;
    const blank = /^[ \t\n\r\f]$/;
    for (let from = 0, line = 0; line < boxes.length && from < v.length; line++) {
      // As much as stands on one line: the most that has one box.
      let to = v.length;
      if (line < boxes.length - 1) {
        let fits = from + 1;
        while (fits < to) {
          const mid = Math.ceil((fits + to) / 2);
          if (boxesOf(t, from, mid).length <= 1) fits = mid;
          else to = mid - 1;
        }
        to = fits;
      }
      for (const m of v.slice(from, to).matchAll(pieces)) {
        let at = from + m.index;
        let end = at + m[0].length;
        if (blank.test(v[at]) && !boxesOf(t, at, at + 1).length) at++;
        if (end > at && blank.test(v[end - 1]) && !boxesOf(t, end - 1, end).length) end--;
        if (end <= at) continue;
        const box = boxes.length === 1 && at === 0 && end === v.length ? boxes[0] : boxesOf(t, at, end)[0];
        if (!box) continue;
        textBoxes.layoutIndex.push(li);
        textBoxes.bounds.push(boundsOf(box));
        textBoxes.start.push(at);
        textBoxes.length.push(styledLetters(v.slice(at, end), lettersBy(css)).length);
      }
      from = to;
    }
  };

  const matches = (el: Element, selector: string): boolean => {
    try {
      return el.matches(selector);
    } catch {
      // A browser without the selector.
      return false;
    }
  };
  /** `css`: how the parent is styled, where the parent is laid out. */
  const walk = (n: Node, parent: number, kind: string | undefined, css: CSSStyleDeclaration | undefined) => {
    if (n.nodeType === 3) {
      const i = add(parent, 3, '#text', (n as Text).data, kind);
      if (css) drawText(i, n as Text, css);
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    // PlayBlocks' own panel is no part of the page.
    if (el.hasAttribute('data-pb-overlay')) return;
    const i = add(parent, 1, el.nodeName, '', kind);
    numbers.set(el, i);
    for (const a of Array.from(el.attributes)) nodes.attributes[i].push(str(a.name), str(a.value));
    // A sheet's element is kept, since it holds the sheet; of what stands in it no more than that there is something.
    if (/^(script|style|noscript|template)$/i.test(el.nodeName)) {
      if (el.textContent) add(i, 3, '#text', '', kind);
      return;
    }
    const ref = `${opts.prefix}n${i}`;
    store.byRef.set(ref, el);
    store.byEl.set(el, ref);

    if (el.nodeName === 'INPUT') {
      const f = el as HTMLInputElement;
      nodes.inputValue.index.push(i);
      nodes.inputValue.value.push(str(f.value));
      if (f.checked) nodes.inputChecked.index.push(i);
      if (f.type === 'checkbox' && f.indeterminate) partly.push(i);
    } else if (el.nodeName === 'TEXTAREA') {
      nodes.textValue.index.push(i);
      nodes.textValue.value.push(str((el as HTMLTextAreaElement).value));
    } else if (el.nodeName === 'OPTION') {
      if ((el as HTMLOptionElement).selected) nodes.optionSelected.index.push(i);
    } else if (el.nodeName === 'CANVAS' && opts.canvasText) {
      const c = el as HTMLCanvasElement;
      canvases.push([ref, { notes: drawnOn?.get(c) ?? [], w: c.width, h: c.height }]);
    }
    if (typeof el.onclick === 'function' || el.isContentEditable) nodes.isClickable.index.push(i);
    if (matches(el, ':modal') || matches(el, ':popover-open') || matches(el, ':fullscreen')) topLayer.push(i);
    if (matches(el, ':user-invalid')) invalid.push(i);
    if (el.localName.includes('-')) {
      if (!matches(el, ':defined')) waiting.push(i);
      if (matches(el, ':is(:enabled, :disabled)')) formed.push(i);
    }
    if (el.getAttribute('placeholder')) {
      const css = getComputedStyle(el, '::placeholder');
      const own = css.textTransform;
      if (own && own !== getComputedStyle(el).textTransform) letters.push([i, own]);
      const says = ['visibility', 'opacity', '-webkit-text-fill-color'].map((p) => [
        p,
        css.getPropertyValue(p),
      ]);
      prompts.push([i, Object.fromEntries(says)]);
    }

    // Laid out: it has a box, and is in no part the browser leaves out (a closed <details>, an
    // element under content-visibility: hidden), which is not measured: measuring lays it out.
    const parts = (el.checkVisibility?.() ?? true) ? Array.from(el.getClientRects()) : [];
    const own = parts.length ? getComputedStyle(el) : undefined;
    if (own) {
      const bounds = boundsOf(el.getBoundingClientRect());
      const li = lay(i, bounds, own, el);
      if (parts.length > 1) {
        layout.parts.index.push(li);
        layout.parts.value.push(parts.map(boundsOf));
      }
      if (own.display.includes('list-item')) {
        const mark = markOf(el, own);
        if (mark) pseudo(i, el, 'marker', mark, bounds);
      }
      for (const kind of ['before', 'after'] as const) {
        const p = getComputedStyle(el, `::${kind}`);
        if (p.content === 'none' || p.content === 'normal' || p.display === 'none') continue;
        const text = styledLetters(contentWords(el, p.content) ?? '', lettersBy(p));
        // One with no words is a sheet laid over the element, where it is placed so.
        if (text || p.position === 'absolute') pseudo(i, el, kind, text, bounds);
      }
      if (/^i?frame$/i.test(el.nodeName)) {
        const [left, top, right, bottom] = ['left', 'top', 'right', 'bottom'].map(
          (side) => Number.parseFloat(own.getPropertyValue(`padding-${side}`)) || 0,
        );
        framed.push([
          i,
          {
            x: el.clientLeft + left,
            y: el.clientTop + top,
            w: el.clientWidth - left - right,
            h: el.clientHeight - top - bottom,
          },
        ]);
      }
    }
    // The tree as it is shown: what stands in a shadow root for its host, what a slot was given for the slot.
    const root = rootOf(el);
    if (root) roots.push(root);
    const given = el.nodeName === 'SLOT' ? (el as unknown as HTMLSlotElement).assignedNodes() : [];
    // `display: contents` has no box of its own, and hands down how its text looks.
    const down =
      own ?? (css && getComputedStyle(el).display === 'contents' ? getComputedStyle(el) : undefined);
    const inside = root ? root.mode : given.length ? undefined : kind;
    for (const k of Array.from(given.length ? given : (root ?? el).childNodes)) walk(k, i, inside, down);
  };
  const top = add(-1, 9, '#document', '');
  walk(document.documentElement, top, undefined, undefined);

  // The field that has the focus: inside the shadow roots it is in, in this document only.
  let focus: Element | null = document.hasFocus() ? document.activeElement : null;
  for (let r = focus && rootOf(focus); r?.activeElement; r = rootOf(focus)) focus = r.activeElement;
  const at = focus && matches(focus, ':focus') ? numbers.get(focus) : undefined;
  const focused = at === undefined ? undefined : { id: at, ring: matches(focus!, ':focus-visible') };

  // Once all of the page has its number: one that no slot takes has none, and is told with all that is in it.
  const writtenAs = (el: Element): Written => {
    const attributes = Array.from(el.attributes, ({ name, value }): [string, string] => [name, value]);
    const at = numbers.get(el);
    if (at !== undefined) return [at, el.nodeName, attributes];
    const inner = writtenIn(el);
    return inner.length ? [-1, el.nodeName, attributes, inner] : [-1, el.nodeName, attributes];
  };
  const writtenIn = (el: Element): Written[] =>
    Array.from(el.childNodes).flatMap((n): Written[] =>
      n.nodeType === 1
        ? [writtenAs(n as Element)]
        : n.nodeType === 3 && (n as Text).data
          ? [[-1, '#text', []]]
          : [],
    );
  /** Whether a component stands in the shadow root of another; an element with a root and no such name is told by neither reader. */
  const inAnother = (host: Element): boolean =>
    host.localName.includes('-') && host.getRootNode() !== document;
  const given: InPageReply['given'] = [];
  for (const { host } of roots) {
    // That it has a root is told by what stands in it, but where a fieldset may switch that off, and in another's root.
    if (host.firstChild || host.closest('fieldset[disabled]') || inAnother(host))
      given.push([numbers.get(host)!, writtenIn(host)]);
  }

  const sheets: SheetText[] = [];
  const textOf = (s: CSSStyleSheet): string =>
    Array.from(s.cssRules)
      .map((r) => {
        const inner = (r as CSSImportRule).styleSheet;
        return inner ? textOf(inner) : r.cssText;
      })
      .join('\n');
  for (const r of [document, ...roots]) {
    for (const [list, made] of [
      [r.styleSheets, false],
      [r.adoptedStyleSheets ?? [], true],
    ] as const)
      for (const s of Array.from(list)) {
        try {
          const owner = s.ownerNode ? numbers.get(s.ownerNode as Node) : undefined;
          sheets.push({
            text: textOf(s),
            ...(owner !== undefined ? { owner } : {}),
            ...(s.href ? { url: s.href } : {}),
            made,
            regular: true,
          });
        } catch {
          // A sheet of another site: a script may not read it.
        }
      }
  }
  // Asked of every element only where a sheet has such a rule.
  const lines: [number, string][] = [];
  if (sheets.some((s) => s.text.includes('first-line') && s.text.includes('text-transform')))
    for (const [n, i] of numbers) {
      if (n.nodeType !== 1) continue;
      const own = getComputedStyle(n as Element, '::first-line').textTransform;
      if (own && own !== getComputedStyle(n as Element).textTransform) lines.push([i, own]);
    }
  const page = document.scrollingElement ?? document.documentElement;
  const read: InPageReply = {
    reply: {
      strings,
      documents: [
        {
          documentURL: str(location.href),
          title: str(document.title),
          frameId: -1,
          nodes,
          layout,
          textBoxes,
          scrollOffsetX: sx,
          scrollOffsetY: sy,
          contentWidth: page.scrollWidth,
          contentHeight: page.scrollHeight,
        },
      ],
    },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scale: window.devicePixelRatio || 1,
    topLayer,
    invalid,
    partly,
    waiting,
    formed,
    letters,
    prompts,
    lines,
    ...(focused !== undefined ? { focused } : {}),
    sheets,
    canvases,
    framed,
    given,
  };
  return JSON.stringify(read);
}

/**
 * What stands at each of these points of the frame's window, one over the other, the first on top, by
 * the refs the last `readInPage` gave: the hit tests' question, which only the page can answer without
 * DevTools. What lets the pointer through is not told.
 */
export function metInPage(o: { points: [number, number][]; closedRoots: boolean }): Met[] {
  const w = window as any;
  const refs = w[Symbol.for('playblocks.refs')] as { byEl: WeakMap<Element, string> };
  const closed = o.closedRoots
    ? (w[Symbol.for('playblocks.closed')] as WeakMap<Element, ShadowRoot> | undefined)
    : undefined;
  /** What stands there in one tree: where it holds others (shadow roots), what stands in them comes first. */
  const stack = (root: Document | ShadowRoot, x: number, y: number): Element[] =>
    root.elementsFromPoint(x, y).flatMap((e) => {
      // PlayBlocks' own panel is no part of the page: it is looked through.
      if (e.getRootNode() !== root || e.closest('[data-pb-overlay]')) return [];
      const inner = e.shadowRoot ?? closed?.get(e);
      return inner ? [...stack(inner, x, y), e] : [e];
    });
  return o.points.map(([x, y]) => {
    const out = new Set<string>();
    for (let at of stack(document, x, y) as (Element | null)[]) {
      // An element that came since it was read stands for the one it is in.
      while (at && !refs.byEl.has(at)) at = at.parentElement ?? (at.getRootNode() as ShadowRoot).host;
      if (at) out.add(refs.byEl.get(at)!);
    }
    return [...out];
  });
}

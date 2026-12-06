// In-page capture: serializes the flat tree (shadow roots flattened) into canonical
// markup with data-pb-* capture attributes. It never changes the page's DOM: refs
// are kept in a map on window under Symbol.for('playblocks.refs').
//
// This function runs inside the page (Playwright serializes it with toString), so it
// must not reference anything outside its own body.

export interface CaptureOptions {
  /** Ref prefix for this frame, e.g. "" for the top frame, "f1" for the first child frame. */
  prefix: string;
  /** Offset of this frame's viewport inside the top viewport. */
  offsetX: number;
  offsetY: number;
  /** Maximum elements that get a five-point hit test. */
  maxHits: number;
}

export interface CaptureResult {
  html: string;
  viewport: { width: number; height: number };
  url: string;
  title: string;
  count: number;
  /** The frame of reference (composite rebuild C2): scroll and device pixel ratio at capture. */
  scroll: { x: number; y: number };
  dpr: number;
  at: number;
  /** Elements in view left without a hit test because the budget (maxHits) ran out. */
  skippedHits: number;
  /**
   * Controls a person can act on that the markup gives no name (an icon button): their refs, for
   * Chromium's accessibility tree to name, per candidate (C8).
   */
  noName: string[];
}

export function capturePage(opts: CaptureOptions): CaptureResult {
  const w = window as any;
  const key = Symbol.for('playblocks.refs');
  const store = { byRef: new Map<string, Element>(), byEl: new WeakMap<Element, string>() };
  w[key] = store;
  let n = 0;
  let hits = 0;
  let skipped = 0;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const KEEP_ATTR =
    /^(id|class|name|type|role|href|alt|title|placeholder|for|lang|dir|tabindex|hidden|disabled|readonly|required|multiple|size|open|selected|checked|aria-[\w-]+|data-(?!pb-)[\w-]+|value|min|max|step|maxlength|pattern|autocomplete|src|action|method|target|rel|scope|colspan|rowspan|contenteditable|draggable|label|inert)$/i;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escA = (s: string) => esc(s).replace(/"/g, '&quot;');
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const rgb = (c: string) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return undefined;
    const p = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const effectiveBg = (el: Element | null): string => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0.5) return `${c.r},${c.g},${c.b}`;
    }
    return '255,255,255';
  };
  const isOverlay = (el: Element) => el.hasAttribute('data-pb-overlay');
  // Closed shadow roots, handed over by DevTools before the capture (driver-browser/closed.ts).
  const closed = w[Symbol.for('playblocks.closed')] as WeakMap<Element, ShadowRoot> | undefined;
  const rootOf = (el: Element): ShadowRoot | null => el.shadowRoot ?? closed?.get(el) ?? null;
  let inClosed = 0;

  const hitTest = (el: Element, b: DOMRect): { count: number; tested: number; cover?: Element } => {
    const pts: [number, number][] = [
      [b.left + b.width / 2, b.top + b.height / 2],
      [b.left + Math.min(3, b.width / 4), b.top + Math.min(3, b.height / 4)],
      [b.right - Math.min(3, b.width / 4), b.top + Math.min(3, b.height / 4)],
      [b.left + Math.min(3, b.width / 4), b.bottom - Math.min(3, b.height / 4)],
      [b.right - Math.min(3, b.width / 4), b.bottom - Math.min(3, b.height / 4)],
    ];
    let count = 0;
    let tested = 0;
    let cover: Element | undefined;
    for (const [x, y] of pts) {
      if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
      tested++;
      // PlayBlocks' own overlay is not part of the page a person is testing: look through it.
      let top: Element | null =
        document.elementsFromPoint(x, y).find((e) => !e.closest('[data-pb-overlay]')) ?? null;
      while (top && rootOf(top)) {
        const inner = rootOf(top)!.elementFromPoint(x, y);
        if (!inner || inner === top) break;
        top = inner;
      }
      if (!top) continue;
      let inside = false;
      for (
        let t: Node | null = top;
        t;
        t = (t as Element).assignedSlot ?? t.parentNode ?? (t as ShadowRoot).host ?? null
      ) {
        if (t === el) {
          inside = true;
          break;
        }
      }
      if (inside) count++;
      else if (!cover && !isOverlay(top)) cover = top;
    }
    return { count, tested, cover };
  };

  const covers = new Map<string, Element>();

  // Passwords, card numbers, security codes, and one-time codes are never captured.
  // The same text as src/driver/secret.ts (in-page code cannot import it; a test checks they match).
  const isSecretField = (el: any): boolean => {
    if (!el || el.nodeType !== 1) return false;
    const attr = (n: string) => (el.getAttribute(n) || '').toLowerCase();
    if (attr('type') === 'password') return true;
    // Card number, security code and expiry; not the card's type or the holder's name (round 10).
    const ac = attr('autocomplete');
    if (/\b(cc-(number|csc|exp[a-z-]*)|one-time-code|current-password|new-password)\b/.test(ac)) return true;
    // Whole words (round 9, R9-1) of everything that names the field (round 10, R10-1): its name, id,
    // aria-label, placeholder and title, the text of its <label>s and of what aria-labelledby points at.
    // Split at non-letters, camelCase and letter-digit joins: otpCode, user_pin, password2 match,
    // secretary does not.
    const texts = ['name', 'aria-label', 'placeholder', 'title'].map((n) => el.getAttribute(n) || '');
    for (const l of Array.from(el.labels || [])) texts.push((l as any).textContent || '');
    for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/))
      if (id)
        texts.push(
          (el.getRootNode?.() as any)?.getElementById?.(id)?.textContent ??
            el.ownerDocument?.getElementById(id)?.textContent ??
            '',
        );
    const split = (s: string) =>
      s
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-zA-Z])(?=\d)|(\d)(?=[a-zA-Z])/g, '$1$2 ');
    // Each source on its own (R11-1): a word never runs into the next source's first word, so a
    // name "otp" and a placeholder "Type the code" do not read as "otp type".
    const wordsOf = (t: string) =>
      ` ${split(t)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean)
        .join(' ')} `;
    const list =
      'password|passwd|pwd|passcode|passphrase|otp|totp|hotp|mfa|2 fa|two fa|two factor|authenticator|pin|' +
      'cvv|cvc|csc|ssn|social security|security code|verification code|sms code|auth code|one time|' +
      'card number|card no|cc num|cc number|card expiry|security answer|api key|apikey|auth key|' +
      'api token|auth token|access token|refresh token|bearer|secret|credentials?';
    // A word that only names something about the secret is not one: secret santa, the security
    // question, an API key's name, a password hint (round 10).
    const re = new RegExp(` (${list})(?! (?:name|label|hint|question|santa|type) ) `);
    return [...texts, el.id || ''].some((t) => re.test(wordsOf(t)));
  };
  const secret = (el: Element) => isSecretField(el);
  const noName: string[] = [];
  // A control with nothing in the markup to name it: text, a label, aria, a title or an image's alt.
  const CONTROL = /^(button|a|input|select|textarea|summary)$/;
  const CONTROL_ROLE = /^(button|link|tab|menuitem|checkbox|radio|switch|option|combobox)$/;
  const unnamedControl = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role') ?? '';
    if (!CONTROL.test(tag) && !CONTROL_ROLE.test(role)) return false;
    if (tag === 'a' && !el.hasAttribute('href') && !role) return false;
    if (tag === 'input' && (el as HTMLInputElement).type === 'hidden') return false;
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title'))
      return false;
    if ((el.textContent ?? '').trim()) return false;
    if (el.querySelector('img[alt]:not([alt=""]), svg title')) return false;
    const i = el as HTMLInputElement;
    if (
      tag === 'input' &&
      (i.labels?.length || i.placeholder || (/^(button|submit|reset)$/.test(i.type) && i.value))
    )
      return false;
    if ((tag === 'select' || tag === 'textarea') && (el as HTMLSelectElement).labels?.length) return false;
    return true;
  };
  /** True when the element's own clip or clip-path leaves nothing to paint (screen-reader-only text). */
  const clipsAll = (cs: CSSStyleDeclaration): boolean => {
    const clip = cs.clip;
    if (clip && clip !== 'auto') {
      const v = (clip.match(/-?[\d.]+/g) ?? []).map(Number);
      // rect(top, right, bottom, left)
      if (v.length === 4 && (v[2] - v[0] <= 0 || v[1] - v[3] <= 0)) return true;
    }
    const cp = cs.clipPath;
    const inset = cp?.match(/^inset\(([^)]*)\)/);
    if (inset) {
      const pct = inset[1]
        .split(/\s+/)
        .filter((x) => x.endsWith('%'))
        .map((x) => Number.parseFloat(x));
      const [t, r = t, b = t, l = r] = pct;
      if (pct.length && (t + b >= 100 || r + l >= 100)) return true;
    }
    if (cp && /^(circle|ellipse)\(0(px|%)?[\s)]/.test(cp)) return true;
    return false;
  };
  // Rules that show content on hover ("menu:hover .items { display: block }"): the hidden content
  // is reached by hovering the element before ":hover". Read from the page's own style sheets
  // (cross-origin sheets cannot be read and are skipped).
  let hoverRules: { full: string; host: string }[] | undefined;
  const readHoverRules = () => {
    const out: { full: string; host: string }[] = [];
    const visit = (rules: CSSRuleList) => {
      for (const r of Array.from(rules)) {
        const g = r as CSSGroupingRule;
        if (g.cssRules && !(r as CSSStyleRule).selectorText) {
          visit(g.cssRules);
          continue;
        }
        const sr = r as CSSStyleRule;
        if (!sr.selectorText?.includes(':hover')) continue;
        const st = sr.style;
        const shows =
          (st.display && st.display !== 'none') ||
          st.visibility === 'visible' ||
          (st.opacity !== '' && Number(st.opacity) > 0);
        if (!shows) continue;
        for (const part of sr.selectorText.split(',')) {
          const i = part.indexOf(':hover');
          if (i < 0) continue;
          const host = part.slice(0, i).trim();
          const full = part.replace(/:hover/g, '').trim();
          if (host && full !== host) out.push({ full, host });
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        visit(sheet.cssRules);
      } catch {
        // A cross-origin sheet.
      }
    }
    return out;
  };
  const hoverRevealer = (el: Element): string | undefined => {
    hoverRules ??= readHoverRules();
    for (const r of hoverRules) {
      try {
        if (!el.matches(r.full)) continue;
        const host = el.parentElement?.closest(r.host);
        const ref = host && store.byEl.get(host);
        if (ref) return ref;
      } catch {
        // A selector this engine cannot match.
      }
    }
    return undefined;
  };
  /** Text drawn inside an element's box, in visible ink (not pushed away or clipped out). */
  const inkText = (el: Element): string => {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return '';
    const out: string[] = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const p = t.parentElement;
      if (!p || !(t.nodeValue ?? '').trim()) continue;
      const cs = getComputedStyle(p);
      if (cs.visibility !== 'visible' || Number(cs.opacity) === 0 || Number.parseFloat(cs.fontSize) === 0)
        continue;
      const r = document.createRange();
      r.selectNodeContents(t);
      if (
        [...r.getClientRects()].some(
          (q) =>
            q.right > box.left + 1 &&
            q.left < box.right - 1 &&
            q.bottom > box.top + 1 &&
            q.top < box.bottom - 1,
        )
      )
        out.push(t.nodeValue ?? '');
    }
    return out.join(' ');
  };
  /** Everything a person can read as a control's name: its ink, its labels' ink, a placeholder, a button value. */
  const shownWords = (el: Element): string => {
    const parts = [inkText(el)];
    const f = el as HTMLInputElement;
    for (const l of Array.from(f.labels ?? [])) parts.push(inkText(l));
    for (const id of (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
      const t = document.getElementById(id);
      if (t) parts.push(inkText(t));
    }
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && f.placeholder) parts.push(f.placeholder);
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(f.type) && f.value) parts.push(f.value);
    return parts.filter(Boolean).join(' | ').replace(/\s+/g, ' ').trim();
  };
  const ser = (el: Element, out: string[], hiddenAncestor: boolean) => {
    if (SKIP.has(el.tagName) || isOverlay(el)) return;
    const ref = `${opts.prefix}n${n++}`;
    store.byRef.set(ref, el);
    store.byEl.set(el, ref);
    const tag = el.tagName.toLowerCase();
    const cs = getComputedStyle(el);
    const parts: string[] = [`<${tag} data-pb-id="${ref}"`];
    // Inside a closed shadow root: only DevTools showed it; acting there uses real input.
    if (inClosed) parts.push(' data-pb-closed="1"');
    for (const a of Array.from(el.attributes)) {
      if (!KEEP_ATTR.test(a.name)) continue;
      let v = a.value;
      if (a.name === 'value' && v && secret(el)) v = '******';
      if (a.name === 'src' && v.startsWith('data:')) v = 'data:…';
      parts.push(` ${a.name}="${escA(v.slice(0, 500))}"`);
    }
    const displayNone = cs.display === 'none';
    if (displayNone) parts.push(' data-pb-display="none"');
    // Facts for the visibility filter chain (docs/design.md, "The composite from a clean sheet");
    // the snapshot works out levels from them. Computed visibility is inherited, so a child that
    // says visible inside a hidden parent is marked "0" and shows again; opacity multiplies down.
    const parentVis = el.parentElement ? getComputedStyle(el.parentElement).visibility : 'visible';
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') parts.push(' data-pb-hidden="1"');
    else if (parentVis === 'hidden' || parentVis === 'collapse') parts.push(' data-pb-hidden="0"');
    const opacity = Number(cs.opacity);
    if (opacity < 1) parts.push(` data-pb-opacity="${Math.round(opacity * 1000) / 1000}"`);
    if (clipsAll(cs)) parts.push(' data-pb-clipped="1"');
    const hoverBy = hoverRevealer(el);
    if (hoverBy) parts.push(` data-pb-hover-by="${hoverBy}"`);
    // Content the browser lays out but skips painting (a closed <details>, hidden=until-found,
    // content-visibility: hidden) reports a box where the next element sits: give it none.
    const unpainted =
      typeof (el as Element & { checkVisibility?: () => boolean }).checkVisibility === 'function' &&
      !(el as Element & { checkVisibility: () => boolean }).checkVisibility();
    try {
      if (el.matches(':modal')) parts.push(' data-pb-modal="1"');
      // The top layer (C8): modal dialogs, open popovers and full-screen elements paint above
      // everything else, whatever their place in the page.
      if (el.matches(':modal, :popover-open, :fullscreen')) parts.push(' data-pb-top="1"');
    } catch {
      // Older engines without :modal or :popover-open.
    }
    if (noName.length < 50 && unnamedControl(el)) noName.push(ref);
    // The words a person sees on or for a control (Dan, 2026-12-06 01:22): human mode names it
    // only by these; its hidden name (aria-label) stays for full mode.
    if ((CONTROL.test(tag) || CONTROL_ROLE.test(el.getAttribute('role') ?? '')) && !hiddenAncestor) {
      const seen = shownWords(el);
      parts.push(` data-pb-shown="${escA(seen.slice(0, 300))}"`);
    }
    const hidden = hiddenAncestor || displayNone || unpainted;
    const b = el.getBoundingClientRect();
    const clipsOverflow = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
    if (!hidden && (b.width > 0 || b.height > 0 || (clipsOverflow && el.firstElementChild))) {
      parts.push(
        ` data-pb-box="${r1(b.left + opts.offsetX)},${r1(b.top + opts.offsetY)},${r1(b.width)},${r1(b.height)}"`,
      );
      const ov = cs.overflowY !== 'visible' ? cs.overflowY : cs.overflowX;
      if (ov !== 'visible' && tag !== 'html' && tag !== 'body') {
        parts.push(` data-pb-ov="${ov}"`);
        parts.push(
          ` data-pb-scroll="${r1(el.scrollLeft)},${r1(el.scrollTop)},${el.scrollWidth},${el.scrollHeight},${el.clientWidth},${el.clientHeight}"`,
        );
      }
      const ownText = Array.from(el.childNodes).some((c) => c.nodeType === 3 && (c.textContent ?? '').trim());
      if (ownText) {
        const fg = rgb(cs.color);
        if (fg) parts.push(` data-pb-fg="${fg.r},${fg.g},${fg.b}" data-pb-bg="${effectiveBg(el)}"`);
      }
      const inView = b.right > 0 && b.bottom > 0 && b.left < vw && b.top < vh;
      const interesting =
        ownText ||
        // Frames too: their content is only as visible as the frame (frames cannot see the page's
        // covers themselves).
        /^(a|button|input|select|textarea|img|summary|label|option|iframe|frame)$/.test(tag) ||
        el.hasAttribute('role');
      if (inView && interesting && hits >= opts.maxHits && b.width >= 1 && b.height >= 1) {
        // Over the hit-test budget: say so on the node instead of leaving it silently untested (C3).
        skipped++;
        parts.push(' data-pb-cut="hit"');
      } else if (inView && interesting && b.width >= 1 && b.height >= 1) {
        hits++;
        const h = hitTest(el, b);
        // Only report a hit count when at least one point was inside the viewport.
        if (h.tested) parts.push(` data-pb-hit="${h.count}"`);
        if (h.tested && !h.count && h.cover) {
          covers.set(ref, h.cover);
          parts.push(`\u0001${ref}\u0001`);
        }
      }
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      const f = el as HTMLInputElement;
      if (f.type === 'checkbox' || f.type === 'radio') parts.push(` data-pb-checked="${f.checked}"`);
      else if (tag === 'select') {
        const s = el as HTMLSelectElement;
        parts.push(` data-pb-value="${escA(s.selectedOptions[0]?.textContent?.trim() ?? '')}"`);
      } else parts.push(` data-pb-value="${escA(secret(f) && f.value ? '******' : f.value.slice(0, 500))}"`);
    }
    if (document.activeElement === el) parts.push(' data-pb-focused="1"');
    if (tag === 'iframe') parts.push(` data-pb-frame="${ref}"`);
    if (tag === 'html') {
      const se = document.scrollingElement ?? document.documentElement;
      parts.push(
        ` data-pb-page-scroll="${r1(window.scrollX)},${r1(window.scrollY)},${se.scrollWidth},${se.scrollHeight},${Math.round(window.visualViewport?.width ?? document.documentElement.clientWidth)},${Math.round(window.visualViewport?.height ?? document.documentElement.clientHeight)}"`,
      );
    }
    parts.push('>');
    out.push(parts.join(''));
    const sr = rootOf(el);
    const kids: Node[] = sr ? Array.from(sr.childNodes) : Array.from(el.childNodes);
    const closedHere = !!sr && !el.shadowRoot;
    if (closedHere) inClosed++;
    for (const c of kids) serNode(c, out, hidden);
    if (closedHere) inClosed--;
    // Text drawn on a canvas (recorded as it was drawn, see steps/canvastext.ts): each piece is a
    // pb-canvas-text child with its box on the page, so it can be found, read and clicked at.
    if (tag === 'canvas' && !hidden) {
      const texts = (
        w[Symbol.for('playblocks.canvas')] as
          | WeakMap<Element, { text: string; x: number; y: number; w: number; h: number }[]>
          | undefined
      )?.get(el);
      const cb = el.getBoundingClientRect();
      const sx = (el as HTMLCanvasElement).width ? cb.width / (el as HTMLCanvasElement).width : 1;
      const sy = (el as HTMLCanvasElement).height ? cb.height / (el as HTMLCanvasElement).height : 1;
      (texts ?? []).forEach((t, i) => {
        const bx = cb.left + t.x * sx + opts.offsetX;
        const by = cb.top + t.y * sy + opts.offsetY;
        out.push(
          `<pb-canvas-text data-pb-id="${ref}c${i}" data-pb-canvas="${ref}" data-pb-box="${r1(bx)},${r1(by)},${r1(t.w * sx)},${r1(t.h * sy)}">${esc(t.text)}</pb-canvas-text>`,
        );
      });
    }
    if (!/^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/.test(tag))
      out.push(`</${tag}>`);
  };

  const serNode = (c: Node, out: string[], hidden: boolean) => {
    if (c.nodeType === 3) out.push(esc(c.textContent ?? ''));
    else if (c.nodeType === 1) {
      const e = c as Element;
      if (e.tagName === 'SLOT') {
        const assigned = (e as HTMLSlotElement).assignedNodes();
        const list = assigned.length ? assigned : Array.from(e.childNodes);
        for (const a of list) serNode(a, out, hidden);
      } else ser(e, out, hidden);
    }
  };

  const out: string[] = [];
  ser(document.documentElement, out, false);
  // Name the element covering each covered element, now that every element has a ref.
  const html = out.join('').replace(/\u0001([^\u0001]+)\u0001/g, (_m, ref: string) => {
    let c: Element | null = covers.get(ref) ?? null;
    while (c && !store.byEl.get(c)) c = c.parentElement;
    return c ? ` data-pb-cover="${store.byEl.get(c)}"` : '';
  });
  return {
    html,
    viewport: { width: vw, height: vh },
    url: location.href,
    title: document.title,
    count: n,
    skippedHits: skipped,
    noName,
    scroll: { x: window.scrollX, y: window.scrollY },
    dpr: window.devicePixelRatio || 1,
    at: Date.now(),
  };
}

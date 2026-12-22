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
  /** The attributes the markup keeps: `DROPPED_ATTRIBUTE` and `WHOLE_ATTRIBUTE` by their source. */
  attributes: { dropped: string; whole: string };
}

export interface CaptureResult {
  html: string;
  viewport: { width: number; height: number };
  url: string;
  title: string;
  count: number;
  /** The frame of reference: scroll and device pixel ratio at capture. */
  scroll: { x: number; y: number };
  dpr: number;
  at: number;
  /** Elements in view left without a hit test because the budget (maxHits) ran out. */
  skippedHits: number;
  /**
   * Controls a person can act on that the markup gives no name (an icon button): their refs, for
   * Chromium's accessibility tree to name, per candidate.
   */
  noName: string[];
}

export function capturePage(opts: CaptureOptions): CaptureResult {
  // Labels found from the labels' side: Chromium's element.labels walks the whole document the
  // first time it is read for each element, 20 s for 20,000 buttons.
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
  const DROPPED = new RegExp(opts.attributes.dropped, 'i');
  const WHOLE = new RegExp(opts.attributes.whole, 'i');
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
  // Average colours of background images, measured before the capture (imageBackdrops below).
  const imgBg = w[Symbol.for('playblocks.imgbg')] as WeakMap<Element, string> | undefined;
  let bgFromImage = false;
  const effectiveBg = (el: Element | null): string => {
    bgFromImage = false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      // A background image paints over the colour under it: its own average colour, when known.
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        const avg = imgBg?.get(e);
        if (avg) {
          bgFromImage = true;
          return avg;
        }
      }
      const c = rgb(cs.backgroundColor);
      if (c && c.a > 0.5) return `${c.r},${c.g},${c.b}`;
    }
    return '255,255,255';
  };
  // A blend mode mixes what an element paints with what is behind it: the colours a person
  // sees are the blended ones. Separable modes only; the rest are left as painted.
  const BLEND: Record<string, (a: number, b: number) => number> = {
    multiply: (a, b) => (a * b) / 255,
    screen: (a, b) => 255 - ((255 - a) * (255 - b)) / 255,
    darken: (a, b) => Math.min(a, b),
    lighten: (a, b) => Math.max(a, b),
    difference: (a, b) => Math.abs(a - b),
    exclusion: (a, b) => a + b - (2 * a * b) / 255,
  };
  const blendOf = (el: Element): { f: (a: number, b: number) => number; backdrop: string } | undefined => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const m = getComputedStyle(e).mixBlendMode;
      if (m && m !== 'normal' && BLEND[m]) return { f: BLEND[m], backdrop: effectiveBg(e.parentElement) };
      if (m && m !== 'normal') return undefined;
    }
    return undefined;
  };
  const mix = (c: string, backdrop: string, f: (a: number, b: number) => number) => {
    const a = c.split(',').map(Number);
    const b = backdrop.split(',').map(Number);
    return a.map((x, i) => Math.round(f(x, b[i]))).join(',');
  };
  /** opacity(x) in a filter list: it fades the element like the opacity property. */
  const filterOpacity = (f: string): number => {
    let o = 1;
    for (const m of f.matchAll(/opacity\(\s*([\d.]+)(%?)\s*\)/g)) o *= Number(m[1]) / (m[2] ? 100 : 1);
    return o;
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
    // Card number, security code and expiry; not the card's type or the holder's name.
    const ac = attr('autocomplete');
    if (/\b(cc-(number|csc|exp[a-z-]*)|one-time-code|current-password|new-password)\b/.test(ac)) return true;
    // Whole words of everything that names the field: its name, id,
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
    // Each source on its own: a word never runs into the next source's first word, so a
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
    // question, an API key's name, a password hint.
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
      (labelsOf(i).length || i.placeholder || (/^(button|submit|reset)$/.test(i.type) && i.value))
    )
      return false;
    if ((tag === 'select' || tag === 'textarea') && labelsOf(el).length) return false;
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
    for (const l of labelsOf(f)) parts.push(inkText(l));
    for (const id of (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
      const t = document.getElementById(id);
      if (t) parts.push(inkText(t));
    }
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && f.placeholder) parts.push(f.placeholder);
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(f.type) && f.value) parts.push(f.value);
    return parts.filter(Boolean).join(' | ').replace(/\s+/g, ' ').trim();
  };
  const ser = (el: Element, out: string[], hiddenAncestor: boolean) => {
    if (SKIP.has(el.tagName.toUpperCase()) || isOverlay(el)) return;
    const ref = `${opts.prefix}n${n++}`;
    store.byRef.set(ref, el);
    store.byEl.set(el, ref);
    const tag = el.tagName.toLowerCase();
    const cs = getComputedStyle(el);
    const parts: string[] = [`<${tag} data-pb-id="${ref}"`];
    // Inside a closed shadow root: only DevTools showed it; acting there uses real input.
    if (inClosed) parts.push(' data-pb-closed="1"');
    for (const a of Array.from(el.attributes)) {
      if (DROPPED.test(a.name)) continue;
      let v = a.value;
      if (a.name === 'value' && v && secret(el)) v = '******';
      if (a.name === 'src' && v.startsWith('data:')) v = 'data:…';
      parts.push(` ${a.name}="${escA(WHOLE.test(a.name) ? v : v.slice(0, 500))}"`);
    }
    const displayNone = cs.display === 'none';
    if (displayNone) parts.push(' data-pb-display="none"');
    // Facts for the visibility filter chain;
    // the snapshot works out levels from them. Computed visibility is inherited, so a child that
    // says visible inside a hidden parent is marked "0" and shows again; opacity multiplies down.
    const parentVis = el.parentElement ? getComputedStyle(el.parentElement).visibility : 'visible';
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') parts.push(' data-pb-hidden="1"');
    else if (parentVis === 'hidden' || parentVis === 'collapse') parts.push(' data-pb-hidden="0"');
    const opacity = Number(cs.opacity) * (cs.filter && cs.filter !== 'none' ? filterOpacity(cs.filter) : 1);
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
      // The top layer: modal dialogs, open popovers and full-screen elements paint above
      // everything else, whatever their place in the page.
      if (el.matches(':modal, :popover-open, :fullscreen')) parts.push(' data-pb-top="1"');
    } catch {
      // Older engines without :modal or :popover-open.
    }
    if (noName.length < 50 && unnamedControl(el)) noName.push(ref);
    // The words a person sees on or for a control: human mode names it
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
      // contain: paint (or strict, content) clips like overflow: clip.
      const contains = /\b(?:paint|strict|content)\b/.test(cs.contain ?? '');
      const ov =
        cs.overflowY !== 'visible'
          ? cs.overflowY
          : cs.overflowX !== 'visible'
            ? cs.overflowX
            : contains
              ? 'clip'
              : 'visible';
      if (ov !== 'visible' && tag !== 'html' && tag !== 'body') {
        parts.push(` data-pb-ov="${ov}"`);
        parts.push(
          ` data-pb-scroll="${r1(el.scrollLeft)},${r1(el.scrollTop)},${el.scrollWidth},${el.scrollHeight},${el.clientWidth},${el.clientHeight}"`,
        );
      }
      // An accent bar down its left side (a status message's colour): kept beside its colours.
      if (Number.parseFloat(cs.borderLeftWidth) >= 2) {
        const bc = rgb(cs.borderLeftColor);
        if (bc) parts.push(` data-pb-border="${bc.r},${bc.g},${bc.b}"`);
      }
      const ownText = Array.from(el.childNodes).some((c) => c.nodeType === 3 && (c.textContent ?? '').trim());
      if (ownText) {
        const fg = rgb(cs.color);
        if (fg) {
          let f = `${fg.r},${fg.g},${fg.b}`;
          let bg = effectiveBg(el);
          const fromImage = bgFromImage;
          const blend = blendOf(el);
          if (blend) {
            f = mix(f, blend.backdrop, blend.f);
            bg = mix(bg, blend.backdrop, blend.f);
          }
          parts.push(` data-pb-fg="${f}" data-pb-bg="${bg}"${fromImage ? ' data-pb-bgimg="1"' : ''}`);
        }
        // Text scaled down past reading (zoom, a transform's scale): its size as drawn.
        const oh = (el as HTMLElement).offsetHeight;
        if (oh > 0 && b.height > 0) {
          const px = Number.parseFloat(cs.fontSize) * (b.height / oh);
          if (px < 8) parts.push(` data-pb-font="${Math.round(px * 10) / 10}"`);
        }
      }
      const inView = b.right > 0 && b.bottom > 0 && b.left < vw && b.top < vh;
      const interesting =
        ownText ||
        // Frames too: their content is only as visible as the frame (frames cannot see the page's
        // covers themselves).
        /^(a|button|input|select|textarea|img|summary|label|option|iframe|frame)$/.test(tag) ||
        el.hasAttribute('role');
      if (inView && interesting && hits >= opts.maxHits && b.width >= 1 && b.height >= 1) {
        // Over the hit-test budget: say so on the node instead of leaving it silently untested.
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
      if (f.type === 'checkbox' || f.type === 'radio')
        parts.push(` data-pb-checked="${f.type === 'checkbox' && f.indeterminate ? 'mixed' : f.checked}"`);
      else if (tag === 'select') {
        const s = el as HTMLSelectElement;
        parts.push(` data-pb-value="${escA(s.selectedOptions[0]?.textContent?.trim() ?? '')}"`);
      } else parts.push(` data-pb-value="${escA(secret(f) && f.value ? '******' : f.value.slice(0, 500))}"`);
    }
    // A document that does not hold the focus still names its body as active: only the one that
    // holds it has a focused element.
    if (document.activeElement === el && document.hasFocus()) parts.push(' data-pb-focused="1"');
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

/**
 * The average colour of each background image that sits behind text, measured in the page
 * before the capture, which then reads it as the text's background. Images from data URLs and the
 * page's own origin only (others cannot be read); a time budget keeps it short. Nothing in the page
 * changes: the images are decoded off the page and drawn on a canvas that is never attached.
 */
export async function imageBackdrops(budgetMs = 300): Promise<number> {
  const w = window as any;
  const map = new WeakMap<Element, string>();
  w[Symbol.for('playblocks.imgbg')] = map;
  const t0 = performance.now();
  const owners: Element[] = [];
  // Elements with a background image and text inside, found within a short scan budget.
  const all = document.querySelectorAll('*');
  for (let i = 0; i < all.length && owners.length < 40; i++) {
    if (i % 200 === 0 && performance.now() - t0 > budgetMs / 4) break;
    const e = all[i];
    const bi = getComputedStyle(e).backgroundImage;
    if (bi && bi !== 'none' && /url\(/.test(bi) && (e.textContent ?? '').trim()) owners.push(e);
  }
  let done = 0;
  for (const e of owners) {
    if (performance.now() - t0 > budgetMs) break;
    const url = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(e).backgroundImage)?.[1];
    if (!url) continue;
    try {
      const abs = new URL(url, location.href);
      if (abs.protocol !== 'data:' && abs.origin !== location.origin) continue;
      const img = new Image();
      img.src = abs.href;
      await Promise.race([img.decode(), new Promise((_, no) => setTimeout(no, 150))]);
      const c = document.createElement('canvas');
      c.width = 8;
      c.height = 8;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!g) continue;
      g.drawImage(img, 0, 0, 8, 8);
      const px = g.getImageData(0, 0, 8, 8).data;
      let r = 0;
      let gg = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < px.length; i += 4)
        if (px[i + 3] > 128) {
          r += px[i];
          gg += px[i + 1];
          b += px[i + 2];
          n++;
        }
      if (n) {
        map.set(e, `${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)}`);
        done++;
      }
    } catch {
      // Not decodable or not readable: the background stays as the colour under the image.
    }
  }
  return done;
}

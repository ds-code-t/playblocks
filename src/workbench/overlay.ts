// In-page overlay: chat, question cards, guiding placements, pointing, recording, and
// the shared-control shield. It lives in its own shadow root on a host element marked
// data-pb-overlay, so capture skips it (not in snapshots, the human view, or recording)
// and steps never target it. Messages go to the Workbench through the Playwright binding
// window.__pbToHost and come back through window.__pbFromHost. Runs in the page: no
// references outside its body.
//
// It works on strict pages: no HTML strings (Trusted Types) and no inline <style> (CSP);
// the DOM is built with createElement and styles are adopted stylesheets. The host sits in
// the top layer as a manual popover, and moves into an open modal dialog so the dialog
// neither covers it nor makes it inert. Placements are redrawn only when something moved.

export function installOverlay(): void {
  const w = window as any;
  if (w.__pbOverlay) return;
  // A recorded action also carries the element's role and name, read now: when the action
  // navigates (Enter in a search field submits it), the element is gone before the Workbench
  // looks it up, and the step would be lost.
  const hintOf = (el?: Element) => {
    if (!el) return undefined;
    const tag = el.tagName.toLowerCase();
    const type = (el as HTMLInputElement).type ?? '';
    const role =
      el.getAttribute('role') ??
      (tag === 'textarea'
        ? 'textbox'
        : tag === 'select'
          ? 'combobox'
          : tag === 'a'
            ? 'link'
            : tag === 'button'
              ? 'button'
              : tag === 'input'
                ? type === 'search'
                  ? 'searchbox'
                  : type === 'checkbox' || type === 'radio'
                    ? type
                    : /^(button|submit|reset)$/.test(type)
                      ? 'button'
                      : 'textbox'
                : 'generic');
    const label = (el as HTMLInputElement).labels?.[0]?.textContent?.trim();
    const by = (el.getAttribute('aria-labelledby') ?? '')
      .split(/\s+/)
      .map((id) =>
        id
          ? (
              (el.getRootNode() as any).getElementById?.(id) ?? el.ownerDocument.getElementById(id)
            )?.textContent?.trim()
          : '',
      )
      .filter(Boolean)
      .join(' ');
    const name =
      el.getAttribute('aria-label') ??
      (by ||
        label ||
        el.getAttribute('placeholder') ||
        el.getAttribute('title') ||
        el.textContent?.trim() ||
        '');
    // Read when the person acted, before the page's own handler runs: a button that renames
    // itself on click ("Save" to "Saved") is recorded by the name the person clicked.
    return { role, name: name.replace(/\s+/g, ' ').slice(0, 80), tag };
  };
  const send = (msg: any) => {
    if (msg?.type === 'rec' && typeof msg.el === 'number') msg.hint = hintOf(w.__pbRecEls?.[msg.el]);
    return w.__pbToHost?.(msg);
  };
  // Passwords, card numbers, security codes, and one-time codes are never recorded.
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
  // The field that has focus, inside open shadow roots too: its text is sent by its change event
  // only when the person leaves it, so a recording's stop asks for it at once.
  const focusedField = (): HTMLInputElement | HTMLTextAreaElement | undefined => {
    let a: Element | null = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    if (a instanceof HTMLTextAreaElement) return a;
    if (
      a instanceof HTMLInputElement &&
      !/^(checkbox|radio|button|submit|reset|image|file|range|color)$/.test(a.type)
    )
      return a;
    return undefined;
  };
  // The agent's own typing: a field the agent typed into keeps the value it left;
  // the change event when it loses focus later is not the person's, unless the value changed since.
  const agentTyped = new WeakMap<Element, string>();
  document.addEventListener(
    'input',
    (e) => {
      const t = e.target as HTMLInputElement;
      if (w.__pbAgentActing && t && typeof t.value === 'string') agentTyped.set(t, t.value);
    },
    true,
  );
  const byAgent = (el: Element) => {
    const v = (el as HTMLInputElement).value;
    return agentTyped.has(el) && agentTyped.get(el) === v;
  };
  // The person's own text since the recording started: a field's text is recorded only when the
  // person changed it (an input the agent did not make) after the start. Text typed before the
  // start, before this recorder was on the page, or by the agent is never recorded. Each start is
  // a new generation; a field remembers the generation of the person's last input into it.
  let recGen = 0;
  const personTyped = new WeakMap<Element, number>();
  document.addEventListener(
    'input',
    (e) => {
      if (e.isTrusted && !w.__pbAgentActing) personTyped.set(e.target as Element, recGen);
    },
    true,
  );
  const typedSinceStart = (el: Element) => personTyped.get(el) === recGen;
  /** The recording state the Workbench sent; a start (off to on) begins a new generation. */
  let recSeen: boolean | undefined;
  const recordingIs = (on: boolean) => {
    if (recSeen === false && on) recGen++;
    recSeen = on;
  };
  // Shared control: while the agent drives, the person's input on the page is held back (in the
  // top page and in every frame, R9-2). The agent's own input is marked with __pbAgentActing.
  const SHIELDED = [
    'pointerdown',
    'mousedown',
    'mouseup',
    'click',
    'dblclick',
    'keydown',
    'keyup',
    'input',
    'wheel',
    // Text that arrives without keys: IME and dictation, paste, drag and drop.
    'beforeinput',
    'paste',
    'drop',
    'compositionstart',
  ];
  const textOf = (el: Element | null): string | undefined => {
    if (!el) return undefined;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
    return (el as HTMLElement).isContentEditable ? el.innerHTML : undefined;
  };
  const setText = (el: Element, v: string) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.value !== v) el.value = v;
    } else if ((el as HTMLElement).isContentEditable && el.innerHTML !== v) el.innerHTML = v;
  };
  const installShield = (shielded: () => boolean, inOverlay: (e: Event) => boolean) => {
    // An input method's composition cannot be cancelled: the field's text is kept, focus
    // leaves the field (which ends the composition), and whatever was composed is taken back out.
    // These run before the blocking listeners below, which stop the events for everything else.
    const held = new WeakMap<Element, string>();
    window.addEventListener(
      'compositionstart',
      (e) => {
        if (!shielded() || inOverlay(e)) return;
        const t = e.target as HTMLElement;
        const v = textOf(t);
        if (v === undefined) return;
        held.set(t, v);
        setTimeout(() => t.blur?.(), 0);
      },
      true,
    );
    for (const type of ['compositionupdate', 'compositionend', 'input']) {
      window.addEventListener(
        type,
        (e) => {
          const t = e.target as Element;
          if (!held.has(t)) return;
          setText(t, held.get(t)!);
          if (type === 'compositionend' || (type === 'input' && !(e as InputEvent).isComposing))
            setTimeout(() => {
              if (held.has(t)) setText(t, held.get(t)!);
              held.delete(t);
            }, 30);
        },
        true,
      );
    }
    for (const type of SHIELDED) {
      window.addEventListener(
        type,
        (e) => {
          if (shielded() && !inOverlay(e)) {
            e.preventDefault();
            e.stopImmediatePropagation();
          }
        },
        { capture: true, passive: false },
      );
    }
  };
  // A child frame gets no panel (round 8, R8-3: a second bar was drawn inside iframes), only the
  // recorder: the person's clicks, changes and keys there are sent up as recorded actions, and the
  // Workbench keeps them only while it records. The element is looked up in this frame.
  if (window !== window.top) {
    // Only in the frame's isolated world (frameworld.ts): a frame sandboxed without scripts runs
    // none in its own world, and two recorders would send everything twice.
    if (!w.__pbIsolated) return;
    // Each frame carries its own flag: the Workbench sets it in every frame while the agent acts,
    // since a frame from another origin cannot read the top page's.
    const agentActing = () => !!w.__pbAgentActing;
    // Who drives, sent by the Workbench to every frame (R9-2: the shield held only the top page).
    let control = '';
    w.__pbFromHost = (msg: any) => {
      if (msg?.type !== 'state') return;
      if (typeof msg.control === 'string') control = msg.control;
      if (typeof msg.recording === 'boolean') recordingIs(msg.recording);
    };
    installShield(
      () => control === 'agent' && !agentActing(),
      () => false,
    );
    const els: Element[] = [];
    w.__pbRecEls = els;
    const keep = (el: Element) => els.push(el) - 1;
    const flushed = new WeakMap<Element, string>();
    const FRAME_CLICKABLE =
      'a[href], button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [onclick]';
    document.addEventListener(
      'click',
      (e) => {
        if (!e.isTrusted || agentActing()) return;
        const hit = (e.target as Element).closest?.(FRAME_CLICKABLE);
        if (hit) send({ type: 'rec', action: 'click', el: keep(hit), frame: true });
      },
      true,
    );
    document.addEventListener(
      'change',
      (e) => {
        if (!e.isTrusted || agentActing()) return;
        const el = e.target as HTMLInputElement;
        const tag = el.tagName.toLowerCase();
        if (tag === 'select')
          send({
            type: 'rec',
            action: 'select',
            el: keep(el),
            value: (el as unknown as HTMLSelectElement).selectedOptions[0]?.textContent?.trim(),
            frame: true,
          });
        else if (el.type === 'checkbox' || el.type === 'radio')
          send({ type: 'rec', action: el.checked ? 'check' : 'uncheck', el: keep(el), frame: true });
        else if (flushed.get(el) !== el.value && typedSinceStart(el) && !byAgent(el))
          send({
            type: 'rec',
            action: 'fill',
            el: keep(el),
            value: secret(el) ? '{{secret:value}}' : el.value,
            frame: true,
          });
      },
      true,
    );
    // Enter, Escape and Tab, with the field's text recorded first, as in the top page.
    document.addEventListener(
      'keydown',
      (e) => {
        if (!e.isTrusted || agentActing()) return;
        if (e.key !== 'Enter' && e.key !== 'Escape' && e.key !== 'Tab') return;
        const t = e.target as HTMLInputElement;
        const typed =
          (t instanceof HTMLInputElement &&
            !/^(checkbox|radio|button|submit|reset|image|file|range|color)$/.test(t.type)) ||
          t instanceof HTMLTextAreaElement;
        if (
          typed &&
          t.value !== t.defaultValue &&
          flushed.get(t) !== t.value &&
          typedSinceStart(t) &&
          !byAgent(t)
        ) {
          flushed.set(t, t.value);
          send({
            type: 'rec',
            action: 'fill',
            el: keep(t),
            value: secret(t) ? '{{secret:value}}' : t.value,
            frame: true,
          });
        }
        send({ type: 'rec', action: 'press', key: e.key, el: keep(t), frame: true });
      },
      true,
    );
    // A recording's stop: the text typed into the focused field and not sent yet.
    w.__pbRecFlush = () => {
      if (agentActing()) return;
      const t = focusedField();
      if (!t || t.value === t.defaultValue || flushed.get(t) === t.value || !typedSinceStart(t) || byAgent(t))
        return;
      flushed.set(t, t.value);
      send({
        type: 'rec',
        action: 'fill',
        el: keep(t),
        value: secret(t) ? '{{secret:value}}' : t.value,
        frame: true,
      });
    };
    w.__pbOverlay = { frame: true };
    // The Workbench answers with who drives now.
    send({ type: 'ready', frame: true });
    return;
  }
  const host = document.createElement('div');
  host.setAttribute('data-pb-overlay', '');
  host.style.cssText =
    'all:initial;position:fixed;inset:0;width:auto;height:auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none;z-index:2147483647';
  // Closed by default, so nothing outside PlayBlocks (the page's scripts, locators) can reach
  // inside; PlayBlocks' own tests and debugging set window.__pbOverlayOpen first to open it.
  const root = host.attachShadow({ mode: w.__pbOverlayOpen ? 'open' : 'closed' });
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font: 13px/1.4 system-ui, sans-serif; }
    .panel { position: fixed; right: 16px; bottom: 16px; width: 320px; max-height: 90vh; min-width: 240px; min-height: 34px; display: flex; flex-direction: column; background: #fff; color: #1d2433; border: 1px solid #ccd3e0; border-radius: 10px; box-shadow: 0 8px 24px rgba(20,30,60,.18); pointer-events: auto; overflow: hidden; resize: both; }
    .panel.min { height: auto !important; min-height: 0; resize: none; }
    .panel.min .body { display: none; }
    .panel.away { display: none; }
    .panel.popped { position: static; width: 100% !important; height: 100vh !important; max-height: none; border: 0; border-radius: 0; resize: none; box-shadow: none; }
    .bar { display: flex; align-items: center; gap: 6px; padding: 6px 10px; background: #1d2433; color: #fff; cursor: grab; user-select: none; touch-action: none; }
    .bar.dragging { cursor: grabbing; }
    .bar .icon { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.35); padding: 0 6px; font-size: 12px; }
    .chip { position: fixed; right: 16px; bottom: 16px; background: #1d2433; color: #fff; border-radius: 16px; padding: 4px 6px 4px 12px; display: flex; gap: 8px; align-items: center; pointer-events: auto; box-shadow: 0 4px 12px rgba(0,0,0,.2); }
    .chip button { background: #fff; color: #1d2433; border-radius: 12px; }
    .chip[hidden] { display: none; }
    .palette { padding: 0 8px 8px; display: flex; flex-direction: column; gap: 4px; max-height: 30vh; overflow: auto; }
    .palette:empty { display: none; }
    .pal { display: flex; align-items: center; gap: 4px; border: 1px solid #ccd3e0; border-radius: 12px; padding: 2px 4px 2px 8px; background: #f5f7fc; }
    .pal span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pal button { padding: 0 5px; font-size: 11px; }
    .mag { position: fixed; pointer-events: none; }
    .mag .reticle { position: absolute; border: 2px solid #e5484d; box-sizing: content-box; cursor: move; pointer-events: auto; background: transparent; touch-action: none; }
    .mag canvas { position: absolute; border: 3px solid #2f5bd3; border-radius: 50%; background: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.25); }
    .fcur { position: fixed; width: 22px; height: 22px; pointer-events: none; animation: pbglide 2.6s ease-in-out infinite; }
    .ripple { position: fixed; width: 28px; height: 28px; margin: -14px 0 0 -14px; border-radius: 50%; border: 3px solid #e5484d; pointer-events: none; animation: pbripple 2.6s ease-out infinite; }
    @keyframes pbglide { 0% { transform: translate(-110px, -80px); opacity: 0; } 12% { opacity: 1; } 50% { transform: translate(0, 0); } 100% { transform: translate(0, 0); opacity: 1; } }
    @keyframes pbripple { 0%, 52% { transform: scale(0.2); opacity: 0; } 58% { opacity: 0.9; } 100% { transform: scale(2.4); opacity: 0; } }
    .caret { position: fixed; width: 2px; background: #e5484d; pointer-events: none; animation: pbblink 1s steps(1) infinite; }
    .ghost { position: fixed; pointer-events: none; color: rgba(29,36,51,.45); font: inherit; white-space: nowrap; overflow: hidden; }
    @keyframes pbblink { 50% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .fcur, .ripple, .caret { animation: none; } }
    .comment .doit { display: block; margin-top: 6px; background: #2f5bd3; color: #fff; border-color: #2f5bd3; }
    .bar b { flex: 1; }
    .badge { background: #e5484d; color: #fff; border-radius: 9px; padding: 0 6px; font-size: 11px; }
    .badge:empty { display: none; }
    .body { display: flex; flex-direction: column; min-height: 0; flex: 1; }
    .log { flex: 1; overflow: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; min-height: 60px; max-height: 40vh; }
    .panel.sized .log, .panel.popped .log { max-height: none; }
    .msg { padding: 6px 8px; border-radius: 8px; max-width: 90%; white-space: pre-wrap; }
    .msg.agent { background: #eef2fb; align-self: flex-start; }
    .msg.person { background: #dcf3e5; align-self: flex-end; }
    .card { border: 1px solid #ccd3e0; border-radius: 8px; padding: 8px; background: #fffdf5; }
    .card button { margin: 4px 4px 0 0; }
    .row { display: flex; gap: 6px; padding: 8px; border-top: 1px solid #e3e6ec; }
    .row input { flex: 1; padding: 5px 7px; border: 1px solid #ccd3e0; border-radius: 6px; }
    button { padding: 4px 9px; border: 1px solid #ccd3e0; background: #fff; border-radius: 6px; cursor: pointer; }
    .tools { display: flex; gap: 6px; padding: 0 8px 8px; flex-wrap: wrap; }
    .tools button.on { background: #1d2433; color: #fff; }
    .place { position: fixed; pointer-events: none; }
    .hl { outline: 3px solid #2f5bd3; outline-offset: 2px; border-radius: 4px; }
    .border { border: 3px dashed #e5484d; border-radius: 6px; }
    .label { background: #2f5bd3; color: #fff; padding: 2px 8px; border-radius: 6px; white-space: nowrap; }
    .arrow { font-size: 28px; color: #e5484d; }
    .dim { background: rgba(10,15,30,.55); }
    .num { width: 24px; height: 24px; border-radius: 12px; background: #e5484d; color: #fff; text-align: center; line-height: 24px; font-weight: 700; }
    .comment { background: #fffdf0; border: 1px solid #e2c766; border-radius: 8px; padding: 6px 8px; max-width: 240px; box-shadow: 0 4px 12px rgba(0,0,0,.12); pointer-events: none; }
    .comment button { pointer-events: auto; }
    .lens { border: 3px solid #2f5bd3; border-radius: 50%; overflow: hidden; background: #fff; }
    .checklist { position: fixed; left: 16px; bottom: 16px; width: 260px; background: #fff; border: 1px solid #ccd3e0; border-radius: 10px; padding: 8px 10px; pointer-events: auto; box-shadow: 0 8px 24px rgba(20,30,60,.18); }
    .shield { position: fixed; inset: 0; pointer-events: none; outline: 4px solid rgba(47,91,211,.5); outline-offset: -4px; }
    .banner { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); background: #1d2433; color: #fff; padding: 6px 12px; border-radius: 8px; pointer-events: auto; display: flex; gap: 10px; align-items: center; }
    .banner button { background: #fff; color: #1d2433; }
      .checklist .item { display: block; }
`;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const st = document.createElement('style');
    st.textContent = CSS;
    root.appendChild(st);
  }

  type Kids = (Node | string | null | undefined | false)[];
  const h = (tag: string, attrs: Record<string, string | boolean | undefined> = {}, ...kids: Kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'text') el.textContent = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const k of kids) if (k) el.append(k);
    return el;
  };
  const at = (el: HTMLElement, x: number, y: number, wd?: number, ht?: number) => {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (wd !== undefined) el.style.width = `${Math.max(0, wd)}px`;
    if (ht !== undefined) el.style.height = `${Math.max(0, ht)}px`;
    return el;
  };

  const layer = h('div', { class: 'layer', id: 'pb-layer' });
  const panel = h(
    'div',
    { class: 'panel min', id: 'pb-panel' },
    h(
      'div',
      { class: 'bar', id: 'pb-bar' },
      h('b', { text: 'PlayBlocks' }),
      h('span', { class: 'badge', id: 'pb-badge' }),
      h('span', { id: 'pb-who' }),
      h('button', {
        class: 'icon',
        id: 'pb-pop',
        type: 'button',
        title: 'Pop the chat out into its own window',
        text: '⧉',
      }),
    ),
    h(
      'div',
      { class: 'body' },
      h('div', { class: 'log', id: 'pb-log' }),
      h(
        'div',
        { class: 'tools' },
        h('button', { id: 'pb-point', type: 'button', text: 'Point at element' }),
        h('button', { id: 'pb-rec', type: 'button', text: 'Record' }),
        h('button', {
          id: 'pb-mag',
          type: 'button',
          text: 'Magnifier',
          title: 'A lens you drag over the page: it shows the spot under its square, enlarged',
        }),
        h('button', {
          id: 'pb-pick',
          type: 'button',
          text: 'Pick elements',
          title: 'Each element you click joins the palette below, for later steps',
        }),
      ),
      h('div', { class: 'palette', id: 'pb-palette' }),
      h(
        'div',
        { class: 'row' },
        h('input', { id: 'pb-live', placeholder: 'Try a step, e.g. click the "Save" Button' }),
        h('button', { id: 'pb-run', type: 'button', text: 'Run' }),
      ),
      h(
        'div',
        { class: 'row' },
        h('input', { id: 'pb-text', placeholder: 'Message' }),
        h('button', { id: 'pb-send', type: 'button', text: 'Send' }),
      ),
    ),
  );
  const chip = h(
    'div',
    { class: 'chip', id: 'pb-chip', hidden: true },
    'PlayBlocks chat is in its own window',
    h('button', { id: 'pb-dock', type: 'button', text: 'Back' }),
  );
  root.append(layer, panel, chip);
  // The panel may live in a pop-out window: look inside it first.
  const $ = (id: string) => (panel.querySelector(`#${id}`) ?? root.getElementById(id)) as HTMLElement;
  const refs = () => w[Symbol.for('playblocks.refs')] as { byRef: Map<string, Element> } | undefined;
  const state = {
    msgs: [] as {
      id: string;
      from: string;
      text: string;
      read?: boolean;
      file?: { name: string; url: string };
    }[],
    placements: [] as {
      kind: string;
      ref?: string;
      text?: string;
      n?: number;
      items?: { text: string; done?: boolean }[];
      id: string;
      lost?: boolean;
    }[],
    pointing: false,
    // Recording survives a reload at once: before the Workbench's state arrives, the first keys
    // on the new page were not recorded (1 in 8 runs in the Windows HCR, round 4).
    recording: (() => {
      try {
        return sessionStorage.getItem('__pb_rec') === '1';
      } catch {
        return false;
      }
    })(),
    control: '' as string,
    picking: false,
    palette: [] as {
      id: string;
      phrase?: string;
      role: string;
      name: string;
      attrs: Record<string, string>;
    }[],
    walkTarget: '' as string,
    walkAction: '' as string,
  };

  // Typing in the panel never reaches the page's own shortcuts, and pointing, clicking,
  // scrolling or focusing PlayBlocks' own UI never reaches the page's handlers either (a page's
  // "click outside closes the menu", drag libraries, focus traps). In older builds those events
  // reached the page and could break it. PlayBlocks' own page listeners run in the capture phase,
  // before this, and skip events from the overlay themselves.
  for (const type of [
    'keydown',
    'keyup',
    'keypress',
    'beforeinput',
    'input',
    'change',
    'paste',
    'copy',
    'cut',
    'pointerdown',
    'pointerup',
    'pointermove',
    'pointercancel',
    'pointerover',
    'pointerout',
    'mousedown',
    'mouseup',
    'mousemove',
    'mouseover',
    'mouseout',
    'click',
    'dblclick',
    'auxclick',
    'contextmenu',
    'wheel',
    'touchstart',
    'touchmove',
    'touchend',
    'focusin',
    'focusout',
    'dragstart',
    'drop',
    'selectstart',
  ]) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }

  const isOpen = () => !panel.classList.contains('min');
  const markRead = () => {
    if (!isOpen()) return;
    const ids = state.msgs.filter((m) => m.from === 'agent' && !m.read).map((m) => m.id);
    if (!ids.length) return;
    for (const m of state.msgs) if (ids.includes(m.id)) m.read = true;
    send({ type: 'read', ids });
    renderBadge();
  };
  const renderBadge = () => {
    const n = state.msgs.filter((m) => m.from === 'agent' && !m.read).length;
    $('pb-badge').textContent = n ? String(n) : '';
  };
  const renderLog = () => {
    const log = $('pb-log');
    const cards = [...log.querySelectorAll('.card')];
    log.replaceChildren(
      ...state.msgs.map((m) => {
        const el = h('div', { class: `msg ${m.from}`, 'data-id': m.id }, m.text);
        if (m.file)
          el.append(h('br'), h('a', { href: m.file.url, download: m.file.name, text: m.file.name }));
        return el;
      }),
      ...cards,
    );
    log.scrollTop = 1e9;
    renderBadge();
  };
  const toggle = () => {
    panel.classList.toggle('min');
    $('pb-log').scrollTop = 1e9; // a hidden log could not scroll; show the latest now
    markRead();
    refit();
  };
  // An open panel fits on screen whole, so its composer and resize corner can be reached, however
  // far its bar was dragged while closed. Checked on opening and on resizing.
  // A closed panel is just its bar, and the bar stays on screen too: a window made smaller
  // while it was closed must not leave it out of reach.
  const refit = () => {
    if (!panel.style.left || panel.classList.contains('popped')) return;
    const r = panel.getBoundingClientRect();
    const x = Math.min(Math.max(0, r.left), Math.max(0, innerWidth - r.width));
    const y = Math.min(Math.max(0, r.top), Math.max(0, innerHeight - r.height));
    if (Math.round(x) !== Math.round(r.left) || Math.round(y) !== Math.round(r.top)) {
      panel.style.left = `${Math.round(x)}px`;
      panel.style.top = `${Math.round(y)}px`;
    }
  };
  window.addEventListener('resize', () => refit());
  // ---- moving, sizing and popping out the panel (Phase 36) ----
  // Dragged by its title bar (a press that does not move toggles it), resized from its corner;
  // both are kept for the session.
  const KEY = '__pb_panel';
  const saved = (): { x?: number; y?: number; w?: number; h?: number } => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    } catch {
      return {};
    }
  };
  const save = (patch: Record<string, number>) => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...saved(), ...patch }));
    } catch {}
  };
  const placePanel = (x: number, y: number) => {
    const bw = panel.offsetWidth || 320;
    const cx = Math.round(Math.min(Math.max(0, x), Math.max(0, innerWidth - Math.min(bw, 80))));
    const cy = Math.round(Math.min(Math.max(0, y), Math.max(0, innerHeight - 34)));
    panel.style.left = `${cx}px`;
    panel.style.top = `${cy}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    return { x: cx, y: cy };
  };
  {
    const st = saved();
    if (st.w) panel.style.width = `${st.w}px`;
    if (st.h) {
      panel.style.height = `${st.h}px`;
      panel.classList.add('sized');
    }
    if (st.x !== undefined && st.y !== undefined) placePanel(st.x, st.y);
    refit();
  }
  let drag: { id: number; x0: number; y0: number; left: number; top: number; moved: boolean } | null = null;
  const bar = $('pb-bar');
  bar.addEventListener('pointerdown', (e) => {
    const pe = e as PointerEvent;
    if (pe.button !== 0 || (pe.target as Element).closest('button') || panel.classList.contains('popped'))
      return;
    const r = panel.getBoundingClientRect();
    drag = { id: pe.pointerId, x0: pe.clientX, y0: pe.clientY, left: r.left, top: r.top, moved: false };
    try {
      bar.setPointerCapture(pe.pointerId);
    } catch {}
  });
  bar.addEventListener('pointermove', (e) => {
    const pe = e as PointerEvent;
    if (!drag || pe.pointerId !== drag.id) return;
    const dx = pe.clientX - drag.x0;
    const dy = pe.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    bar.classList.add('dragging');
    placePanel(drag.left + dx, drag.top + dy);
  });
  const endDrag = (e: Event) => {
    const d = drag;
    drag = null;
    bar.classList.remove('dragging');
    if (!d) return;
    if (!d.moved) {
      if (e.type === 'pointerup') toggle();
      return;
    }
    // An open panel ends its drag whole on screen; the 80 px rule is for the bar alone.
    refit();
    const r = panel.getBoundingClientRect();
    save({ x: Math.round(r.left), y: Math.round(r.top) });
  };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  // Keyboard: Enter or Space on the focused bar toggles it too.
  bar.setAttribute('tabindex', '0');
  bar.setAttribute('role', 'button');
  bar.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if ((k === 'Enter' || k === ' ') && e.target === bar) {
      e.preventDefault();
      toggle();
    }
  });
  // A size the person gave it by the corner is kept; a minimised panel keeps its last size.
  if (typeof ResizeObserver === 'function') {
    let last = '';
    new ResizeObserver(() => {
      // Grown by new messages or a question card: still whole on screen.
      refit();
      if (panel.classList.contains('min') || panel.classList.contains('popped')) return;
      if (!panel.style.height && !panel.style.width) return;
      const now = `${panel.offsetWidth}x${panel.offsetHeight}`;
      if (now === last) return;
      last = now;
      panel.classList.toggle('sized', !!panel.style.height);
      save({ w: panel.offsetWidth, ...(panel.style.height ? { h: panel.offsetHeight } : {}) });
    }).observe(panel);
  }
  addEventListener(
    'resize',
    () => {
      if (panel.style.left && !panel.classList.contains('popped'))
        placePanel(panel.offsetLeft, panel.offsetTop);
    },
    { passive: true },
  );
  // Pop out: the panel itself moves into an always-on-top window (Document Picture-in-Picture);
  // where the browser lacks it, the Workbench opens its chat window and a small chip stays here.
  let pip: Window | null = null;
  const dockHere = () => {
    if (pip) {
      const p = pip;
      pip = null;
      try {
        p.close();
      } catch {}
    }
    root.append(panel);
    panel.classList.remove('popped', 'away');
    chip.hidden = true;
    $('pb-pop').textContent = '⧉';
    $('pb-pop').title = 'Pop the chat out into its own window';
    $('pb-log').scrollTop = 1e9;
  };
  const popOut = async () => {
    const dpip = (w as { documentPictureInPicture?: { requestWindow(o: object): Promise<Window> } })
      .documentPictureInPicture;
    if (dpip) {
      try {
        const win = await dpip.requestWindow({ width: Math.max(300, panel.offsetWidth), height: 520 });
        pip = win;
        try {
          const sheet = new (win as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet();
          sheet.replaceSync(`${CSS}\nbody { margin: 0; }`);
          win.document.adoptedStyleSheets = [sheet];
        } catch {
          const st = win.document.createElement('style');
          st.textContent = CSS;
          win.document.head.append(st);
        }
        win.document.title = 'PlayBlocks chat';
        panel.classList.remove('min');
        panel.classList.add('popped');
        win.document.body.append(panel);
        $('pb-pop').textContent = '⤓';
        $('pb-pop').title = 'Back into the page';
        // Closing the window brings the panel back.
        win.addEventListener('pagehide', () => {
          if (pip === win) {
            pip = null;
            dockHere();
          }
        });
        send({ type: 'popped', how: 'window' });
        return;
      } catch {
        // No user gesture or not allowed: the Workbench's window instead.
      }
    }
    panel.classList.add('away');
    chip.hidden = false;
    send({ type: 'popout' });
  };
  $('pb-pop').addEventListener('click', () => {
    if (pip) {
      dockHere();
      send({ type: 'dock' });
    } else void popOut();
  });
  $('pb-dock').addEventListener('click', () => {
    dockHere();
    send({ type: 'dock' });
  });
  const sendText = () => {
    const t = ($('pb-text') as HTMLInputElement).value.trim();
    if (!t) return;
    ($('pb-text') as HTMLInputElement).value = '';
    send({ type: 'chat', text: t });
  };
  $('pb-send').addEventListener('click', sendText);
  $('pb-text').addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') sendText();
  });
  $('pb-run').addEventListener('click', () => {
    const s = ($('pb-live') as HTMLInputElement).value.trim();
    if (s) send({ type: 'live', sentence: s });
  });
  $('pb-point').addEventListener('click', () => {
    state.pointing = !state.pointing;
    $('pb-point').classList.toggle('on', state.pointing);
    document.documentElement.style.cursor = state.pointing ? 'crosshair' : '';
  });
  $('pb-rec').addEventListener('click', () => send({ type: state.recording ? 'rec-stop' : 'rec-start' }));

  // ---- picking elements into the palette (Phase 37) ----
  const setPicking = (on: boolean) => {
    state.picking = on;
    $('pb-pick').classList.toggle('on', on);
    $('pb-pick').textContent = on ? 'Done picking' : 'Pick elements';
    document.documentElement.style.cursor = on ? 'copy' : '';
  };
  $('pb-pick').addEventListener('click', () => setPicking(!state.picking));
  const attrsOf = (el: Element) => {
    const out: Record<string, string> = {};
    for (const a of Array.from(el.attributes)) out[a.name] = a.value.slice(0, 200);
    const v = (el as HTMLInputElement).value;
    if (typeof v === 'string' && !secret(el)) out.value = v.slice(0, 200);
    else if (typeof v === 'string') out.value = '(hidden)';
    out.text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
    return out;
  };
  const copyText = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = t;
      root.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {}
      ta.remove();
      return ok;
    }
  };
  const renderPalette = () => {
    $('pb-palette').replaceChildren(
      ...state.palette.map((it) => {
        const label = it.phrase ?? `${it.role} "${it.name}"`;
        const attrs = Object.entries(it.attrs)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        return h(
          'div',
          { class: 'pal', 'data-pal': it.id, title: attrs },
          h('span', { text: label }),
          h('button', {
            type: 'button',
            'data-copy': label,
            title: 'Copy it as a step says it',
            text: 'Copy',
          }),
          h('button', { type: 'button', 'data-unpick': it.id, title: 'Remove it', text: '×' }),
        );
      }),
    );
  };
  $('pb-palette').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.copy !== undefined)
      void copyText(t.dataset.copy).then((ok) => {
        t.textContent = ok ? 'Copied' : 'Copy failed';
        setTimeout(() => (t.textContent = 'Copy'), 1200);
      });
    if (t.dataset.unpick) send({ type: 'unpick', id: t.dataset.unpick });
  });

  // ---- the magnifier: drag its square; the lens beside it shows that spot enlarged ----
  const MAG = { r: 40, lens: 170 };
  const reticle = h('div', {
    class: 'reticle',
    id: 'pb-reticle',
    title: 'Drag me over what you want to see',
  });
  const lensCanvas = document.createElement('canvas');
  lensCanvas.id = 'pb-lens';
  lensCanvas.width = MAG.lens;
  lensCanvas.height = MAG.lens;
  const mag = h('div', { class: 'mag', id: 'pb-magbox', hidden: true }, reticle, lensCanvas);
  root.append(mag);
  const magAt = { x: innerWidth / 2, y: innerHeight / 2 };
  let lastZoom = 0;
  let zoomTimer = 0;
  const askZoom = () => {
    const now = Date.now();
    clearTimeout(zoomTimer);
    if (now - lastZoom < 90) {
      zoomTimer = setTimeout(askZoom, 90) as unknown as number;
      return;
    }
    lastZoom = now;
    send({ type: 'zoom', x: Math.round(magAt.x), y: Math.round(magAt.y), r: MAG.r });
  };
  const layoutMag = () => {
    const d = MAG.r * 2;
    const x = Math.min(Math.max(MAG.r, magAt.x), innerWidth - MAG.r);
    const y = Math.min(Math.max(MAG.r, magAt.y), innerHeight - MAG.r);
    magAt.x = x;
    magAt.y = y;
    // The square's border sits just outside the spot that is magnified, so it never shows in it.
    reticle.style.left = `${x - MAG.r - 2}px`;
    reticle.style.top = `${y - MAG.r - 2}px`;
    reticle.style.width = `${d}px`;
    reticle.style.height = `${d}px`;
    // The lens sits beside the square, never over it: right and up, flipped near an edge.
    const right = x + MAG.r + 14 + MAG.lens <= innerWidth;
    const lx = right ? x + MAG.r + 14 : x - MAG.r - 14 - MAG.lens;
    const ly = Math.min(Math.max(0, y - MAG.lens / 2), innerHeight - MAG.lens);
    lensCanvas.style.left = `${lx}px`;
    lensCanvas.style.top = `${ly}px`;
  };
  let magDrag: { id: number; dx: number; dy: number } | null = null;
  reticle.addEventListener('pointerdown', (e) => {
    const pe = e as PointerEvent;
    // No text selection or native drag, which would cancel the capture mid-drag.
    pe.preventDefault();
    magDrag = { id: pe.pointerId, dx: magAt.x - pe.clientX, dy: magAt.y - pe.clientY };
    try {
      reticle.setPointerCapture(pe.pointerId);
    } catch {}
  });
  // A fast drag can outrun the reticle: the window follows the same pointer too.
  const followMag = (e: Event) => {
    const pe = e as PointerEvent;
    if (!magDrag || pe.pointerId !== magDrag.id) return;
    magAt.x = pe.clientX + magDrag.dx;
    magAt.y = pe.clientY + magDrag.dy;
    layoutMag();
    askZoom();
  };
  window.addEventListener('pointermove', followMag, true);
  window.addEventListener('pointerup', () => endMag(), true);
  reticle.addEventListener('pointermove', (e) => {
    const pe = e as PointerEvent;
    if (!magDrag || pe.pointerId !== magDrag.id) return;
    magAt.x = pe.clientX + magDrag.dx;
    magAt.y = pe.clientY + magDrag.dy;
    layoutMag();
    askZoom();
  });
  const endMag = () => {
    if (!magDrag) return;
    magDrag = null;
    lastZoom = 0;
    askZoom();
  };
  reticle.addEventListener('pointerup', endMag);
  reticle.addEventListener('pointercancel', endMag);
  const setMag = (on: boolean) => {
    mag.hidden = !on;
    $('pb-mag').classList.toggle('on', on);
    if (on) {
      layoutMag();
      lastZoom = 0;
      askZoom();
    }
  };
  $('pb-mag').addEventListener('click', () => setMag(mag.hidden));
  const showZoom = (b64: string) => {
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      // A canvas, not an image: strict pages (img-src) still show it.
      void createImageBitmap(new Blob([bytes], { type: 'image/png' })).then((bmp) => {
        const ctx = lensCanvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, MAG.lens, MAG.lens);
        ctx.drawImage(bmp, 0, 0, MAG.lens, MAG.lens);
        lensCanvas.dataset.shown = String(Date.now());
      });
    } catch {}
  };

  // ---- placements that follow their elements, redrawn only on change ----
  const reported = new Set<string>();
  // A ref from a child frame (f1n3) lives in that frame's own registry.
  const findRef = (win: Window, ref: string, depth = 0): Element | undefined => {
    try {
      const el = (win as any)[Symbol.for('playblocks.refs')]?.byRef.get(ref);
      if (el) return el;
      if (depth > 4) return undefined;
      for (const f of Array.from(win.document.querySelectorAll('iframe, frame'))) {
        const cw = (f as HTMLIFrameElement).contentWindow;
        const x = cw && findRef(cw, ref, depth + 1);
        if (x) return x;
      }
    } catch {
      // another origin: not reachable from here
    }
    return undefined;
  };
  const target = (ref?: string) => {
    const el = ref
      ? (refs()?.byRef.get(ref) ?? (/^f\d/.test(ref) ? findRef(window, ref) : undefined))
      : undefined;
    return el?.isConnected ? el : undefined;
  };
  /** An element's box in the top page's viewport, through any frames it is in. */
  const rectOf = (el: Element): DOMRect => {
    const r = el.getBoundingClientRect();
    let x = r.left;
    let y = r.top;
    let win: Window | null = el.ownerDocument.defaultView;
    while (win && win !== window) {
      const fe = win.frameElement as HTMLElement | null;
      if (!fe) break;
      const fr = fe.getBoundingClientRect();
      x += fr.left + fe.clientLeft;
      y += fr.top + fe.clientTop;
      win = fe.ownerDocument.defaultView;
    }
    return new DOMRect(x, y, r.width, r.height);
  };
  /** Whether a holds b, across shadow roots and frames (contains() stops at both; R8-13). */
  const holds = (a: Node, b: Node | null): boolean => {
    for (let n: Node | null = b; n; ) {
      if (n === a) return true;
      if (n.parentNode) n = n.parentNode;
      else if (n instanceof ShadowRoot || (n as ShadowRoot).host) n = (n as ShadowRoot).host;
      else if (n.nodeType === 9) n = ((n as Document).defaultView?.frameElement as Node | null) ?? null;
      else n = null;
    }
    return false;
  };
  let lastKey = '';
  const drawn = new Map<string, HTMLElement[]>();
  const observed = new Set<Element>();
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule()) : undefined;
  // Settles once Floating UI has placed the last drawing's labels and comments (R9-5: covers and
  // overlaps were measured before they moved).
  let positioned: Promise<unknown> = Promise.resolve();
  const renderPlacements = (force = false): Promise<unknown> => {
    const rects = new Map<string, DOMRect>();
    const parts: string[] = [state.control, String(innerWidth), String(innerHeight)];
    for (const p of state.placements) {
      parts.push(p.id, p.ref ?? '', p.text ?? '', String(p.n ?? ''), JSON.stringify(p.items ?? ''));
      if (p.kind === 'checklist') continue;
      const el = target(p.ref);
      if (!el) {
        parts.push('-');
        // Tell the Workbench once, so it can find the element again or tell the agent.
        const key = `${p.id}:${p.ref}`;
        if (p.ref && !p.lost && !reported.has(key)) {
          reported.add(key);
          send({ type: 'lost', id: p.id, ref: p.ref });
        }
        continue;
      }
      reported.delete(`${p.id}:${p.ref}`);
      if (sizes && !observed.has(el)) {
        observed.add(el);
        sizes.observe(el);
      }
      const r = rectOf(el);
      rects.set(p.id, r);
      parts.push(`${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`);
    }
    const key = parts.join('|');
    if (!force && key === lastKey) return positioned;
    lastKey = key;
    const out: HTMLElement[] = [];
    drawn.clear();
    let pid = '';
    const place = (cls: string, ...kids: Kids) => {
      const el = h('div', { class: `place ${cls}`, 'data-pid': pid }, ...kids);
      drawn.set(pid, [...(drawn.get(pid) ?? []), el]);
      return el;
    };
    for (const p of state.placements) {
      pid = p.id;
      if (p.kind === 'checklist') {
        out.push(
          h(
            'div',
            { class: 'checklist', 'data-pid': p.id },
            h('b', { text: p.text ?? 'Checklist' }),
            ...(p.items ?? []).map((it, i) =>
              h(
                'label',
                { class: 'item' },
                h('input', { type: 'checkbox', 'data-pid': p.id, 'data-i': String(i), checked: !!it.done }),
                ` ${it.text}`,
              ),
            ),
          ),
        );
        continue;
      }
      const r = rects.get(p.id);
      if (!r) continue;
      if (p.kind === 'highlight') out.push(at(place('hl'), r.left, r.top, r.width, r.height));
      if (p.kind === 'border')
        out.push(at(place('border'), r.left - 4, r.top - 4, r.width + 8, r.height + 8));
      if (p.kind === 'label') out.push(at(place('label', p.text ?? ''), r.left, Math.max(0, r.top - 26)));
      if (p.kind === 'arrow') out.push(at(place('arrow', '➜'), r.left - 34, r.top + r.height / 2 - 18));
      if (p.kind === 'badge') out.push(at(place('num', String(p.n ?? 1)), r.left - 12, r.top - 12));
      if (p.kind === 'comment') {
        const card = at(place('comment', p.text ?? ''), r.right + 8, r.top);
        if ((p as { doIt?: boolean }).doIt)
          card.append(h('button', { class: 'doit', type: 'button', 'data-do': p.id, text: 'Do it for me' }));
        out.push(card);
      }
      if (p.kind === 'cursor') {
        // A pretend cursor glides to the element's middle and clicks, again and again.
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const NS = 'http://www.w3.org/2000/svg';
        const svgEl = document.createElementNS(NS, 'svg');
        svgEl.setAttribute('viewBox', '0 0 22 22');
        svgEl.setAttribute('width', '22');
        svgEl.setAttribute('height', '22');
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', 'M2 1 L2 18 L7 13.5 L10.5 21 L13.5 19.6 L10 12.4 L17 12.4 Z');
        path.setAttribute('fill', '#1d2433');
        path.setAttribute('stroke', '#fff');
        path.setAttribute('stroke-width', '1.5');
        svgEl.append(path);
        out.push(at(place('fcur'), cx - 2, cy - 1), at(place('ripple'), cx, cy));
        drawn.get(p.id)![0].append(svgEl);
        if (p.text) out.push(at(place('label', p.text), r.left, Math.max(0, r.bottom + 8)));
      }
      if (p.kind === 'caret') {
        // Where to type: a blinking caret at the start of the field, the text to type shown faintly.
        const pad = Math.min(10, r.width / 4);
        const hgt = Math.min(r.height - 6, 22);
        const y = r.top + (r.height - hgt) / 2;
        out.push(at(place('caret'), r.left + pad, y, 2, hgt));
        if (p.text) {
          const g = at(place('ghost', p.text), r.left + pad + 5, y, Math.max(0, r.width - pad * 2 - 5), hgt);
          g.style.lineHeight = `${hgt}px`;
          out.push(g);
        }
      }
      if (p.kind === 'spotlight') {
        const vw = innerWidth;
        const vh = innerHeight;
        const pad = 6;
        out.push(
          at(place('dim'), 0, 0, vw, r.top - pad),
          at(place('dim'), 0, r.bottom + pad, vw, vh - r.bottom - pad),
          at(place('dim'), 0, r.top - pad, r.left - pad, r.height + pad * 2),
          at(place('dim'), r.right + pad, r.top - pad, vw - r.right - pad, r.height + pad * 2),
        );
      }
      if (p.kind === 'magnifier') {
        const size = 160;
        const lens = at(place('lens'), r.right + 12, r.top - 20, size, size);
        const el = target(p.ref);
        if (el) {
          const clone = el.cloneNode(true) as HTMLElement;
          clone.style.transform = 'scale(2)';
          clone.style.transformOrigin = '0 0';
          clone.style.margin = '40px';
          lens.append(clone);
        }
        out.push(lens);
      }
    }
    if (state.control === 'agent') {
      out.push(
        h('div', { class: 'shield', id: 'pb-shield' }),
        h(
          'div',
          { class: 'banner' },
          'Agent is driving ',
          h('button', { id: 'pb-take', type: 'button', text: 'Take control' }),
        ),
      );
    }
    layer.replaceChildren(...out);
    // Labels and comments stay on screen: Floating UI flips and shifts them when it is loaded.
    const fl = w.pbFloating;
    const moves: Promise<unknown>[] = [];
    if (fl) {
      for (const p of state.placements) {
        if (p.kind !== 'label' && p.kind !== 'comment') continue;
        const el = target(p.ref);
        const box = drawn.get(p.id)?.[0];
        if (!el || !box) continue;
        // Measure at a neutral spot, so the box is not squeezed against the edge first.
        box.style.left = '0px';
        box.style.top = '0px';
        const move = fl
          .computePosition(el, box, {
            strategy: 'fixed',
            placement: p.kind === 'label' ? 'top-start' : 'right-start',
            middleware: [
              fl.offset(p.kind === 'label' ? 4 : 8),
              // The page is the boundary: the overlay's own layer covers the viewport and clips nothing.
              fl.flip({
                boundary: document.documentElement,
                fallbackPlacements:
                  p.kind === 'label' ? ['bottom-start'] : ['left-start', 'bottom-start', 'top-start'],
              }),
              fl.shift({ padding: 4, boundary: document.documentElement }),
            ],
          })
          .then(({ x, y }: { x: number; y: number }) => {
            box.style.left = `${x}px`;
            box.style.top = `${y}px`;
          });
        moves.push(move.catch(() => {}));
      }
    }
    positioned = Promise.all(moves);
    return positioned;
  };
  let pending = 0;
  const schedule = () => {
    if (pending || !state.placements.length) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      renderPlacements();
    });
  };
  addEventListener('scroll', schedule, { capture: true, passive: true });
  addEventListener('resize', schedule, { passive: true });
  // CSS animations and transitions move elements without any event: check cheaply.
  setInterval(schedule, 250);

  layer.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.id === 'pb-take') send({ type: 'take-control' });
    if (t.dataset.do) {
      (t as HTMLButtonElement).disabled = true;
      t.textContent = 'Doing it…';
      send({ type: 'do', pid: t.dataset.do });
    }
  });
  panel.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const ans = t.closest('[data-answer]') as HTMLElement | null;
    if (ans) send({ type: 'answer', qid: ans.dataset.qid, value: ans.dataset.answer });
    const submit = t.closest('[data-submit]') as HTMLElement | null;
    if (submit) {
      const input = panel.querySelector(
        `[data-qinput="${submit.dataset.submit}"]`,
      ) as HTMLInputElement | null;
      if (input?.type === 'file' && input.files?.[0]) {
        const f = input.files[0];
        const r = new FileReader();
        r.onload = () =>
          send({
            type: 'answer',
            qid: submit.dataset.submit,
            value: { name: f.name, data: String(r.result).split(',')[1] },
          });
        r.readAsDataURL(f);
      } else send({ type: 'answer', qid: submit.dataset.submit, value: input?.value ?? '' });
    }
  });
  layer.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.pid && t.dataset.i)
      send({ type: 'check', pid: t.dataset.pid, i: Number(t.dataset.i), done: t.checked });
  });

  // ---- person input on the page: pointing, recording, walkthrough steps ----
  const CLICKABLE =
    'a[href], button, summary, input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="treeitem"], [onclick], [tabindex]:not([tabindex="-1"])';
  const inOverlay = (e: Event) => {
    const path = e.composedPath();
    return path.includes(host) || path.includes(panel);
  };
  installShield(
    () => state.control === 'agent' && !w.__pbAgentActing,
    (e) => inOverlay(e),
  );
  const flushed = new WeakMap<Element, string>();
  const recEls: Element[] = [];
  w.__pbRecEls = recEls;
  const remember = (el: Element) => {
    recEls.push(el);
    return recEls.length - 1;
  };
  document.addEventListener(
    'click',
    (e) => {
      // Only the person's input counts: the agent's own actions are not recorded and do not
      // point or advance a walkthrough.
      if (inOverlay(e) || w.__pbAgentActing) return;
      const el = e.target as Element;
      if (state.picking) {
        e.preventDefault();
        e.stopPropagation();
        send({ type: 'pick', el: remember(el), attrs: attrsOf(el), hint: hintOf(el) });
        return;
      }
      if (state.pointing) {
        e.preventDefault();
        e.stopPropagation();
        state.pointing = false;
        $('pb-point').classList.remove('on');
        document.documentElement.style.cursor = '';
        w.__pbPointed = el;
        send({ type: 'point', el: remember(el) });
        return;
      }
      if (state.walkTarget && (!state.walkAction || state.walkAction === 'click')) {
        const t = refs()?.byRef.get(state.walkTarget);
        if (t && (t === el || t.contains(el))) send({ type: 'did', ref: state.walkTarget });
      }
      if (state.recording) {
        // A click that only focuses a field or toggles a checkbox, radio or dropdown is recorded
        // by its change (enter, check, select), and a click on plain text is not an action.
        // Script-handled elements (a div with a click listener) usually show a pointer cursor.
        let hit = el.closest(CLICKABLE);
        for (let x: Element | null = el, n = 0; !hit && x && n < 5; x = x.parentElement, n++)
          if (getComputedStyle(x).cursor === 'pointer') hit = x;
        const field = el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
        const fieldOwn =
          field && !(field instanceof HTMLInputElement && /^(button|submit|reset|image)$/.test(field.type));
        const labelFor = el.closest('label');
        const labelled = labelFor && (labelFor.control || labelFor.querySelector('input, select, textarea'));
        if (hit && !fieldOwn && !labelled) send({ type: 'rec', action: 'click', el: remember(hit) });
      }
    },
    true,
  );
  document.addEventListener(
    'change',
    (e) => {
      if (inOverlay(e) || w.__pbAgentActing) return;
      const el = e.target as HTMLInputElement;
      const tag = el.tagName.toLowerCase();
      if (state.walkTarget && state.walkAction && state.walkAction !== 'click') {
        const t = refs()?.byRef.get(state.walkTarget);
        const kind =
          tag === 'select' ? 'select' : el.type === 'checkbox' || el.type === 'radio' ? 'check' : 'type';
        if (t && (t === el || t.contains(el)) && kind === state.walkAction)
          send({ type: 'did', ref: state.walkTarget });
      }
      if (!state.recording) return;
      // Already recorded when Tab or Enter left the field (so the steps keep their order).
      if (flushed.get(el) === el.value) return;
      // Text the person did not change since the start, or that the agent typed, is not theirs.
      if (
        tag !== 'select' &&
        el.type !== 'checkbox' &&
        el.type !== 'radio' &&
        (!typedSinceStart(el) || byAgent(el))
      )
        return;
      if (tag === 'select')
        send({
          type: 'rec',
          action: 'select',
          el: remember(el),
          value: (el as unknown as HTMLSelectElement).selectedOptions[0]?.textContent?.trim(),
        });
      else if (el.type === 'checkbox' || el.type === 'radio')
        send({ type: 'rec', action: el.checked ? 'check' : 'uncheck', el: remember(el) });
      else
        send({
          type: 'rec',
          action: 'fill',
          el: remember(el),
          value: secret(el) ? '{{secret:value}}' : el.value,
        });
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (inOverlay(e) || w.__pbAgentActing || !state.recording) return;
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab') {
        // The field's "enter" step is normally recorded on change, which fires after this key:
        // record it first, so "enter ... then press Tab" keeps its order.
        const t = e.target as HTMLInputElement;
        const typed =
          (t instanceof HTMLInputElement &&
            !/^(checkbox|radio|button|submit|reset|image|file|range|color)$/.test(t.type)) ||
          t instanceof HTMLTextAreaElement;
        if (
          typed &&
          t.value !== t.defaultValue &&
          flushed.get(t) !== t.value &&
          typedSinceStart(t) &&
          !byAgent(t)
        ) {
          flushed.set(t, t.value);
          send({
            type: 'rec',
            action: 'fill',
            el: remember(t),
            value: secret(t) ? '{{secret:value}}' : t.value,
          });
        }
        send({ type: 'rec', action: 'press', key: e.key, el: remember(e.target as Element) });
      }
    },
    true,
  );

  // A recording's stop: the text typed into the focused field and not sent yet. The change event
  // that follows when the person leaves the field finds it already sent.
  w.__pbRecFlush = () => {
    if (w.__pbAgentActing || !state.recording) return;
    const t = focusedField();
    if (!t || t.value === t.defaultValue || flushed.get(t) === t.value || !typedSinceStart(t) || byAgent(t))
      return;
    flushed.set(t, t.value);
    send({ type: 'rec', action: 'fill', el: remember(t), value: secret(t) ? '{{secret:value}}' : t.value });
  };

  // ---- messages from the Workbench ----
  w.__pbFromHost = (msg: any) => {
    switch (msg.type) {
      case 'state':
        state.msgs = msg.messages ?? state.msgs;
        state.control = msg.control ?? state.control;
        state.recording = !!msg.recording;
        recordingIs(state.recording);
        if (msg.palette) {
          state.palette = msg.palette;
          renderPalette();
        }
        try {
          sessionStorage.setItem('__pb_rec', state.recording ? '1' : '');
        } catch {}
        $('pb-rec').classList.toggle('on', state.recording);
        $('pb-rec').textContent = state.recording ? 'Stop recording' : 'Record';
        $('pb-who').textContent = state.control ? `${state.control} drives` : '';
        renderLog();
        renderPlacements(true);
        markRead();
        break;
      case 'open':
        panel.classList.remove('min');
        refit();
        $('pb-log').scrollTop = 1e9;
        markRead();
        break;
      case 'question': {
        const q = msg.question;
        // Open questions are sent again after a reload or a navigation: one card each.
        if (panel.querySelector(`[data-q="${q.id}"]`)) break;
        const body: Node[] =
          q.choices?.length > 0
            ? q.choices.map((c: string) =>
                h('button', { type: 'button', 'data-qid': q.id, 'data-answer': c, text: c }),
              )
            : [
                h(
                  'input',
                  q.input === 'file'
                    ? { 'data-qinput': q.id, type: 'file' }
                    : { 'data-qinput': q.id, placeholder: 'Answer' },
                ),
                h('button', { type: 'button', 'data-submit': q.id, text: 'Send' }),
              ];
        const card = h('div', { class: 'card', 'data-q': q.id }, h('div', { text: q.text }), ...body);
        $('pb-log').append(card);
        panel.classList.remove('min');
        // Opened where it was left, maybe off screen after a reload or a smaller window.
        refit();
        // Show the new card (after opening the panel: a hidden log cannot scroll). Below a long
        // chat it sat under the panel's buttons, where a click landed on them instead.
        $('pb-log').scrollTop = 1e9;
        break;
      }
      case 'answered':
        panel.querySelector(`[data-q="${msg.qid}"]`)?.remove();
        break;
      case 'zoomed':
        if (!mag.hidden) showZoom(String(msg.data));
        break;
      case 'docked':
        // The chat window was put back (its button, or closing it): the panel returns, also from
        // a Picture-in-Picture window.
        if (pip || panel.classList.contains('away')) dockHere();
        break;
      case 'place':
        // A placement made on another page is not drawn here (R8-9: a label re-anchored itself
        // to whatever had the same ref on the next page).
        state.placements = (msg.placements as { away?: boolean }[]).filter((p) => !p.away) as never;
        renderPlacements(true);
        break;
      case 'walk':
        state.walkTarget = msg.ref ?? '';
        state.walkAction = msg.action ?? '';
        break;
      case 'point':
        state.pointing = true;
        $('pb-point').classList.add('on');
        document.documentElement.style.cursor = 'crosshair';
        break;
    }
  };

  // ---- staying on top: the top layer, and inside an open modal dialog ----
  const canPop = typeof (host as any).showPopover === 'function';
  if (canPop) host.setAttribute('popover', 'manual');
  const modal = () => {
    try {
      const open = [...document.querySelectorAll('dialog:modal')];
      return open[open.length - 1] as HTMLElement | undefined;
    } catch {
      return undefined;
    }
  };
  const raise = () => {
    if (!canPop || !host.isConnected) return;
    try {
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch {}
  };
  const mountPoint = () => modal() ?? document.body ?? document.documentElement;
  const ensureMounted = () => {
    const want = mountPoint();
    if (host.parentNode !== want || !host.isConnected) {
      want.appendChild(host);
      raise();
    } else if (canPop && !host.matches(':popover-open')) raise();
    schedule();
  };
  let checking = 0;
  const changed = () => {
    if (checking) return;
    checking = requestAnimationFrame(() => {
      checking = 0;
      ensureMounted();
      renderPlacements();
    });
  };
  // Whether each placement can be seen, why not, and which other placements it overlaps.
  const report = async () => {
    // Measured where the placements end up: after Floating UI has moved them.
    await renderPlacements();
    await positioned;
    // With the name a person reads: a field's label, aria-label or placeholder too.
    const nameOf = (e: Element) => {
      const n = (hintOf(e)?.name ?? '').slice(0, 30);
      return `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${n ? ` "${n}"` : ''}`;
    };
    const boxes = (id: string) => (drawn.get(id) ?? []).map((d) => d.getBoundingClientRect());
    const hit = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const solid = state.placements.filter((p) => p.kind !== 'spotlight' && p.kind !== 'checklist');
    return state.placements.map((p) => {
      const r: Record<string, unknown> = { id: p.id };
      if (p.kind === 'checklist') return { ...r, visible: true };
      const el = target(p.ref);
      if (!el) return { ...r, visible: false, why: 'gone' };
      const b = rectOf(el);
      if (b.width === 0 || b.height === 0) return { ...r, visible: false, why: 'hidden' };
      if (b.bottom <= 0 || b.right <= 0 || b.top >= innerHeight || b.left >= innerWidth)
        return { ...r, visible: false, why: 'offscreen' };
      const x = Math.min(innerWidth - 1, Math.max(0, b.left + b.width / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, b.top + b.height / 2));
      const top = document.elementFromPoint(x, y);
      if (top === host || (top && host.contains(top))) {
        const inner = root.elementFromPoint(x, y);
        if (inner && inner !== host && !inner.closest('.place.hl, .place.border, .place.dim')) {
          r.visible = false;
          r.why = 'covered';
          r.by = inner.closest('#pb-panel') ? 'PlayBlocks panel' : 'PlayBlocks placement';
        }
      } else if (top && top !== el && !holds(el, top) && !holds(top, el)) {
        r.visible = false;
        r.why = 'covered';
        r.by = nameOf(top);
      }
      if (r.visible === undefined) r.visible = true;
      // A comment card lets clicks through to the page, except on its own buttons; say which of
      // the page's controls it sits over.
      if (p.kind === 'comment') {
        const covers = new Set<string>();
        for (const c of boxes(p.id))
          for (const [fx, fy] of [
            [0.1, 0.2],
            [0.5, 0.5],
            [0.9, 0.2],
            [0.1, 0.8],
            [0.9, 0.8],
          ]) {
            const under = document
              .elementsFromPoint(c.left + c.width * fx, c.top + c.height * fy)
              .find((e) => e !== host && !host.contains(e));
            const ctl = under?.closest(CLICKABLE);
            if (ctl && ctl !== el && !holds(ctl, el) && !holds(el, ctl)) covers.add(nameOf(ctl));
          }
        if (covers.size) r.covers = [...covers];
      }
      if (p.kind !== 'spotlight') {
        const mine = boxes(p.id);
        const over = solid
          .filter((o) => o.id !== p.id && boxes(o.id).some((ob) => mine.some((m) => hit(m, ob))))
          .map((o) => o.id);
        if (over.length) r.overlaps = over;
      }
      return r;
    });
  };
  w.__pbOverlay = {
    host,
    report,
    panel: () => panel,
    popped: () => (pip ? 'window' : panel.classList.contains('away') ? 'chat window' : ''),
  };
  const mount = () => {
    ensureMounted();
    new MutationObserver(changed).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    document.addEventListener('close', changed, true);
    send({ type: 'ready' });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
}

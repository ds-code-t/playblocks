// In-page overlay: chat, question cards, guiding placements, pointing, recording, and
// the shared-control shield. It lives in its own shadow root on a host element marked
// data-pb-overlay, so capture skips it (not in snapshots, the human view, or recording).
// Messages go to the Workbench through the Playwright binding window.__pbToHost and come
// back through window.__pbFromHost. Runs in the page: no references outside its body.

export function installOverlay(): void {
  const w = window as any;
  if (w.__pbOverlay) return;
  const send = (msg: unknown) => w.__pbToHost?.(msg);
  const host = document.createElement('div');
  host.setAttribute('data-pb-overlay', '');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host { all: initial; }
    * { box-sizing: border-box; font: 13px/1.4 system-ui, sans-serif; }
    .panel { position: fixed; right: 16px; bottom: 16px; width: 320px; max-height: 60vh; display: flex; flex-direction: column; background: #fff; color: #1d2433; border: 1px solid #ccd3e0; border-radius: 10px; box-shadow: 0 8px 24px rgba(20,30,60,.18); pointer-events: auto; overflow: hidden; }
    .panel.min .body { display: none; }
    .bar { display: flex; align-items: center; gap: 6px; padding: 6px 10px; background: #1d2433; color: #fff; cursor: pointer; }
    .bar b { flex: 1; }
    .badge { background: #e5484d; color: #fff; border-radius: 9px; padding: 0 6px; font-size: 11px; }
    .badge:empty { display: none; }
    .body { display: flex; flex-direction: column; min-height: 0; }
    .log { flex: 1; overflow: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; max-height: 40vh; }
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
    .comment { background: #fffdf0; border: 1px solid #e2c766; border-radius: 8px; padding: 6px 8px; max-width: 240px; box-shadow: 0 4px 12px rgba(0,0,0,.12); pointer-events: auto; }
    .lens { border: 3px solid #2f5bd3; border-radius: 50%; overflow: hidden; background: #fff; }
    .checklist { position: fixed; left: 16px; bottom: 16px; width: 260px; background: #fff; border: 1px solid #ccd3e0; border-radius: 10px; padding: 8px 10px; pointer-events: auto; box-shadow: 0 8px 24px rgba(20,30,60,.18); }
    .shield { position: fixed; inset: 0; pointer-events: none; outline: 4px solid rgba(47,91,211,.5); outline-offset: -4px; }
    .banner { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); background: #1d2433; color: #fff; padding: 6px 12px; border-radius: 8px; pointer-events: auto; display: flex; gap: 10px; align-items: center; }
    .banner button { background: #fff; color: #1d2433; }
  </style>
  <div class="layer" id="pb-layer"></div>
  <div class="panel min" id="pb-panel">
    <div class="bar" id="pb-bar"><b>PlayBlocks</b><span class="badge" id="pb-badge"></span><span id="pb-who"></span></div>
    <div class="body">
      <div class="log" id="pb-log"></div>
      <div class="tools"><button id="pb-point" type="button">Point at element</button><button id="pb-rec" type="button">Record</button></div>
      <div class="row"><input id="pb-live" placeholder="Try a step, e.g. click the &quot;Save&quot; Button"><button id="pb-run" type="button">Run</button></div>
      <div class="row"><input id="pb-text" placeholder="Message"><button id="pb-send" type="button">Send</button></div>
    </div>
  </div>`;
  const $ = (id: string) => root.getElementById(id) as HTMLElement;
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
    }[],
    pointing: false,
    recording: false,
    control: '' as string,
    walkTarget: '' as string,
  };

  const isOpen = () => !$('pb-panel').classList.contains('min');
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
  const esc = (s: string) =>
    s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const renderLog = () => {
    $('pb-log').innerHTML = state.msgs
      .map(
        (m) =>
          `<div class="msg ${m.from}" data-id="${m.id}">${esc(m.text)}${m.file ? `<br><a href="${m.file.url}" download="${esc(m.file.name)}">${esc(m.file.name)}</a>` : ''}</div>`,
      )
      .join('');
    $('pb-log').scrollTop = 1e9;
    renderBadge();
  };
  $('pb-bar').addEventListener('click', () => {
    $('pb-panel').classList.toggle('min');
    markRead();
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

  // ---- placements that follow their elements ----
  const box = (ref?: string) => {
    const el = ref ? refs()?.byRef.get(ref) : undefined;
    return el?.isConnected ? el.getBoundingClientRect() : undefined;
  };
  const renderPlacements = () => {
    const layer = $('pb-layer');
    const html: string[] = [];
    for (const p of state.placements) {
      const r = box(p.ref);
      const at = (x: number, y: number, extra = '') => `style="left:${x}px;top:${y}px;${extra}"`;
      if (p.kind === 'checklist') {
        html.push(
          `<div class="checklist" data-pid="${p.id}"><b>${esc(p.text ?? 'Checklist')}</b>${(p.items ?? [])
            .map(
              (it, i) =>
                `<label style="display:block"><input type="checkbox" data-pid="${p.id}" data-i="${i}" ${it.done ? 'checked' : ''}> ${esc(it.text)}</label>`,
            )
            .join('')}</div>`,
        );
        continue;
      }
      if (!r) continue;
      if (p.kind === 'highlight')
        html.push(
          `<div class="place hl" ${at(r.left, r.top, `width:${r.width}px;height:${r.height}px`)}></div>`,
        );
      if (p.kind === 'border')
        html.push(
          `<div class="place border" ${at(r.left - 4, r.top - 4, `width:${r.width + 8}px;height:${r.height + 8}px`)}></div>`,
        );
      if (p.kind === 'label')
        html.push(
          `<div class="place label" ${at(r.left, Math.max(0, r.top - 26))}>${esc(p.text ?? '')}</div>`,
        );
      if (p.kind === 'arrow')
        html.push(`<div class="place arrow" ${at(r.left - 34, r.top + r.height / 2 - 18)}>➜</div>`);
      if (p.kind === 'badge')
        html.push(`<div class="place num" ${at(r.left - 12, r.top - 12)}>${p.n ?? 1}</div>`);
      if (p.kind === 'comment')
        html.push(`<div class="place comment" ${at(r.right + 8, r.top)}>${esc(p.text ?? '')}</div>`);
      if (p.kind === 'spotlight') {
        const vw = innerWidth;
        const vh = innerHeight;
        const pad = 6;
        html.push(
          `<div class="place dim" ${at(0, 0, `width:${vw}px;height:${Math.max(0, r.top - pad)}px`)}></div>`,
          `<div class="place dim" ${at(0, r.bottom + pad, `width:${vw}px;height:${Math.max(0, vh - r.bottom - pad)}px`)}></div>`,
          `<div class="place dim" ${at(0, r.top - pad, `width:${Math.max(0, r.left - pad)}px;height:${r.height + pad * 2}px`)}></div>`,
          `<div class="place dim" ${at(r.right + pad, r.top - pad, `width:${Math.max(0, vw - r.right - pad)}px;height:${r.height + pad * 2}px`)}></div>`,
        );
      }
      if (p.kind === 'magnifier') {
        const size = 160;
        html.push(
          `<div class="place lens" data-lens="${p.id}" ${at(r.right + 12, r.top - 20, `width:${size}px;height:${size}px`)}></div>`,
        );
      }
    }
    if (state.control === 'agent') {
      html.push(
        '<div class="shield" id="pb-shield"></div><div class="banner">Agent is driving <button id="pb-take" type="button">Take control</button></div>',
      );
    }
    layer.innerHTML = html.join('');
    for (const p of state.placements.filter((x) => x.kind === 'magnifier')) {
      const lens = layer.querySelector(`[data-lens="${p.id}"]`) as HTMLElement | null;
      const el = p.ref ? refs()?.byRef.get(p.ref) : undefined;
      if (lens && el) {
        const clone = el.cloneNode(true) as HTMLElement;
        clone.style.cssText += ';transform:scale(2);transform-origin:0 0;margin:40px';
        lens.appendChild(clone);
      }
    }
  };
  let raf = 0;
  const loop = () => {
    if (state.placements.some((p) => p.kind !== 'checklist')) renderPlacements();
    raf = requestAnimationFrame(loop);
  };
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.id === 'pb-take') send({ type: 'take-control' });
    const ans = t.closest('[data-answer]') as HTMLElement | null;
    if (ans) send({ type: 'answer', qid: ans.dataset.qid, value: ans.dataset.answer });
    const submit = t.closest('[data-submit]') as HTMLElement | null;
    if (submit) {
      const input = root.querySelector(`[data-qinput="${submit.dataset.submit}"]`) as HTMLInputElement | null;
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
  root.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.pid && t.dataset.i)
      send({ type: 'check', pid: t.dataset.pid, i: Number(t.dataset.i), done: t.checked });
  });

  // ---- person input on the page: pointing, recording, walkthrough steps ----
  const inOverlay = (e: Event) => e.composedPath().includes(host);
  // Shared control: while the agent drives, the person's input on the page is held back.
  // The agent's own input is marked with window.__pbAgentActing.
  for (const type of [
    'pointerdown',
    'mousedown',
    'mouseup',
    'click',
    'dblclick',
    'keydown',
    'keyup',
    'input',
    'wheel',
  ]) {
    window.addEventListener(
      type,
      (e) => {
        if (state.control === 'agent' && !w.__pbAgentActing && !inOverlay(e)) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { capture: true, passive: false },
    );
  }
  const recEls: Element[] = [];
  w.__pbRecEls = recEls;
  const remember = (el: Element) => {
    recEls.push(el);
    return recEls.length - 1;
  };
  document.addEventListener(
    'click',
    (e) => {
      if (inOverlay(e)) return;
      const el = e.target as Element;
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
      if (state.walkTarget) {
        const target = refs()?.byRef.get(state.walkTarget);
        if (target && (target === el || target.contains(el))) send({ type: 'did', ref: state.walkTarget });
      }
      if (state.recording) send({ type: 'rec', action: 'click', el: remember(el) });
    },
    true,
  );
  document.addEventListener(
    'change',
    (e) => {
      if (inOverlay(e) || !state.recording) return;
      const el = e.target as HTMLInputElement;
      const tag = el.tagName.toLowerCase();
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
          value: el.type === 'password' ? '{{secret:password}}' : el.value,
        });
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (inOverlay(e) || !state.recording) return;
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab')
        send({ type: 'rec', action: 'press', key: e.key, el: remember(e.target as Element) });
    },
    true,
  );

  // ---- messages from the Workbench ----
  w.__pbFromHost = (msg: any) => {
    switch (msg.type) {
      case 'state':
        state.msgs = msg.messages ?? state.msgs;
        state.control = msg.control ?? state.control;
        state.recording = !!msg.recording;
        $('pb-rec').classList.toggle('on', state.recording);
        $('pb-rec').textContent = state.recording ? 'Stop recording' : 'Record';
        $('pb-who').textContent = state.control ? `${state.control} drives` : '';
        renderLog();
        renderPlacements();
        markRead();
        break;
      case 'open':
        $('pb-panel').classList.remove('min');
        markRead();
        break;
      case 'question': {
        const q = msg.question;
        const body =
          q.choices?.length > 0
            ? q.choices
                .map(
                  (c: string) =>
                    `<button type="button" data-qid="${q.id}" data-answer="${esc(c)}">${esc(c)}</button>`,
                )
                .join('')
            : `<input data-qinput="${q.id}" ${q.input === 'file' ? 'type="file"' : 'placeholder="Answer"'}><button type="button" data-submit="${q.id}">Send</button>`;
        const card = document.createElement('div');
        card.className = 'card';
        card.dataset.q = q.id;
        card.innerHTML = `<div>${esc(q.text)}</div>${body}`;
        $('pb-log').appendChild(card);
        $('pb-panel').classList.remove('min');
        break;
      }
      case 'answered':
        root.querySelector(`[data-q="${msg.qid}"]`)?.remove();
        break;
      case 'place':
        state.placements = msg.placements;
        renderPlacements();
        break;
      case 'walk':
        state.walkTarget = msg.ref ?? '';
        break;
      case 'point':
        state.pointing = true;
        $('pb-point').classList.add('on');
        document.documentElement.style.cursor = 'crosshair';
        break;
    }
  };
  w.__pbOverlay = { host };
  const mount = () => {
    (document.body ?? document.documentElement).appendChild(host);
    raf = requestAnimationFrame(loop);
    send({ type: 'ready' });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
  void raf;
}

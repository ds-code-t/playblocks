/* Workbench API: every GUI action is a registry operation over POST /invoke. */
window.pbApi = (() => {
  // Views are Lit templates (window.pbLit, vendored); Lit escapes every value.
  const { html, render: draw, nothing } = window.pbLit;
  const cfg = window.PB || {};
  async function call(op, input = {}, opts = {}) {
    const r = await fetch('/invoke', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pb-token': cfg.token },
      body: JSON.stringify({ op, input, opts: { surface: cfg.surface || 'gui', ...opts } }),
    });
    const env = await r.json();
    if (!env.ok) throw Object.assign(new Error(env.err.msg), { code: env.err.code, cause: env.err.cause });
    return env.items;
  }
  function events(onEvent) {
    const es = new EventSource(`/events?t=${cfg.token}&topics=gui`);
    es.onmessage = (m) => onEvent(JSON.parse(m.data));
    return es;
  }
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  /**
   * Show what a message is about: a Workbench target is marked in the window (wb.mark's look), an
   * element on the page is highlighted there.
   */
  async function showAnchor(anchor) {
    try {
      if (anchor.startsWith('wb:') && window.pbGuide)
        await window.pbGuide.place([{ kind: 'highlight', target: anchor, text: 'this' }], true);
      else await call('guide.place', { items: [{ kind: 'highlight', target: anchor }], replace: true });
    } catch (e) {
      window.pbApp?.status?.(`Cannot show it: ${e.message}`, true);
    }
  }
  /** Chat panel shared by the Workbench and the separate chat window. */
  function chat(root) {
    // Elements are looked up once, so the panel keeps working when it moves to a floating window.
    const els = {};
    for (const id of ['chat', 'questions', 'chat-text', 'chat-send'])
      els[`#${id}`] = root.querySelector(`#${id}`);
    const $ = (s) => els[s] ?? root.querySelector(s);
    let messages = [];
    let lastQuestions = 0;
    const render = () => {
      draw(
        html`${messages.map(
          (m) =>
            html`<div class="msg ${m.from}" data-id=${m.id}>${m.text}${
              m.file ? html` <a href=${m.file.url} download=${m.file.name}>${m.file.name}</a>` : nothing
            }${
              m.anchor
                ? html` <button type="button" class="link anchor" data-anchor=${m.anchor} title=${`Show what this is about: ${m.anchor}`} @click=${() => showAnchor(m.anchor)}>Show</button>`
                : nothing
            }${m.from === 'person' ? html`<span class="muted">${m.read ? ' ✓ read' : ''}</span>` : nothing}</div>`,
        )}`,
        $('#chat'),
      );
      $('#chat').scrollTop = 1e9;
      const unseen = messages.filter((m) => m.from === 'agent' && !m.read).map((m) => m.id);
      if (unseen.length && document.visibilityState === 'visible')
        call('chat.seen', { ids: unseen }).catch(() => {});
    };
    const renderQuestions = async () => {
      const qs = await call('chat.questions').catch(() => []);
      // A new question while the window is in the background: tell the person.
      if (qs.length > lastQuestions && document.visibilityState !== 'visible')
        notify('The agent has a question', qs.at(-1)?.text);
      lastQuestions = qs.length;
      draw(
        html`${qs.map(
          (q) =>
            html`<div class="card" data-q=${q.id}><div>${q.text}</div>${
              q.choices?.length
                ? q.choices.map(
                    (c) => html`<button type="button" data-qid=${q.id} data-answer=${c}>${c}</button>`,
                  )
                : html`<input data-qinput=${q.id} placeholder="Answer"><button type="button" data-submit=${q.id}>Send</button>`
            }</div>`,
        )}`,
        $('#questions'),
      );
    };
    // An answer that does not reach the agent says so, in the status line and the console (Grok GUI
    // finding 7): a failed call was dropped without a word.
    const failed = (err) => {
      console.error('chat.answer failed:', err?.message ?? err);
      window.pbApp?.status(`Your answer did not reach the agent: ${err?.message ?? err}`, true);
      renderQuestions();
    };
    const clicks = (e) => {
      const a = e.target.closest('[data-answer]');
      if (a) {
        a.disabled = true;
        call('chat.answer', { qid: a.dataset.qid, value: a.dataset.answer }).then(renderQuestions, failed);
      }
      const s = e.target.closest('[data-submit]');
      if (s)
        call('chat.answer', {
          qid: s.dataset.submit,
          value: $('#questions').querySelector(`[data-qinput="${s.dataset.submit}"]`).value,
        }).then(renderQuestions, failed);
    };
    // Listen on the elements themselves: a floating window is another document.
    $('#questions').addEventListener('click', clicks);
    const send = () => {
      const t = $('#chat-text').value.trim();
      if (!t) return;
      $('#chat-text').value = '';
      call('chat.person', { text: t });
    };
    $('#chat-send').addEventListener('click', send);
    // Enter sends; Shift+Enter adds a line (the input is a text area in the Workbench, W1).
    $('#chat-text').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
    return {
      onEvent(e) {
        if (e.type === 'state') {
          const before = messages.filter((m) => m.from === 'agent').length;
          messages = e.messages;
          const fresh = messages.filter((m) => m.from === 'agent');
          if (fresh.length > before && before && document.visibilityState !== 'visible')
            notify('Message from the agent', fresh.at(-1).text);
          render();
        }
        if (e.type === 'read') {
          for (const m of messages) if (e.ids.includes(m.id)) m.read = true;
          render();
        }
        if (e.type === 'question' || e.type === 'answered') renderQuestions();
      },
      renderQuestions,
    };
  }
  /** A system notification, when the person allowed them (Web Notifications). */
  function notify(title, body) {
    try {
      if (window.Notification?.permission === 'granted')
        new Notification(title, { body: String(body ?? '') });
    } catch {}
  }

  /**
   * Float the chat in an always-on-top window (Document Picture-in-Picture, Chrome and Edge
   * 116+). The panel moves into it and comes back when it closes.
   */
  async function float(panel) {
    if (!('documentPictureInPicture' in window)) throw new Error('floating windows need Chrome or Edge 116+');
    const pip = await window.documentPictureInPicture.requestWindow({ width: 380, height: 560 });
    for (const s of document.querySelectorAll('link[rel="stylesheet"], style'))
      pip.document.head.append(s.cloneNode(true));
    const home = panel.parentNode;
    const next = panel.nextSibling;
    pip.document.body.append(panel);
    document.body.dataset.floating = '1';
    pip.addEventListener('pagehide', () => {
      home.insertBefore(panel, next);
      delete document.body.dataset.floating;
    });
    return pip;
  }

  /** Share a window or the screen with the agent: one frame, sent as a picture (getDisplayMedia). */
  async function shareScreen() {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    try {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => requestAnimationFrame(r));
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const data = c.toDataURL('image/png').split(',')[1];
      return call('chat.share', { data, name: 'screen.png' });
    } finally {
      for (const t of stream.getTracks()) t.stop();
    }
  }

  return { call, events, esc, chat, notify, float, shareScreen };
})();

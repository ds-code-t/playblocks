/* Workbench API: every GUI action is a registry operation over POST /invoke. */
window.pbApi = (() => {
  const cfg = window.PB || {};
  async function call(op, input = {}, opts = {}) {
    const r = await fetch('/invoke', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-pb-token': cfg.token },
      body: JSON.stringify({ op, input, opts: { surface: cfg.surface || 'gui', ...opts } }),
    });
    const env = await r.json();
    if (!env.ok) throw Object.assign(new Error(env.err.msg), { code: env.err.code, fix: env.err.fix });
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

  /** Chat panel shared by the Workbench and the separate chat window. */
  function chat(root) {
    const $ = (s) => root.querySelector(s);
    let messages = [];
    const render = () => {
      $('#chat').innerHTML = messages
        .map(
          (m) =>
            `<div class="msg ${m.from}" data-id="${m.id}">${esc(m.text)}${m.file ? ` <a href="${m.file.url}" download="${esc(m.file.name)}">${esc(m.file.name)}</a>` : ''}${m.from === 'person' ? `<span class="muted">${m.read ? ' ✓ read' : ''}</span>` : ''}</div>`,
        )
        .join('');
      $('#chat').scrollTop = 1e9;
      const unseen = messages.filter((m) => m.from === 'agent' && !m.read).map((m) => m.id);
      if (unseen.length && document.visibilityState === 'visible')
        call('chat.seen', { ids: unseen }).catch(() => {});
    };
    const renderQuestions = async () => {
      const qs = await call('chat.questions').catch(() => []);
      $('#questions').innerHTML = qs
        .map(
          (q) =>
            `<div class="card" data-q="${q.id}"><div>${esc(q.text)}</div>${
              q.choices?.length
                ? q.choices
                    .map(
                      (c) =>
                        `<button type="button" data-qid="${q.id}" data-answer="${esc(c)}">${esc(c)}</button>`,
                    )
                    .join('')
                : `<input data-qinput="${q.id}" placeholder="Answer"><button type="button" data-submit="${q.id}">Send</button>`
            }</div>`,
        )
        .join('');
    };
    root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-answer]');
      if (a) call('chat.answer', { qid: a.dataset.qid, value: a.dataset.answer }).then(renderQuestions);
      const s = e.target.closest('[data-submit]');
      if (s)
        call('chat.answer', {
          qid: s.dataset.submit,
          value: root.querySelector(`[data-qinput="${s.dataset.submit}"]`).value,
        }).then(renderQuestions);
    });
    const send = () => {
      const t = $('#chat-text').value.trim();
      if (!t) return;
      $('#chat-text').value = '';
      call('chat.person', { text: t });
    };
    $('#chat-send').addEventListener('click', send);
    $('#chat-text').addEventListener('keydown', (e) => e.key === 'Enter' && send());
    return {
      onEvent(e) {
        if (e.type === 'state') {
          messages = e.messages;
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
  return { call, events, esc, chat };
})();

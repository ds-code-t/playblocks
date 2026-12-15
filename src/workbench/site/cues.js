/* Agent-activity cues (GUI plan W9, 9.3): when the agent drives the window, the part it touched is
   outlined for a moment and the status line says what it did. "Follow the agent" (off by default,
   kept per browser) also opens a collapsed panel the agent works in, so the person sees it; off,
   nothing moves under the person's hands. Cues never take focus. */
(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = 'pb.followAgent';
  let follow = false;
  try {
    follow = localStorage.getItem(KEY) === '1';
  } catch {}
  const WHERE = {
    open: 'main',
    view: 'main',
    select: 'main',
    query: 'main',
    dashboard: '#dash-panel',
    layout: '#layout',
    explorer: '#explorer',
    search: '#search-box',
    tab: '#tabs',
  };
  let timer;
  function cue(e) {
    let sel = WHERE[e.action];
    if (e.action === 'command' && e.command) {
      const c = window.pbCommands?.find((x) => x.id === e.command);
      sel = c?.click ?? sel;
    }
    const el = sel && $(sel);
    const agent = $('#status-agent');
    if (agent) {
      agent.textContent = `Agent: ${e.action}${e.command ? ` ${e.command}` : e.mode ? ` ${e.mode}` : ''}`;
      agent.classList.add('busy');
    }
    if (el) {
      if (follow && !el.closest('.menu-list')) window.pbShell?.reveal(sel);
      el.classList.add('agent-cue');
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const x of document.querySelectorAll('.agent-cue')) x.classList.remove('agent-cue');
      agent?.classList.remove('busy');
    }, 1500);
  }
  const box = document.createElement('label');
  box.className = 'muted';
  box.innerHTML = '<input type="checkbox" id="follow-agent"> Follow the agent';
  box.querySelector('input').checked = follow;
  box.querySelector('input').addEventListener('change', (e) => {
    follow = e.target.checked;
    try {
      localStorage.setItem(KEY, follow ? '1' : '0');
    } catch {}
  });
  $('#statusbar')?.append(box);
  window.pbAgentCue = cue;
  // G5: an agent reads and sets "Follow the agent" (wb.layout --follow), as the checkbox does.
  window.pbCues = {
    follow: () => follow,
    setFollow(on) {
      follow = on;
      box.querySelector('input').checked = on;
      try {
        localStorage.setItem(KEY, on ? '1' : '0');
      } catch {}
    },
  };
})();

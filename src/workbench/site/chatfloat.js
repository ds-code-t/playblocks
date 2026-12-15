/* The Chat panel moves (GUI plan W13, 4.7): dragged by its title bar, resized from its edges, put
   anywhere in the Workbench, docked back by one command (view.chat-dock), and anchored near the block,
   Explorer row or control a message is about (a `wb:` target, as guide.place takes): it follows that
   target as the canvas scrolls and zooms, never covers it, and is unpinned with 📌. Where it sits is
   part of the layout in browser storage (pbShell, wb.layout --chat), never the project. The ids
   #chat-panel, #chat, #questions, #chat-text, #chat-send and the unread count stay as they are. */
(() => {
  const GAP = 12;
  /**
   * Where a w×h panel goes next to rect r in a vw×vh window without covering r: right, left, below,
   * above, the first that fits; else the side with most room, kept inside the window. Pure: tested.
   */
  function placeNear(r, w, h, vw, vh) {
    const clampY = (y) => Math.max(0, Math.min(vh - h, y));
    const clampX = (x) => Math.max(0, Math.min(vw - w, x));
    const tries = [
      { side: 'right', x: r.right + GAP, y: clampY(r.top), fits: r.right + GAP + w <= vw },
      { side: 'left', x: r.left - GAP - w, y: clampY(r.top), fits: r.left - GAP - w >= 0 },
      { side: 'below', x: clampX(r.left), y: r.bottom + GAP, fits: r.bottom + GAP + h <= vh },
      { side: 'above', x: clampX(r.left), y: r.top - GAP - h, fits: r.top - GAP - h >= 0 },
    ];
    const hit = tries.find((t) => t.fits);
    if (hit) return { x: Math.round(hit.x), y: Math.round(hit.y), side: hit.side };
    // Nothing fits whole: the side with most room, the panel shrunk to it so the target stays clear.
    const room = {
      right: vw - r.right - GAP,
      left: r.left - GAP,
      below: vh - r.bottom - GAP,
      above: r.top - GAP,
    };
    const side = Object.entries(room).sort((a, b) => b[1] - a[1])[0][0];
    if (side === 'right')
      return { x: Math.round(r.right + GAP), y: Math.round(clampY(r.top)), side, w: Math.max(0, room.right) };
    if (side === 'left') return { x: 0, y: Math.round(clampY(r.top)), side, w: Math.max(0, room.left) };
    if (side === 'below')
      return {
        x: Math.round(clampX(r.left)),
        y: Math.round(r.bottom + GAP),
        side,
        h: Math.max(0, room.below),
      };
    return { x: Math.round(clampX(r.left)), y: 0, side, h: Math.max(0, room.above) };
  }
  /** Keep a floating panel's box inside the window (a title bar always reachable). */
  function keepInside(x, y, w, h, vw, vh) {
    return {
      x: Math.round(Math.max(0, Math.min(vw - Math.min(w, vw), x))),
      y: Math.round(Math.max(0, Math.min(vh - 32, y))),
    };
  }
  window.pbChatFloat = { placeNear, keepInside };
  if (typeof document === 'undefined' || !document.getElementById('chat-panel')) return;

  const panel = document.getElementById('chat-panel');
  const root = document.getElementById('layout');
  const dockBtn = document.getElementById('chat-dock');
  const unpinBtn = document.getElementById('chat-unpin');
  const chatOf = () => window.pbShell.state().chat;

  let anchorEl = null;
  let anchorFor = null;
  async function resolveAnchor(a) {
    if (!a) {
      anchorEl = null;
      anchorFor = null;
      return;
    }
    if (anchorFor === a && anchorEl?.isConnected) return;
    anchorFor = a;
    try {
      anchorEl = (await window.pbGuide.elementOf(a)).el;
    } catch {
      anchorEl = null;
    }
  }
  function position() {
    const c = chatOf();
    const floating = !!c.floating;
    root.toggleAttribute('data-chat-float', floating);
    panel.toggleAttribute('data-pb-floating', floating);
    dockBtn.hidden = !floating;
    unpinBtn.hidden = !c.anchor;
    if (c.anchor) panel.setAttribute('data-pb-anchor', c.anchor);
    else panel.removeAttribute('data-pb-anchor');
    if (!floating) {
      for (const k of ['left', 'top', 'width', 'height']) panel.style.removeProperty(k);
      panel.removeAttribute('data-pb-anchor-lost');
      return;
    }
    let w = c.w ?? 360;
    let h = c.h ?? 320;
    let x = c.x ?? innerWidth - w - 24;
    let y = c.y ?? 80;
    if (c.anchor) {
      const r = anchorEl?.isConnected ? anchorEl.getBoundingClientRect() : null;
      if (r && (r.width || r.height)) {
        const at = placeNear(r, w, h, innerWidth, innerHeight);
        x = at.x;
        y = at.y;
        if (at.w !== undefined) w = at.w;
        if (at.h !== undefined) h = at.h;
        panel.removeAttribute('data-pb-anchor-lost');
      } else panel.setAttribute('data-pb-anchor-lost', ''); // its target is hidden: it stays put
    }
    ({ x, y } = keepInside(x, y, w, h, innerWidth, innerHeight));
    Object.assign(panel.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  }
  let raf = 0;
  const reposition = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(position);
  };
  function apply() {
    const a = chatOf().anchor;
    if (a && (anchorFor !== a || !anchorEl?.isConnected)) resolveAnchor(a).then(position);
    else {
      if (!a) resolveAnchor(null);
      position();
    }
  }
  window.pbShell.onChange(() => {
    apply();
  });
  addEventListener('resize', reposition);
  addEventListener('scroll', () => chatOf().anchor && reposition(), true);
  // The canvas scrolls and zooms: an anchored Chat follows its block.
  window.pbWorkspace?.addChangeListener?.((e) => {
    if (chatOf().anchor && (e.isUiEvent || e.type === 'move')) reposition();
  });

  dockBtn.addEventListener('click', () => window.pbShell.set({ chat: { floating: false } }));
  unpinBtn.addEventListener('click', () => {
    const r = panel.getBoundingClientRect();
    window.pbShell.set({ chat: { anchor: null, x: r.left, y: r.top } });
  });

  // ---- drag by the title bar, resize from the edges ----
  function drag(ev, edge) {
    if (ev.button !== 0) return;
    const start = panel.getBoundingClientRect();
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let box = { x: start.left, y: start.top, w: start.width, h: start.height };
    ev.preventDefault();
    let moved = false;
    const move = (m) => {
      const dx = m.clientX - x0;
      const dy = m.clientY - y0;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true;
      box = { x: start.left, y: start.top, w: start.width, h: start.height };
      if (!edge) {
        box.x += dx;
        box.y += dy;
      } else {
        if (edge.includes('e')) box.w += dx;
        if (edge.includes('s')) box.h += dy;
        if (edge === 'w') {
          box.x += dx;
          box.w -= dx;
        }
        if (edge === 'n') {
          box.y += dy;
          box.h -= dy;
        }
      }
      box.w = Math.max(240, box.w);
      box.h = Math.max(120, box.h);
      root.setAttribute('data-chat-float', '');
      Object.assign(panel.style, {
        left: `${box.x}px`,
        top: `${box.y}px`,
        width: `${box.w}px`,
        height: `${box.h}px`,
      });
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      if (!moved) return; // a click on the title bar is not a move
      // Moving it by hand unpins it; resizing an anchored Chat keeps the anchor.
      const keepAnchor = !!edge && !!chatOf().anchor;
      window.pbShell.set({
        chat: {
          floating: true,
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          ...(keepAnchor ? {} : { anchor: null }),
        },
      });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  }
  panel.querySelector('.panel-head').addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    drag(ev, null);
  });
  for (const h of panel.querySelectorAll('.chat-edge'))
    h.addEventListener('pointerdown', (ev) => {
      if (chatOf().floating) drag(ev, h.dataset.edge);
    });
  apply();
})();

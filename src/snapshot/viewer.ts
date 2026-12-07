// The desktop and report viewer (Dan, voice, 2026-12-06 01:47, call 12, locked).
//
// The untouched screenshot, with the captured tree drawn over it as removable boxes. Elements a
// person can act on are highlighted; a click on a box shows its name, role, states, level and why.
// It is a still picture: it never touches the app or the page. An unselected tab says its content
// was not captured. The picture itself is never changed (masking was already flattened into it).
import type { SnapshotFile } from './model.ts';
import { Snapshot } from './snapshot.ts';

const ACTIONABLE = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'checkbox',
  'radio',
  'combobox',
  'listbox',
  'option',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'tab',
  'switch',
  'slider',
  'spinbutton',
  'treeitem',
]);

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One self-contained HTML page: the picture, the boxes, and a panel for the clicked element. */
export function viewerHtml(file: SnapshotFile, opts: { title?: string; picture?: string } = {}): string {
  const snap = new Snapshot(file);
  const pic = opts.picture ?? file.screenshot;
  const vw = file.viewport.width;
  const vh = file.viewport.height;
  // Page boxes are in the viewport's pixels, and desktop boxes are relative to the window, as the
  // window's picture is: the window's place on the screen (frame.origin) is never subtracted.
  const at = (b: { x: number; y: number; w: number; h: number }) => b;
  // A desktop window partly past the screen's edge (Casita retest, round 3): its picture is the
  // window's own, so boxes there still have pixels, but a person sees nothing there; they are
  // marked off screen (dashed grey, "off screen" in their details).
  const scr = file.frame?.screen;
  const org = file.frame?.origin;
  const offScreen = (b: { x: number; y: number; w: number; h: number }) => {
    if (!scr || !org) return false;
    const x = b.x + org.x;
    const y = b.y + org.y;
    return x < scr.x || y < scr.y || x + b.w > scr.x + scr.w || y + b.h > scr.y + scr.h;
  };
  const boxes = snap.nodes
    .filter((n) => n.box && n.box.w >= 1 && n.box.h >= 1 && n.level !== 'hidden')
    .filter((n) => {
      const b = at(n.box!);
      return b.x < vw && b.y < vh && b.x + b.w > 0 && b.y + b.h > 0;
    })
    .filter((n) => n.role && n.role !== 'generic' && n.role !== 'none' && n.role !== 'presentation')
    .slice(0, 3000)
    .map((n) => {
      const act = ACTIONABLE.has(n.role);
      const unselectedTab =
        n.role === 'tab' &&
        (n.states.includes('unselected') || n.el.getAttribute('aria-selected') === 'false');
      const info = {
        ref: n.ref,
        role: n.role,
        name: n.name,
        level: n.level,
        states: n.states,
        ...(n.why ? { why: n.why } : {}),
        ...(n.value !== undefined && n.value !== '' ? { value: n.value } : {}),
        ...(unselectedTab ? { note: 'its content was not captured (an unselected tab)' } : {}),
        ...(offScreen(at(n.box!)) ? { screen: 'off screen' } : {}),
      };
      const b = at(n.box!);
      const off = offScreen(b);
      return `<div class="b${act ? ' act' : ''}${n.level === 'reachable' ? ' reach' : ''}${off ? ' off' : ''}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px" data-i="${esc(JSON.stringify(info))}" title="${esc(`${n.role} "${n.name}"`)}"></div>`;
    });
  const title = opts.title ?? file.meta?.title ?? file.meta?.app ?? 'Snapshot';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{margin:0;font:13px system-ui,sans-serif;background:#f4f4f4;color:#222}
header{padding:6px 10px;background:#fff;border-bottom:1px solid #ddd;display:flex;gap:16px;align-items:center}
#stage{position:relative;width:${vw}px;height:${vh}px;margin:10px;background:#fff;box-shadow:0 0 0 1px #ccc}
#stage img{position:absolute;inset:0;width:${vw}px;height:${vh}px}
.b{position:absolute;box-sizing:border-box;border:1px solid rgba(80,80,200,.35);cursor:pointer}
.b.act{border:2px solid rgba(0,120,70,.8);background:rgba(0,160,90,.06)}
.b.reach{border-style:dashed}
.b.off{border:2px dashed rgba(120,120,120,.9);background:repeating-linear-gradient(45deg,rgba(0,0,0,.05) 0 4px,transparent 4px 8px)}
.b.on{outline:3px solid #e07b00}
body.nobox .b{display:none}
#panel{position:fixed;right:10px;top:50px;width:300px;background:#fff;border:1px solid #ccc;padding:8px;white-space:pre-wrap;font:12px ui-monospace,monospace;max-height:80vh;overflow:auto}
</style></head><body>
<header><b>${esc(title)}</b><label title="Off: the raw picture, exactly as taken, nothing drawn on it"><input type="checkbox" id="boxes" checked> boxes</label><span>green: a person can act on it; dashed: reachable (scroll or open first); a still picture, nothing here touches the ${file.kind === 'desktop' ? 'app' : 'page'}</span></header>
<div id="stage">${pic ? `<img alt="screenshot" src="${esc(pic)}">` : '<p style="padding:10px">No picture was kept with this snapshot.</p>'}
${boxes.join('\n')}
</div>
<div id="panel">Click a box.</div>
<script>
document.getElementById('boxes').onchange=(e)=>document.body.classList.toggle('nobox',!e.target.checked);
let on;
document.getElementById('stage').onclick=(e)=>{const b=e.target.closest('.b');if(!b)return;on&&on.classList.remove('on');on=b;b.classList.add('on');
const i=JSON.parse(b.dataset.i);document.getElementById('panel').textContent=[i.ref+'  '+i.role+' "'+i.name+'"','level: '+i.level+(i.why?' ('+i.why+')':''),'states: '+(i.states.join(', ')||'none'),i.value!==undefined?'value: '+i.value:'',i.note||''].filter(Boolean).join('\\n');};
</script></body></html>`;
}

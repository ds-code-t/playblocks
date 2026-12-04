import { createServer } from 'node:http';
const port = Number(process.argv[2] || 47811);
const other = `http://localhost:${port}`;
const btn = (name) => `<button onclick="this.dataset.hit=(+this.dataset.hit||0)+1">${name}</button>`;
const nos = (name) => `<p><label><input type="checkbox" aria-label="${name}"> ${name}</label> <input aria-label="${name} field"></p>`;
const page = () => `<!doctype html><title>Obscured</title>
<style>iframe{width:330px;height:90px;border:1px solid #888;display:block;margin:2px}</style>
<p>${btn('Top btn')}</p>
<div id="open"></div><div id="closed"></div><div id="nest"></div><div id="shframe"></div>
<div id="decl-open"><template shadowrootmode="open">${btn('Decl open btn')}</template></div>
<div id="decl-closed"><template shadowrootmode="closed">${btn('Decl closed btn')}<input aria-label="Decl closed field"></template></div>
<iframe id="same" src="/inner?n=Same"></iframe>
<iframe id="cross" src="${other}/inner?n=Cross"></iframe>
<iframe id="sbnone" sandbox srcdoc='${nos('Sandbox none')}'></iframe>
<iframe id="sbscripts" sandbox="allow-scripts" srcdoc='${btn('Sandbox scripts btn')}'></iframe>
<iframe id="sbsame" sandbox="allow-scripts allow-same-origin" srcdoc='${btn('Sandbox same btn')}'></iframe>
<iframe id="blank"></iframe>
<iframe id="data" src="data:text/html,${encodeURIComponent(btn('Data btn'))}"></iframe>
<iframe id="deep" src="/deep?d=4"></iframe>
<canvas id="cv" width="200" height="50" style="border:1px solid"></canvas>
<svg width="200" height="40"><a href="#svg"><text x="5" y="25">Svg link</text></a></svg>
<button popovertarget="pop">Show popover</button><div popover id="pop">${btn('Popover btn')}</div>
<div id="later"></div>
<script>
document.getElementById('open').attachShadow({mode:'open'}).innerHTML = '${btn('Open shadow btn')}';
const c = document.getElementById('closed').attachShadow({mode:'closed'});
c.innerHTML = '${btn('Closed shadow btn')}<input aria-label="Closed field">';
const n = document.getElementById('nest').attachShadow({mode:'open'});
n.innerHTML = '<div id="in"></div>';
n.getElementById('in').attachShadow({mode:'closed'}).innerHTML = '${btn('Nested closed btn')}';
document.getElementById('shframe').attachShadow({mode:'closed'}).innerHTML = '<iframe src="/inner?n=InShadow"></iframe>';
const b = document.getElementById('blank').contentDocument; b.body.innerHTML = '${btn('Blank btn')}';
const cv = document.getElementById('cv'); const g = cv.getContext('2d'); g.fillRect(10,10,80,30); g.fillStyle='#fff'; g.fillText('Canvas btn',15,30);
cv.onclick = (e) => cv.dataset.hit = e.offsetX + ',' + e.offsetY;
setTimeout(() => { document.getElementById('later').innerHTML = '${btn('Later btn')}'; }, 500);
</script>`;
const inner = (n) => `<!doctype html><body style="margin:4px">${btn(n + ' btn')}<input aria-label="${n} field"><span id="cs"></span>
<script>document.getElementById('cs').attachShadow({mode:'closed'}).innerHTML='${btn(n + ' closed btn')}';</script></body>`;
const deep = (d) => d > 0 ? `<!doctype html><body style="margin:2px">L${d}<iframe src="/deep?d=${d-1}" style="width:300px;height:${d*16+30}px"></iframe></body>` : `<!doctype html><body>${btn('Deepest btn')}</body>`;
createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const body = u.pathname === '/inner' ? inner(u.searchParams.get('n')) : u.pathname === '/deep' ? deep(+u.searchParams.get('d')) : page();
  r.writeHead(200, { 'content-type': 'text/html' }).end(body);
}).listen(port, () => console.log('up', port));

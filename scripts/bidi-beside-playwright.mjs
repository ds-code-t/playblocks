// Research probe (not product code), 2026-12-05: raw WebDriver BiDi beside Playwright's own Firefox connection.
// EARLY=1 lets Playwright run a script in the page before the BiDi read. Run: [EARLY=1] node scripts/bidi-beside-playwright.mjs
import { firefox } from 'playwright';
const b = await firefox.launch({ args: ['--remote-debugging-port=9333'] });
const p = await b.newPage();
await p.setContent(
  '<div id=host></div><script>host.attachShadow({mode:"closed"}).innerHTML="<button>Closed via Playwright page</button>"</script>',
);
const out = { playwrightPageOk: (await p.title()) !== undefined };
try {
  const ws = new WebSocket('ws://127.0.0.1:9333/session');
  await new Promise((ok, no) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', () => no(new Error('no BiDi socket')), { once: true });
    setTimeout(() => no(new Error('timeout opening')), 5000);
  });
  let id = 0;
  const call = (method, params) =>
    new Promise((ok, no) => {
      const i = ++id;
      const t = setTimeout(() => no(new Error('timeout ' + method)), 8000);
      const on = (e) => {
        const m = JSON.parse(e.data);
        if (m.id === i) {
          clearTimeout(t);
          ws.removeEventListener('message', on);
          ok(m);
        }
      };
      ws.addEventListener('message', on);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const s = await call('session.new', { capabilities: {} });
  out.sessionNew = s.error ? `${s.error}: ${s.message}` : 'ok';
  if (process.env.EARLY)
    out.afterSessionNewOnly = await p
      .evaluate(() => 1 + 1)
      .then(
        () => 'ok',
        (e) => e.message.split('\n')[0].slice(0, 60),
      );
  const tree = await call('browsingContext.getTree', {});
  if (process.env.EARLY)
    out.afterGetTree = await p
      .evaluate(() => 1 + 1)
      .then(
        () => 'ok',
        (e) => e.message.split('\n')[0].slice(0, 60),
      );
  out.contexts = tree.result?.contexts?.map((c) => c.url);
  const ctx =
    tree.result?.contexts?.find((c) => c.url.startsWith('about:blank') || c.url.startsWith('data:'))
      ?.context ?? tree.result?.contexts?.[0]?.context;
  const r = await call('browsingContext.locateNodes', {
    context: ctx,
    locator: { type: 'css', value: '#host' },
    serializationOptions: { maxDomDepth: 20, includeShadowTree: 'all' },
  });
  out.closedText = JSON.stringify(r).match(/Closed via Playwright page/)
    ? 'found'
    : r.error
      ? `${r.error}: ${r.message}`
      : 'not found';
  out.beforeEnd = await p
    .evaluate(() => 1 + 1)
    .then(
      () => 'ok',
      (e) => e.message.split('\n')[0].slice(0, 80),
    );
  const end = await call('session.end', {});
  out.sessionEnd = end.error ? end.error : 'ok';
  ws.close();
  await new Promise((r) => setTimeout(r, 300));
  out.afterEnd = await p
    .evaluate(() => 1 + 1)
    .then(
      () => 'ok',
      (e) => e.message.split('\n')[0].slice(0, 80),
    );
  const p2 = await b.newPage();
  await p2.setContent('<p>x</p>');
  out.newPageAfterEnd = await p2
    .evaluate(() => 1 + 1)
    .then(
      () => 'ok',
      (e) => e.message.split('\n')[0].slice(0, 80),
    );
} catch (e) {
  out.error = e.message;
}
console.log(JSON.stringify(out, null, 1));
await b.close();

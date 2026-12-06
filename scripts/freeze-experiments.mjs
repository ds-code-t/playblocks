// Research probe (not product code), 2026-12-05, round 11: Grok round 3's open questions on freezing.
// F1 After virtual time is paused and released ("advance"), does the page's clock run ahead of real time?
// F2 Is there a way to take a second screenshot while animations are at rate 0 and virtual time is paused?
// Run: node scripts/freeze-experiments.mjs
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const html = `<style>@keyframes s{to{transform:translateX(120px)}}#a{width:20px;height:20px;background:red;animation:s 1s infinite}</style>
<div id=a></div><script>window.t=0;setInterval(()=>t++,50);window.d0=Date.now()</script>`;
const srv = createServer((q, r) => {
  r.setHeader('content-type', 'text/html');
  r.end(html);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${srv.address().port}/`;
const b = await chromium.launch({ channel: 'chrome' });
const results = {};
const open = async () => {
  const p = await b.newPage();
  await p.goto(url);
  await p.waitForTimeout(200);
  return { p, c: await p.context().newCDPSession(p) };
};
const clock = (p) => p.evaluate(() => ({ ticks: t, pageMs: Date.now() - d0 }));
const shot = (c) =>
  Promise.race([
    c.send('Page.captureScreenshot').then(() => 'ok'),
    new Promise((r) => setTimeout(() => r('hung'), 3000)),
  ]).catch((e) => `error ${e.message.slice(0, 40)}`);

// F1: does the page clock run ahead after release?
for (const release of ['advance', 'advance with budget 500 ms then advance']) {
  const { p, c } = await open();
  await c.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  await p.waitForTimeout(300);
  if (release === 'advance') await c.send('Emulation.setVirtualTimePolicy', { policy: 'advance' });
  else {
    const done = new Promise((r) => c.once('Emulation.virtualTimeBudgetExpired', r));
    await c.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 500 });
    await done;
    await c.send('Emulation.setVirtualTimePolicy', { policy: 'advance' });
  }
  const a = await clock(p);
  const w0 = Date.now();
  await new Promise((r) => setTimeout(r, 1000));
  const z = await clock(p);
  results[`F1 after "${release}": over 1 s of real time`] = {
    pageClockMovedMs: z.pageMs - a.pageMs,
    timerTicks: z.ticks - a.ticks,
    expectedTicksAtRealTime: Math.round((Date.now() - w0) / 50),
  };
  await p.close();
}
// F2: second screenshot while frozen
for (const [label, between] of [
  ['nothing between', async () => {}],
  [
    'advance with a 1 ms budget between',
    async (c) => {
      const done = new Promise((r) => c.once('Emulation.virtualTimeBudgetExpired', r));
      await c.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1 });
      await done;
      await c.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
    },
  ],
  ['pauseIfNetworkFetchesPending instead of pause', null],
]) {
  const { p, c } = await open();
  await c.send('Animation.enable');
  await c.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await c.send('Emulation.setVirtualTimePolicy', {
    policy: between === null ? 'pauseIfNetworkFetchesPending' : 'pause',
  });
  const t0 = await clock(p);
  const s1 = await shot(c);
  if (between) await between(c);
  const s2 = await shot(c);
  const s3 = s2 === 'ok' ? await shot(c) : 'skipped';
  const t1 = await clock(p).catch(() => ({ ticks: NaN }));
  results[`F2 ${label}`] = { shots: [s1, s2, s3], timerTicksDuring: t1.ticks - t0.ticks };
  await p.close().catch(() => {});
}
console.log(JSON.stringify(results, null, 1));
await b.close();
srv.close();
srv.closeAllConnections();
process.exit(0);

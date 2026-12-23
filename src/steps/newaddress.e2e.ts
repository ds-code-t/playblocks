// Most apps of one page write a new address with no load (`history.pushState`): the page is the one it was,
// so what a press brings up beside it is told, of that press. A page that loads is another one: nothing on
// it was there before, and none of it is told as new until a step has looked at it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

const GOES: Record<string, string> = {
  pushed: "history.pushState({}, '', '/orders/7')",
  replaced: "history.replaceState({}, '', '/orders/7?tab=2')",
  'a part of the page': "location.hash = 'orders'",
  'a load of its own': "location.href = '/loaded'",
};
const AFTER = [0, 300, 1000];

const SPEC = `import { pb, test } from 'playblocks';
const page = (go, after, message) => '<!doctype html><title>Shop</title><h1>Shop</h1><button id="b">Send</button><p>Your basket is empty.</p>' +
  '<script>const say = () => { const m = document.createElement("div"); m.setAttribute("role", "status"); m.textContent = "' + message + '";' +
  ' m.style.cssText = "position:fixed;right:20px;top:20px;padding:12px 20px;background:#222;color:#fff"; document.body.append(m); };' +
  'b.onclick = () => { ' + go + '; if (' + after + ') setTimeout(say, ' + after + '); else say(); }</script>';
for (const [name, go] of Object.entries(${JSON.stringify(GOES)}))
  for (const after of ${JSON.stringify(AFTER)})
    test(name + ' ' + after, async ({ page: p }) => {
      await p.context().route('https://shop.test/**', (r) =>
        r.fulfill({ contentType: 'text/html', body: page(go, after, r.request().url().endsWith('/loaded') ? 'Later' : 'Order sent') }));
      await p.goto('https://shop.test/');
      await pb('ensure the "Shop" Heading is visible');
      await pb('click the "Send" Button');
      await p.waitForTimeout(after + 900);
      await pb('ensure the "Shop" Heading is visible');
    });
`;

test('what appears beside a new address with no load is told of the step that brought it', async (t) => {
  const dir = freshProject(t, { 'address.spec.ts': SPEC });
  await runTests(dir, {});
  const { items } = await main(['records', 'list'], { out: () => {}, cwd: dir, env: {} });
  const told = (items as { id: string; title: string }[]).map(({ id, title }) => {
    const log = readFileSync(join(dir, 'playblocks-results', id, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as { k: string; st?: number; msg: string });
    const step = (st?: number) => log.find((e) => e.k === 'step' && e.st === st)?.msg;
    return [
      title,
      ...log
        .filter((e) => e.k === 'dom' && e.msg.startsWith('appeared: '))
        .map((e) => `${e.msg}, ${step(e.st)}`),
    ];
  });
  const sent = 'appeared: status "Order sent", click the "Send" Button';
  assert.deepEqual(
    told.sort(),
    Object.keys(GOES)
      .flatMap((name) =>
        AFTER.map((ms) => [`${name} ${ms}`, ...(name === 'a load of its own' ? [] : [sent])]),
      )
      .sort(),
  );
});

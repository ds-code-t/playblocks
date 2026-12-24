// A certificate or a proxy is told as the cause of a failure only where the network said so: a page that did
// not load, a service call that came back with it. A check of a page that says the same words, an order
// numbered 407 or `certificate has expired`, failed over what it read.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createSecure } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { selfSignedCert } from '../remote/index.ts';

/** A server's port, until the test ends. */
async function listening(t: TestContext, s: Server): Promise<number> {
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  t.after(() => {
    s.closeAllConnections();
    s.close();
  });
  return (s.address() as AddressInfo).port;
}

/**
 * Each test's line, and which of the two its failure is told as, if either; `later`: it fails a line after what
 * the network said, which a signal alone tells.
 */
const TESTS: Record<string, [line: string, cause?: 'certificate' | 'proxy', later?: true]> = {
  'an order numbered 407': ['ensure the 1st Cell is "Order 408"'],
  'words of a certificate': ['ensure the 2nd Cell is "certificate has expired, net::ERR_CERT_X"'],
  'words of a proxy': ['ensure the 3rd Cell is "Proxy Authentication Required"'],
  'a call that is not the proxy’s': ['call "busy407"'],
  'a call the proxy stops': ['call "login"', 'proxy'],
  'a call to a server nobody trusts': ['call "secure"', 'certificate'],
  'a call that says nothing of what it expects': [
    'call "bare", then ensure the 1st Cell is "in stock"',
    'certificate',
    true,
  ],
  'what a value quotes of such a call': [
    'save "{\\"status\\":0,\\"error\\":\\"a.b: self-signed certificate\\"}" as "x", then ensure the 1st Cell is "{{x}}"',
  ],
  'a page of a server nobody trusts': ['navigate to "https://127.0.0.1:SECURE/"', 'certificate'],
  'a page behind a proxy that asks': ['navigate to "http://shop.test/"', 'proxy'],
};

test('a failure is told as the network’s only where the network said so', async (t) => {
  const asks = createServer((_q, r) => r.writeHead(407, { 'proxy-authenticate': 'Basic realm="x"' }).end());
  const proxy = await listening(t, asks);
  const plain = await listening(
    t,
    createServer((q, r) => r.writeHead(q.url === '/busy-407' ? 500 : 407).end()),
  );
  const { cert, key } = selfSignedCert(['127.0.0.1'], 2);
  const secure = await listening(
    t,
    createSecure({ cert, key }, (_q, r) => r.end('hi')),
  );
  const call = (url: string) => `endpoint: ${url}\nexpect: { status: 200 }\n`;
  const dir = freshProject(t, {
    'profiles/default/profile.ts': `import { profile } from 'playblocks';
export default profile({ network: { proxies: { office: { url: 'http://127.0.0.1:${proxy}', noProxy: ['127.0.0.1'] } }, proxy: 'office' } });
`,
    'data/calls/busy407.yaml': call(`http://127.0.0.1:${plain}/busy-407`),
    'data/calls/login.yaml': call(`http://127.0.0.1:${plain}/x`),
    'data/calls/secure.yaml': call(`https://127.0.0.1:${secure}/`),
    'data/calls/bare.yaml': `endpoint: https://127.0.0.1:${secure}/\n`,
    't.spec.ts': `import { pb, test } from 'playblocks';
const tests = ${JSON.stringify(TESTS)} as Record<string, [string, string?]>;
for (const [name, [line]] of Object.entries(tests))
  test(name, async ({ page }) => {
    await page.setContent('<table><tr><td>Order 407</td><td>certificate has expired</td><td>407 Proxy Authentication Required</td></tr></table>');
    await pb(line.replace('SECURE', '${secure}'), { timeout: 300 });
  });
`,
  });
  await assert.rejects(runTests(dir, {}), /10 failed/);
  const cli = async (...argv: string[]) =>
    (await main(argv, { out: () => {}, cwd: dir, env: {} })).items ?? [];
  const runs = (await cli('records', 'list')) as { id: string; title: string }[];
  const kinds = ['certificate', 'proxy'];
  /** What says that a failure is the network's: its message, by its cause and its possible cause, and the signals. */
  const told = runs.map(({ id, title }) => {
    const of = (file: string) => readFileSync(join(dir, 'playblocks-results', id, file), 'utf8');
    const { errors } = JSON.parse(of('record.json')) as { errors: { msg: string }[] };
    const signals = of('signals.jsonl').trim().split('\n').filter(Boolean);
    const said = [
      kinds.filter((k) => errors[0]!.msg.includes(`likely root cause (${k})`)),
      kinds.filter((k) => errors[0]!.msg.includes(`this may be a ${k} problem`)),
      kinds.filter((k) => signals.some((l) => (JSON.parse(l) as { sig: string }).sig === k)),
    ];
    return [title, said];
  });
  const meant = Object.entries(TESTS).map(([title, [, cause, later]]) => [
    title,
    [!later, !later, true].map((says) => (says && cause ? [cause] : [])),
  ]);
  assert.deepEqual(told.sort(), meant.sort());
});

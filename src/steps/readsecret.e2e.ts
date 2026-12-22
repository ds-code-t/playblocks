// A secret read as another kind of value: a number, an amount of time, the parts of a reply. What it
// is read as is a secret too: no file a run leaves holds it, in a test that passes and one that fails.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** What a secret is read as, by the test that reads it; the number with its marks and zeros too. */
const TOLD: Record<string, RegExp> = {
  number: /7,?305,?918\.50?/g,
  'a number with its thousands marked': /8,?416,?029\.50?/g,
  'a number by a function': /9527031\.50?/g,
  'an amount of time': /15420000|4 hours 17/g,
  'an amount of time by a function': /19380000|5 hours 23/g,
  "a reply's texts": /tkn-Quokka-1|Wombat-7/g,
  "a reply's numbers": /6273014|5273014/g,
  'a reply by a function': /fkn-Quokka-2/g,
  YAML: /ykn-Quokka-3|4273014/g,
  'a secret of the environment': /1,?618,?033\.50?/g,
  'one among other words': /5,?772,?156\.50?/g,
  'sent and answered': /3,?141,?926\.50?/g,
  'kept for the run': /2,?718,?281\.50?/g,
};

const SPEC = `import { data, flow, pb, test } from 'playblocks';
// Put together here, so the test's own source, which a report quotes, holds none of them.
const put = (...parts) => parts.join('');
const HTML = '<label>Note <input value="other"></label>';
const open = async (page) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto('https://shop.test/');
};
const soft = { timeout: 200 };
test('kept', async () => {
  await pb('save "' + put('2,718', ',281.5') + '" mask as "pin"');
  await pb('save "{{pin}}" number to the run as "kept"');
});
test('read again', async () => {
  await pb('log "{{kept}}"');
  await pb('verify {{kept}} is 5', soft);
});
test('numbers', async ({ page }) => {
  await open(page);
  await pb('save "' + put('7305', '918.5') + '" mask as "pin"');
  await pb('save "{{pin}}" number as "n"');
  await pb('log "{{n}}"');
  await pb('set the "Note" Textbox to {{n}}');
  await pb('save "{{n}}" money as "price"');
  await pb('log "{{price}}"');
  await pb('save "' + put('8,416,', '029.5') + '" mask as "marked"');
  await pb('verify "{{marked}}" number is 5', soft);
  await pb('save {{marked}} number as "m"');
  await pb('log "{{m}}"');
  await pb('save "' + put('9527', '031.50') + '" kept secret as "third"');
  await pb('log "{{$number(third)}}"');
  await pb('save "{{secret:PIN}}" number as "own"');
  await pb('verify {{own}} is 5', soft);
  await pb('save "' + put('5772', '156.5') + '" kept secret as "due"');
  await pb('save "{{due}} USD" money as "bill"');
  await pb('log "{{bill}}"');
  const give = flow('Give', { inputs: { due: { kind: 'data' } } }, async () => { await pb('return "{{due}}" number'); });
  await give({ due: data.get('due') });
  await pb('return "{{due}}" number', { name: 'Due' });
  await pb('ensure {{Due}} is 5', soft);
});
test('time', async ({ page }) => {
  await open(page);
  await pb('save "' + put('4 hours', ' 17 minutes') + '" mask as "span"');
  await pb('save "{{span}}" duration as "d"');
  await pb('log "{{d}}"');
  await pb('save "' + put('5 hours', ' 23 minutes') + '" kept secret as "other"');
  await pb('log "{{$duration(other)}}"');
  await pb('ensure the "Note" Textbox is {{d}}', soft);
});
test('a reply', async ({ page }) => {
  await open(page);
  data.set('raw', JSON.stringify({ token: put('tkn', '-Quokka-1'), active: true, pin: +put('6273', '014'), of: [{ name: put('Wom', 'bat-7') }] }));
  await pb('save "{{raw}}" mask as "reply"');
  await pb('save "{{reply}}" json as "r"');
  await pb('log "{{r}}"');
  await pb('log "{{r.pin}}"');
  await pb('verify the "Note" Textbox is "{{r.token}}"', soft);
  data.set('raw', JSON.stringify({ token: put('fkn', '-Quokka-2'), pin: +put('5273', '014') }));
  await pb('save "{{raw}}" kept secret as "second"');
  await pb('save "{{$jsonToData(second)}}" as "s"');
  await pb('verify the "Note" Textbox is "{{s.token}}"', soft);
  data.set('raw', 'token: ' + put('ykn', '-Quokka-3') + '\\npin: ' + put('4273', '014'));
  await pb('save "{{raw}}" mask as "third"');
  await pb('save "{{third}}" yaml as "y"');
  await pb('verify the "Note" Textbox is "{{y.token}}"', soft);
  await pb('ensure the "Note" Textbox is "{{r.of[0].name}}"', soft);
});
test('a call', async () => {
  await pb('save "' + put('3141', '926.5') + '" mask as "pin"');
  await pb('save "{{pin}}" number as "n"');
  await pb('call "send"');
  await pb('ensure {{n}} is 5', soft);
});
`;

/** Masked values that are none of a type, or could be two of it: what the failure may not say, by the line. */
const REFUSED: [secret: string, line: string, told: RegExp][] = [
  ['6,841', 'save "{{pin}}" number as "n"', /6\.841|6841/],
  ['6,841', 'ensure "{{pin}}" number is 5', /6\.841|6841/],
  ['7,352', 'log "{{pin}}" number', /7\.352|7352/],
  ['09/11/2047', 'save "{{pin}}" date as "n"', /2047-(?:09-11|11-09)/],
  ['2041-02-30', 'save "{{pin}}" date as "n"', /2041|month 2|day 30/],
  ['$8,463', 'save "{{pin}}" money as "n"', /8\.463|8463/],
];

test('why a masked value is not read says nothing of what it is', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { data, pb, test } from 'playblocks';
const refused = ${JSON.stringify(REFUSED.map(([secret, line]) => [[...secret], line]))};
for (const way of ['mask', 'kept secret'])
  for (const [i, [letters, line]] of refused.entries())
    test([way, i, line].join(' '), async () => {
      data.set('raw', letters.join(''));
      await pb('save "{{raw}}" ' + way + ' as "pin"');
      await pb(line, { timeout: 200 });
    });
`,
  });
  let said = '';
  await assert.rejects(runTests(dir, {}), (e) => {
    said = String((e as Error).message);
    return /12 failed, 0 passed/.test(said);
  });
  const files = filesOf(dir);
  for (const [secret, line, told] of REFUSED)
    for (const re of [told, new RegExp(secret.replace(/[$/]/g, '\\$&'))])
      assert.deepEqual(
        [...files, ['the terminal', said]].flatMap(([p, all]) => {
          // A moment, a step's number and a hash may hold any four digits.
          const text = p.endsWith('.db') ? '' : all.replace(/\b(?:\d{9,}|[0-9a-f]{20,})\b/g, '');
          const m = re.exec(text);
          return m ? [`${p}: ${text.slice(Math.max(0, m.index - 60), m.index + 30)}`] : [];
        }),
        [],
        line,
      );
  assert.match(said, /cannot be read as number: it could be more than one, and is masked/);
  assert.match(said, /cannot be read as date: it is masked, so what is wrong with it is not said/);
});

/** Every file a run left, its text (a zipped page's too). */
function filesOf(dir: string): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    const p = join(dir, e.name);
    if (e.name === 'node_modules' || e.name.endsWith('spec.ts')) return [];
    if (e.isDirectory()) return filesOf(p);
    // What the run's workers hand each other their values in holds them as they are.
    if (e.name === 'store.json' || /\.(png|jpe?g|webm)$/.test(e.name)) return [];
    const bytes = readFileSync(p);
    return [[p, (e.name.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8')]];
  });
}

test('what a secret is read as stands in no file of a run', async (t) => {
  // The service answers with the number it was sent.
  const server = createServer((_q, r) => {
    r.setHeader('content-type', 'application/json');
    r.end(JSON.stringify({ sent: 3141926.5, ok: true }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
    'calls/send.call.json': JSON.stringify({
      name: 'send',
      method: 'POST',
      endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
      query: { pin: '{{n}}' },
      body: { pin: '{{n}}', all: ['{{n}}'] },
    }),
  });
  let said = '';
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_PIN: '1618033.5' }), (e) => {
    said = String((e as Error).message);
    return /5 failed, 1 passed/.test(said);
  });
  const files = filesOf(dir);
  const told = Object.entries(TOLD).flatMap(([what, re]) =>
    [...files, ['the terminal', said] as const].flatMap(([p, text]) =>
      [...text.matchAll(re)]
        .slice(0, 1)
        .map(
          (m) =>
            `${what}: ${p === 'the terminal' ? p : relative(dir, p)}: ${text.slice(Math.max(0, m.index - 40), m.index + 30)}`,
        ),
    ),
  );
  assert.deepEqual(told, []);
  // The failures say what was compared, masked, and a call's record keeps what is no secret.
  assert.match(said, /Textbox "Note" is "other", not "\*{6}"/);
  assert.match(said, /expected \*{6} to be "5"/);
  const call = files.find(([p, text]) => p.endsWith('record.json') && /"name": "send"/.test(text))![1];
  assert.match(call, /"all": \[\s*"\*{6}"\s*\]/);
  assert.match(call, /"sent": "\*{6}",\s*"ok": true/);
  assert.match(call, /"status": 200/);
});

// A secret on a live session, on Chrome: a page that says it again in every way a page can (as it is
// typed, late, in its address, its console, its errors, in a name too long for a line, cut in pieces)
// shows it in no reply of any operation and in no file the session leaves, whichever way the line says
// that it is one, and also where the page showed it before anything did.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { folderOfProcess } from '../data/index.ts';
import { decodePng } from '../select/index.ts';
import { filesLeft, tempDir } from '../../scripts/testkit.ts';
import { type Envelope, invoke, Registry } from '../registry/index.ts';
import { ops, SessionManager } from './index.ts';

const LONG = 'The note you left with us this morning, as it stands now: ';
const PAGE = `<!doctype html><title>Notes</title><style>.loud { text-transform: uppercase } .green { color: #0c0; font-weight: 900 }</style>
<label>Note <input id="note"></label> <label>Copy <input id="copy"></label>
<button id="long">Long</button> <button onclick="throw new Error('cannot send ' + note.value)">Send</button>
<p id="echo"></p><p id="found"></p><p id="cut"></p><p id="loud" class="loud"></p><p id="green" class="green"></p>
<p id="token"></p><h2 class="loud">Plain words</h2>
<script>
fetch('/token').then((r) => r.text()).then((t) => { token.textContent = t; });
note.oninput = () => {
  const v = note.value;
  echo.textContent = 'typed ' + v;
  copy.value = v;
  long.textContent = ${JSON.stringify(LONG)} + v + ' and more';
  cut.innerHTML = 'cut ' + v.slice(0, 4) + '<b>' + v.slice(4) + '</b>';
  loud.textContent = 'loud ' + v;
  green.textContent = v;
  document.title = 'Note ' + v;
  history.replaceState(null, '', '/?note=' + encodeURIComponent(v));
  localStorage.setItem('last ' + v, v);
  console.log('note', v, { v });
  fetch('/ask?q=' + encodeURIComponent(v)).then((r) => r.text()).then((t) => { found.textContent = t; });
};
</script>`;

/** The page's server: an answer to an early key comes after the answers to those typed next, the whole one last. */
async function site(t: { after(fn: () => void): void }): Promise<string> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const say = (body: string, type = 'text/plain') => res.writeHead(200, { 'content-type': type }).end(body);
    if (url.pathname === '/token') return void say(`token ${process.env.PAGE_TOKEN}`);
    if (url.pathname !== '/ask') return void say(PAGE, 'text/html');
    const q = url.searchParams.get('q') ?? '';
    setTimeout(() => say(`nothing found for ${q}`), q.length > 12 ? 600 : 400 - q.length * 25);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

/** The secret of each way to say that a value is one, and the line that types it. */
const WAYS = {
  'a secret by its name': {
    value: 'ZQ7x-Vault9 "kite" & co',
    line: 'enter "{{secret:NOTE}}" into the "Note" Textbox',
  },
  'kept secret': {
    value: 'WJ4k-Marble2 fern',
    line: 'save "WJ4k-Marble2 fern" kept secret as "n", then enter "{{n}}" into the "Note" Textbox',
  },
  $mask: {
    value: 'HV8p-Cobalt6 moss',
    line: `enter "{{$mask('HV8p-Cobalt6 moss')}}" into the "Note" Textbox`,
  },
};

for (const [i, [way, { value, line }]] of Object.entries(WAYS).entries())
  test(`${way}: typed on a live session, it is in no reply and in no file`, async (t) => {
    process.env.NOTE = WAYS['a secret by its name'].value;
    // Another one each time: what is masked once is masked for as long as the process lives.
    const TOKEN = `TKN-${i}e-Juniper`;
    process.env.PAGE_TOKEN = TOKEN;
    const base = await site(t);
    const cwd = tempDir(t, 'pb-livesecret-');
    const sessions = new SessionManager(cwd);
    t.after(() => sessions.stopAll());
    const registry = new Registry().add(...ops);
    const replies: Envelope[] = [];
    const call = async (op: string, input: Record<string, unknown> = {}, o = {}): Promise<Envelope> => {
      const env = await invoke(registry, op, input, { cwd, services: { sessions, registry }, ...o });
      replies.push(env);
      return env;
    };
    const full = { mode: 'full' as const };

    assert.ok((await call('session.start', { url: base, profile: { timeline: 'dense' } })).ok);
    await call('snap');
    await call('perf.trace', { action: 'start' });
    let typing = true;
    const step = call('step', { sentence: line }).finally(() => (typing = false));
    // What another call reads while the letters go in tells no beginning of it either.
    while (typing) for (const op of ['snap', 'logs', 'network']) await call(op, {}, full);
    const typed = await step;
    assert.ok(typed.ok, JSON.stringify(typed.err));
    const page = sessions.get().page!;
    assert.equal(await page.locator('#note').inputValue(), value, 'the page got the value itself');
    // What another call saw meanwhile is no change to tell; where the page is, always is.
    assert.match(JSON.stringify(typed.items), /page: Note \*{6}/);
    await page.waitForFunction((v) => document.querySelector('#found')?.textContent?.endsWith(v), value);
    await call('perf.trace', { action: 'stop' });

    // Checks and references are asked of the page as it is.
    const known = way === 'a secret by its name' ? '{{secret:NOTE}}' : value;
    const checks = [
      `ensure the "Copy" Textbox value is "${known}"`,
      `ensure the Text containing "typed ${known}" is visible`,
      'save the "Copy" Textbox value as "copy"',
      'ensure "{{copy}}" has a value',
    ];
    for (const sentence of checks) {
      const env = await call('step', { sentence });
      assert.ok(env.ok, `${sentence}: ${JSON.stringify(env.err)}`);
    }
    await call('step', { sentence: 'ensure the "Copy" Textbox value is "other"', timeout: 300 });
    await call('step', { sentence: 'click the "nothing found" Button', timeout: 300 });
    await call('step', { sentence: 'click the "Send" Button' });

    const outline = await call('snap');
    const lines = (outline.items ?? []).slice(1).map(String);
    assert.ok(
      lines.some((l) => /cut \*{6}/.test(l)),
      lines.join('\n'),
    );
    // A ref an outline names is the element's own, and what holds no secret is told as it is drawn.
    const long = lines.find((l) => l.includes('button "The note you left'))!.split(' ')[0]!;
    assert.ok((await call('act', { action: 'hover', target: long })).ok);
    await call('snap', {}, full);
    await call('snap', { focus: long }, full);
    await call('snap', { since: 's1-1' }, full);
    await call('snap.diff', { from: 's1-1', to: 'latest' });
    await call('glance');
    await call('find', { q: 'the Button containing "The note"' });
    await call('find', { q: `text=${value}` });
    await call('find.explain', { q: 'the Textbox' });
    await call('evidence', { target: long }, full);
    for (const op of ['session.list', 'state.digest', 'diagnose', 'network', 'logs'])
      await call(op, {}, full);
    await call('watch', { limit: 500, wait: 1 }, full);
    const rows = (await call('watch', { kinds: ['net'], match: '/ask' }, full)).items![0] as {
      rows: { id: string }[];
    };
    await call('net.get', { id: rows.rows.at(-1)!.id }, full);
    await call('net.search', { q: 'nothing found' }, full);
    await call('eval', { js: 'document.body.innerHTML' }, full);
    await call('eval', { js: '({ [note.value]: [note.value, document.title] })' }, full);
    await call('eval', { js: 'note.value + copy.value', pure: true }, full);
    await call('cdp', { method: 'DOM.getDocument', params: { depth: -1 } }, full);
    await call('ax.query', { role: 'button' }, full);
    await call('ax.query', { full: true }, full);
    await call('styles', { ref: long }, full);
    await call('listeners', { ref: long }, full);
    await call('screenshot', { path: 'plain.png' });
    await call('screenshot', { marks: true });
    await call('screenshot', { full: true, path: 'whole.png' });
    await call('mem.snapshot', {}, full);
    // A reply cut to a budget leaves the whole of it in a file.
    await call('eval', { js: 'document.body.innerHTML' }, { ...full, budget: 200 });
    const failed = replies.filter((r) => !r.ok).map((r) => `${r.op}: ${r.err?.msg}`);
    assert.equal(failed.length, 2, failed.join('\n'));

    const begun = value.slice(0, 4);
    for (const r of replies)
      assert.ok(!JSON.stringify(r).includes(begun), `${r.op}: ${around(JSON.stringify(r), begun)}`);
    const left = () => filesLeft(cwd);
    const kinds = ['frames/', '.focus-', 'watch/', 'bodies/', 'traces/', 'ax/', 'heaps/', 'out/', 'screens/'];
    for (const kind of kinds)
      assert.ok(
        left().some(([f]) => f.includes(kind)),
        `a file of ${kind}`,
      );
    const clean = (secret: string) => {
      for (const [file, text] of left())
        assert.ok(!text.includes(secret), `${file}: ${around(text, secret)}`);
    };
    clean(begun);
    // Its green words are painted over in every picture.
    for (const [file] of left().filter(([f]) => f.endsWith('.png'))) {
      const { data } = decodePng(readFileSync(join(cwd, file)));
      let green = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] < 60 && data[i + 1] > 150 && data[i + 2] < 60) green++;
      assert.equal(green, 0, `${file} shows ${green} green pixels`);
    }

    // A value the page showed from the start, found to be a secret by a line of now: what was kept of it
    // before is masked too, and the pages kept still open by their ids.
    assert.ok(left().some(([, text]) => text.includes(TOKEN)));
    replies.length = 0;
    assert.ok((await call('step', { sentence: 'enter "{{secret:PAGE_TOKEN}}" into the "Copy" Textbox' })).ok);
    await call('snap.diff', { from: 's1-1', to: 's1-3' });
    await call('snap', { since: 's1-2' });
    await call('watch', { limit: 500 }, full);
    for (const r of replies) assert.ok(r.ok && !JSON.stringify(r).includes(TOKEN), JSON.stringify(r));
    const before = left().filter(([f]) => !/traces|heaps|out\/|ax\//.test(f));
    for (const [file, text] of before) assert.ok(!text.includes(TOKEN), `${file}: ${around(text, TOKEN)}`);
    await sessions.stopAll();
    clean(begun);
  });

test('a card number typed into a page that never answers leaves the replies to be read, and its digits in the refs', async (t) => {
  const server = createServer((req, res) => {
    // An early key is answered and the last one never is: the page may still tell of it, for good. It says
    // how the number begins once, so nothing sees it repeated.
    if (req.url!.startsWith('/ask?early')) return void setTimeout(() => res.end('no card like 41118'), 150);
    if (req.url!.startsWith('/ask')) return;
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><title>Pay 4</title>
<label>Card <input id="card"></label><p>Step 4 of 41</p><p id="found"></p>
${Array.from({ length: 60 }, (_, i) => `<button>Card ${i}</button>`).join('')}
<script>card.oninput = () => {
  if (card.value.length === 5) fetch('/ask?early').then((r) => r.text()).then((x) => { found.textContent = x; });
  if (card.value.length < 16) return;
  fetch('/ask?last=' + card.value);
  // Longer than a kept page writes a text: cut there, it would end in six digits of the number.
  found.title = 'w '.repeat(247) + card.value;
};</script>`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  process.env.PLAYBLOCKS_SECRET_CARD = '4111854296307415';
  t.after(() => delete process.env.PLAYBLOCKS_SECRET_CARD);
  const cwd = tempDir(t, 'pb-livecard-');
  const sessions = new SessionManager(cwd);
  t.after(() => sessions.stopAll());
  const registry = new Registry().add(...ops);
  const call = (op: string, input: Record<string, unknown> = {}) =>
    invoke(registry, op, input, { cwd, services: { sessions, registry } });
  await call('session.start', { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
  const typed = await call('step', { sentence: 'enter "{{secret:CARD}}" into the "Card" Textbox' });
  await sessions.get().page!.waitForFunction(() => document.querySelector('#found')!.textContent);
  const lines = (await call('snap')).items!.slice(1).map(String);
  assert.ok(
    lines.some((l) => /text "Step 4 of 41"/.test(l)),
    lines.join('\n'),
  );
  assert.ok(
    lines.some((l) => /text "no card like \*{6}"/.test(l)),
    lines.join('\n'),
  );
  assert.equal(lines.filter((l) => /^n\d+ button "Card \d+"/.test(l)).length, 60);
  for (const said of [typed.items, lines]) assert.doesNotMatch(JSON.stringify(said), /redacted|4111/);
  const pages = filesLeft(cwd).filter(([f]) => f.includes('/frames/'));
  assert.ok(pages.some(([, text]) => text.includes('w w ******')));
  for (const [file, text] of pages) assert.ok(!text.includes('w 4111'), file);
});

const FIELDS = `<!doctype html><title>Fields</title>
<label>Pass <input type="password" value="osprey-lane-77"></label>
<label>Card number <input autocomplete="cc-number" value="4929 1111 1111 1238"></label>
<label>Key <input oninput="this.value = this.value.toUpperCase(); echo.textContent = 'for ' + this.value"></label>
<div id="host"></div><p id="echo">nothing</p><label>Note <input></label>
<script>
const root = host.attachShadow({ mode: 'closed' });
root.innerHTML = '<label>Voucher <input></label>';
root.querySelector('input').oninput = (e) => { e.target.value = e.target.value.toUpperCase(); };
</script>`;

test('what a field holds, what a page makes of a secret there, and what a step saves to the run, on a live session', async (t) => {
  const server = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(FIELDS));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const cwd = tempDir(t, 'pb-livefields-');
  // Another session's store, left by a process that was ended.
  const ended = join(cwd, '.playblocks', 'sessions-run', '4194305');
  mkdirSync(ended, { recursive: true });
  writeFileSync(join(ended, 'store.json'), '{"values":{"old":"plover-reed-31"}}');
  const sessions = new SessionManager(cwd);
  t.after(() => sessions.stopAll());
  const registry = new Registry().add(...ops);
  const replies: Envelope[] = [];
  const step = async (sentence: string, more: Record<string, unknown> = {}) => {
    const env = await invoke(
      registry,
      'step',
      { sentence, ...more },
      { cwd, services: { sessions, registry } },
    );
    replies.push(env);
    return env;
  };
  const passes = async (...lines: string[]) => {
    for (const line of lines) {
      const env = await step(line);
      assert.ok(env.ok, `${line}: ${JSON.stringify(env.err)}`);
    }
  };
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const start = () => invoke(registry, 'session.start', { url }, { cwd, services: { sessions, registry } });
  await start();
  await passes(
    'save the "Pass" Textbox value as "pass"',
    'log "{{pass}}"',
    'enter "{{pass}}" into the "Note" Textbox',
    'ensure the "Note" Textbox is "{{pass}}"',
    'save every Textbox value as "all"',
    'save the "Pass" Textbox text as "text"',
    'ensure "{{text}}" is "{{pass}}"',
    'save "curlew-tarn-29" kept secret to the run as "key"',
    'enter "{{key}}" into the "Key" Textbox',
    'enter "{{key}}" into the "Voucher" Textbox',
  );
  assert.equal(await sessions.get().page!.locator('input').nth(3).inputValue(), 'osprey-lane-77');
  assert.equal((await step('ensure the "Card number" Textbox is "wrong"', { timeout: 200 })).ok, false);
  assert.equal((await step('ensure the "Voucher" Textbox is "wrong"', { timeout: 200 })).ok, false);
  replies.push(await invoke(registry, 'snap', {}, { cwd, services: { sessions, registry } }));
  const secret = /osprey|4929 1111|curlew|tarn-29|plover/i;
  for (const env of replies) assert.doesNotMatch(JSON.stringify(env), secret);
  assert.match(JSON.stringify(replies.at(-1)), /for \*{6}/);
  // The store of the run holds a value as it is, as long as a session may read it, and in no run's folder.
  const left = () => filesLeft(cwd).filter(([, text]) => secret.test(text));
  const own = basename(folderOfProcess(join(cwd, '.playblocks', 'sessions-run')));
  assert.deepEqual(
    left().filter(([f]) => !f.startsWith(`.playblocks/sessions-run/${own}/`)),
    [],
  );
  await start();
  await sessions.stop();
  await passes('ensure "{{key}}" has a value');
  await sessions.stopAll();
  assert.deepEqual(left(), []);
  await start();
  assert.equal(
    (await step('ensure "{{key}}" has a value', { timeout: 200 })).ok,
    false,
    'it ended with them',
  );
});

test('a plain value typed into a password field by a step or by an agent itself is told by nothing after', async (t) => {
  const page = `<!doctype html><title>Sign in</title><label>Password <input type="password" oninput="said.textContent = 'for ' + this.value; console.log('now ' + this.value)"></label><label>Note <input></label><p id="said">-</p>`;
  const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(page));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const ways: Record<string, (value: string) => [op: string, input: Record<string, unknown>][]> = {
    'by a line': (v) => [['step', { sentence: `enter "${v}" into the "Password" Textbox` }]],
    'by act': (v) => [['act', { action: 'type', target: 'the "Password" Textbox', text: v }]],
    'where the focus is': (v) => [
      ['act', { action: 'click', target: 'the "Password" Textbox' }],
      ['act', { action: 'type', target: 'page', text: v }],
    ],
  };
  for (const [name, calls] of Object.entries(ways)) {
    const cwd = tempDir(t, 'pb-plain-');
    writeFileSync(join(cwd, 'package.json'), '{}');
    const sessions = new SessionManager(cwd);
    t.after(() => sessions.stopAll());
    const registry = new Registry().add(...ops);
    const ask = async (op: string, input: Record<string, unknown> = {}) => {
      const env = await invoke(registry, op, input, { cwd, services: { sessions, registry } });
      assert.ok(env.ok, `${name}, ${op}: ${JSON.stringify(env.err)}`);
      return JSON.stringify(env);
    };
    await ask('session.start', { url });
    const value = `kestrel-${name.replaceAll(' ', '-')}-moon`;
    // The line, or the call, is the agent's own; what the page makes of it is not told back.
    for (const [op, input] of calls(value)) await ask(op, input);
    const told = [
      await ask('snap'),
      await ask('step', { sentence: 'ensure the "Password" Textbox is filled' }),
    ];
    assert.equal(await sessions.get().page!.locator('input').first().inputValue(), value, name);
    for (const reply of told) assert.ok(!reply.includes('kestrel'), around(reply, 'kestrel'));
    assert.match(told[0], /for \*{6}/, name);
    assert.deepEqual(
      filesLeft(cwd).filter(([, text]) => text.includes(value)),
      [],
      name,
    );
    await sessions.stopAll();
  }
});

test('passwords typed one after the other into one field leave no part of one cut in two by the next', async (t) => {
  const page = `<!doctype html><title>Sign in</title><label>Password <input type="password" oninput="said.textContent = 'You typed ' + this.value + ' now'"></label><p id="said">-</p>`;
  const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(page));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const cwd = tempDir(t, 'pb-three-');
  writeFileSync(join(cwd, 'package.json'), '{}');
  const sessions = new SessionManager(cwd);
  t.after(() => sessions.stopAll());
  const registry = new Registry().add(...ops);
  const ask = async (op: string, input: Record<string, unknown>) => {
    const env = await invoke(registry, op, input, { cwd, services: { sessions, registry } });
    assert.ok(env.ok, `${op}: ${JSON.stringify(env.err)}`);
    return JSON.stringify(env);
  };
  await ask('session.start', { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
  const typed = ['kestrelmoonA', 'ploverreedB', 'ospreylaneS', 'heronweirQ'];
  for (const text of typed) {
    // A press on the field puts the caret in the middle of what stands there.
    await ask('act', { action: 'type', target: 'the "Password" Textbox', text });
    assert.match(await ask('snap', {}), /You typed (\*{6})+ now/, text);
  }
  const field = await sessions.get().page!.locator('input').inputValue();
  assert.ok(
    typed.some((text) => !field.includes(text)),
    'one was typed into another',
  );
  // The page's own source goes on with a quote.
  assert.deepEqual(
    filesLeft(cwd)
      .filter(([, text]) => /You typed \**[a-z]/i.test(text))
      .map(([file]) => file),
    [],
  );
  await sessions.stopAll();
});

test('a key that stands in boxes nobody typed in, and one the watch cuts between two words, are in no reply and in no file', async (t) => {
  const words = 'Zebru qvilt 48 mqrbza';
  const long = `${'word '.repeat(37)}${words} and more`;
  const page = `<!doctype html><title>Key</title><p>Your key</p><div>${['LIC-TR4V', 'Q9ZK', '2MW7']
    .map((part, i) => `<label>P${i + 1} <input value="${part}"></label>`)
    .join('')}</div><label>Note <textarea id="note"></textarea></label>
    <button id="long" onclick="said.className = 'on'">${'word '.repeat(9)}${words} and more</button><pre id="said">${'word '.repeat(9)}${words} and more</pre>`;
  const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(page));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const cwd = tempDir(t, 'pb-boxes-');
  writeFileSync(join(cwd, 'package.json'), '{}');
  const sessions = new SessionManager(cwd);
  t.after(() => sessions.stopAll());
  const registry = new Registry().add(...ops);
  const told: string[] = [];
  const ask = async (op: string, input: Record<string, unknown> = {}, ok = true) => {
    const env = await invoke(registry, op, input, { cwd, services: { sessions, registry } });
    assert.equal(env.ok, ok, `${op}: ${JSON.stringify(env)}`);
    told.push(`${op}: ${JSON.stringify(env)}`);
  };
  process.env.BOXED = 'tr4v-q9zk-2mw7';
  process.env.PARTED = words;
  await ask('session.start', { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
  // Said once, so that they are known.
  told.length = 0;
  await ask('step', { sentence: 'log "{{secret:BOXED}} {{secret:PARTED}}"' });
  await ask('step', { sentence: 'ensure the "P2" Textbox is "wrong"' }, false);
  await ask('step', { sentence: 'save the "P1" Textbox value as "p", then log "{{p}}"' });
  await ask('eval', { js: '[...document.querySelectorAll("input")].map((x) => x.value).join(" ")' });
  await ask('ax.query', { role: 'textbox' });
  await ask('step', { sentence: 'click the 1st Button' });
  const live = sessions.get().page!;
  await live.locator('#note').fill(long);
  await live.locator('#note').press('Tab');
  await live.waitForTimeout(500);
  await ask('watch', { limit: 200 });
  await ask('snap');
  assert.ok(
    told.at(-2)!.includes('"sub":"change"') && told.at(-2)!.includes('"sub":"mutation"'),
    told.at(-2),
  );
  await sessions.stopAll();
  const found = /TR4V|Q9ZK|2MW7|Zebru|qvilt|mqrbza/i;
  assert.deepEqual(
    [...told, ...filesLeft(cwd).map(([p, text]) => `${p}: ${text}`)].flatMap((text) => {
      const at = text.search(found);
      return at < 0 ? [] : [`${text.slice(0, 40)}: …${text.slice(Math.max(0, at - 120), at + 60)}…`];
    }),
    [],
  );
});

const around = (text: string, what: string): string => {
  const at = text.indexOf(what);
  return text.slice(Math.max(0, at - 160), at + 60);
};

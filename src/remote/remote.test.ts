import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createSecureContext } from 'node:tls';
import { test } from 'node:test';
import { join } from 'node:path';
import { tempDir } from '../../scripts/testkit.ts';
import {
  checkGithubToken,
  forgetGithubAnswers,
  type InstallDeps,
  installMachine,
  ipAllowed,
  MachineQueue,
  meets,
  noteProblem,
  noteTestDone,
  pickMachine,
  readMachinesState,
  requirementTerms,
  sameFingerprint,
  selfSignedCert,
  unbench,
  versionMismatch,
} from './index.ts';

test('the allowlist: addresses and subnets, IPv4 seen through IPv6, IPv6 subnets', () => {
  assert.ok(ipAllowed('10.20.3.4', ['10.20.0.0/16']));
  assert.ok(!ipAllowed('10.21.3.4', ['10.20.0.0/16']));
  assert.ok(ipAllowed('::ffff:10.20.3.4', ['10.20.0.0/16']));
  assert.ok(ipAllowed('192.168.1.7', ['192.168.1.7']));
  assert.ok(!ipAllowed('192.168.1.8', ['192.168.1.7']));
  assert.ok(ipAllowed('fd00::12', ['fd00::/8']));
  assert.ok(!ipAllowed('::1', ['127.0.0.1']));
  assert.ok(!ipAllowed(undefined, ['0.0.0.0/0']));
});

test('a self-signed certificate works as a TLS identity and its fingerprint compares loosely', () => {
  const c = selfSignedCert(['vdi-07', 'localhost', '127.0.0.1', '::1']);
  assert.doesNotThrow(() => createSecureContext({ cert: c.cert, key: c.key }));
  assert.match(c.fingerprint, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  assert.ok(sameFingerprint(c.fingerprint, c.fingerprint.replaceAll(':', '').toLowerCase()));
  assert.ok(!sameFingerprint(c.fingerprint, ''));
});

test('the version check refuses another PlayBlocks and another Playwright minor, with a clear message', () => {
  const here = { playblocks: '1.2.0', playwright: '1.65.2', name: 'vdi-07' };
  assert.equal(versionMismatch(here, { playblocks: '1.2.0', playwright: '1.65.0', name: 'pc' }), undefined);
  assert.match(
    versionMismatch(here, { playblocks: '1.3.0', name: 'pc' })!,
    /PlayBlocks 1\.2\.0 runs on vdi-07, but pc has 1\.3\.0.*machine install --version 1\.3\.0/,
  );
  assert.match(versionMismatch(here, { playblocks: '1.2.0', playwright: '1.66.0' })!, /same major and minor/);
  assert.match(versionMismatch(here, {})!, /did not say its PlayBlocks version/);
});

test('the GitHub check: organisation or team membership, cached by a hash of the token', async (t) => {
  let calls = 0;
  const api = createServer((req, res) => {
    calls++;
    const auth = req.headers.authorization;
    res.setHeader('content-type', 'application/json');
    if (req.url === '/user') {
      if (auth === 'Bearer good' || auth === 'Bearer outsider')
        return res.end(JSON.stringify({ login: auth === 'Bearer good' ? 'dan' : 'eve' }));
      res.statusCode = 401;
      return res.end('{}');
    }
    if (req.url === '/user/memberships/orgs/acme')
      return auth === 'Bearer good' ? res.end('{"state":"active"}') : ((res.statusCode = 404), res.end('{}'));
    if (req.url === '/orgs/acme/teams/qa/memberships/dan') return res.end('{"state":"active"}');
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise<void>((r) => api.listen(0, '127.0.0.1', () => r()));
  t.after(() => api.close());
  const url = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  const dir = tempDir(t, 'pb-gh-');
  const cache = join(dir, 'cache.json');
  forgetGithubAnswers();
  const ok = await checkGithubToken('good', { org: 'acme', api: url }, cache);
  assert.deepEqual([ok.ok, ok.login], [true, 'dan']);
  const n = calls;
  await checkGithubToken('good', { org: 'acme', api: url }, cache);
  assert.equal(calls, n, 'asked once: the answer is cached');
  assert.ok((await checkGithubToken('good', { org: 'acme', team: 'qa', api: url })).ok);
  const no = await checkGithubToken('outsider', { org: 'acme', api: url });
  assert.match(no.why!, /eve is not an active member of the organisation acme/);
  assert.match(
    (await checkGithubToken('bad', { org: 'acme', api: url })).why!,
    /did not accept the token \(HTTP 401\)/,
  );
  assert.match((await checkGithubToken(undefined, { org: 'acme', api: url })).why!, /no GitHub token/);
});

test('the queue: slots by priority, the desktop lease not waiting on its own run, expiry, force, pause', async (t) => {
  const dir = tempDir(t, 'pb-queue-');
  let now = 1_000_000;
  const q = new MachineQueue({
    machine: 'vdi-07',
    slots: 2,
    stateDir: dir,
    now: () => now,
    waitingStaleMs: 300_000,
    slotStaleMs: 600_000,
  });
  const who = (run: string, test = '') => ({ run, user: 'dan', initiator: 'pc', test });
  const a = await q.enter('slot', who('r1', 'a'));
  const b = await q.enter('slot', who('r1', 'b'));
  assert.deepEqual([a.state, b.state], ['granted', 'granted']);
  const low = await q.enter('slot', { ...who('r2', 'low'), priority: 0 });
  now += 10;
  const high = await q.enter('slot', { ...who('r3', 'high'), priority: 5 });
  assert.equal(low.state, 'waiting');
  assert.equal((await q.ask(high.ticket!)).position, 1, 'higher priority is served first');
  assert.match((await q.ask(low.ticket!)).holder!.what, /all 2 slots of vdi-07/);
  q.leave(a.ticket!);
  await q.grant();
  assert.equal((await q.ask(high.ticket!)).state, 'granted');
  assert.equal((await q.ask(low.ticket!)).state, 'waiting');
  // The desktop: run r1 takes it, r1 again does not wait, r2 waits and sees the holder.
  const d1 = await q.enter('desktop', { ...who('r1', 'a'), expiresMs: 60_000 });
  const d1b = await q.enter('desktop', who('r1', 'b'));
  const d2 = await q.enter('desktop', who('r2', 'x'));
  assert.deepEqual([d1.state, d1b.state, d2.state], ['granted', 'granted', 'waiting']);
  assert.equal(d2.holder?.run, 'r1');
  // A refresh keeps it; past its time without one it lapses and r2 gets it.
  now += 50_000;
  q.refresh(d1.ticket!);
  await q.ask(d2.ticket!);
  now += 50_000;
  for (const x of [d1, d1b, low]) await q.ask(x.ticket!);
  assert.equal((await q.ask(d2.ticket!)).state, 'waiting');
  now += 61_000;
  await q.ask(d2.ticket!);
  assert.equal((await q.ask(d2.ticket!)).state, 'granted', 'the lease expired and passed on');
  // Force takes it over at once.
  const f = await q.enter('desktop', { ...who('r9'), force: true });
  assert.equal(f.state, 'granted');
  assert.equal(q.lease?.run, 'r9');
  // Paused: no new tests; the lease file is on disk.
  q.closed = 'paused centrally (maintenance)';
  assert.equal((await q.enter('slot', who('r4'))).state, 'refused');
  const again = new MachineQueue({ machine: 'vdi-07', slots: 2, stateDir: dir, now: () => now });
  assert.equal(again.lease?.run, 'r9', 'the lease survives a restart');
});

test('a Selenium Grid session counts as the desktop taken', async () => {
  const q = new MachineQueue({
    machine: 'm',
    slots: 1,
    desktopBusy: async () => 'a Selenium Grid session on this machine',
  });
  const d = await q.enter('desktop', { run: 'r', user: 'u', initiator: 'i' });
  assert.equal(d.state, 'waiting');
  assert.match(d.holder!.initiator, /Selenium Grid/);
});

test('benching: three machine problems in a row; plain timeouts only across tests; a test without one resets it', (t) => {
  const file = join(tempDir(t, 'pb-bench-'), 'machines.json');
  const bench = { after: 3, timeoutsAcross: 2 };
  assert.equal(noteProblem('vdi-1', 'connect', 'refused', { bench, file }), undefined);
  assert.equal(noteProblem('vdi-1', 'browser', 'no chrome', { bench, file }), undefined);
  noteTestDone('vdi-1', { file });
  assert.equal(readMachinesState(file).machines['vdi-1'].streak.length, 0, 'a good test resets the streak');
  // Timeouts of one test do not count; of two different tests, they do.
  assert.equal(noteProblem('vdi-1', 'timeout', 't', { test: 'a', bench, file }), undefined);
  assert.equal(noteProblem('vdi-1', 'timeout', 't', { test: 'a', bench, file }), undefined);
  assert.equal(readMachinesState(file).machines['vdi-1'].streak.length, 0);
  noteProblem('vdi-1', 'timeout', 't', { test: 'b', bench, file });
  noteProblem('vdi-1', 'hung', 'tree took 120 s', { bench, file });
  const why = noteProblem('vdi-1', 'connect', 'refused', { bench, file });
  assert.match(why!, /3 machine problems in a row: timeout, hung, connect/);
  assert.ok(readMachinesState(file).machines['vdi-1'].benched);
  unbench('vdi-1', file);
  assert.equal(readMachinesState(file).machines['vdi-1'].benched, undefined);
  assert.equal(noteProblem('vdi-2', 'connect', 'x', { file, bench: 'off' }), undefined);
  for (const test of ['a', 'b', 'c']) noteProblem('vdi-2', 'timeout', 't', { test, file, bench: 'off' });
  assert.equal(
    readMachinesState(file).machines['vdi-2'].streak.length,
    1,
    'off: a plain timeout never counts',
  );
});

test('requirements and load balancing: "Windows 11 with Edge", minimum shares, the least busy', () => {
  assert.deepEqual(requirementTerms('Windows 11 with Edge'), ['windows 11', 'edge']);
  const win11 = {
    name: 'vdi-1',
    os: { name: 'windows', label: 'Windows 11' },
    browsers: ['msedge', 'chrome'],
    tags: ['finance'],
  };
  const win10 = { name: 'vdi-2', os: { name: 'windows', label: 'Windows 10' }, browsers: ['chrome'] };
  assert.ok(meets(win11, 'Windows 11 with Edge'));
  assert.ok(!meets(win10, 'Windows 11 with Edge'));
  assert.ok(meets(win11, 'tag:finance'));
  assert.ok(meets(win10, 'vdi-2'));
  const c = (name: string, look: typeof win11 | typeof win10, inUse: number, min?: number) => ({
    entry: { name, ...(min ? { min } : {}) },
    look,
    load: { slots: 2, inUse, waiting: 0 },
    reachable: true,
  });
  const cands = [
    c('vdi-1', win11, 2, 1),
    c('vdi-3', { ...win11, name: 'vdi-3' }, 0, 1),
    c('vdi-2', win10, 0),
  ];
  // Each first gets its minimum; then the least busy.
  assert.equal(pickMachine('Windows 11', cands, { 'vdi-3': 1 }).pick?.entry.name, 'vdi-1');
  assert.equal(pickMachine('Windows 11', cands, { 'vdi-1': 1, 'vdi-3': 1 }).pick?.entry.name, 'vdi-3');
  const r = pickMachine(
    'Windows 11',
    cands,
    {},
    {
      machines: {
        'vdi-1': {
          streak: [],
          timeouts: [],
          stats: { tests: 0, failed: 0, problems: {} },
          benched: { at: 0, reason: 'x' },
        },
      },
    },
  );
  assert.equal(r.pick?.entry.name, 'vdi-3');
  assert.ok(r.why.some((w) => /vdi-1: benched/.test(w)));
  assert.match(pickMachine('Mac', cands, {}).why.join(), /does not meet "Mac"/);
});

test('the installer sets the machine up itself: npm through node, a login start only when asked, no script or shell', () => {
  const o = {
    version: '1.2.0',
    allow: ['10.20.0.0/16'],
    org: 'acme',
    team: 'qa',
    name: 'vdi-07',
    tags: ['edge'],
  };
  const fake = (platform: string) => {
    const ran: { cmd: string; args: string[] }[] = [];
    const written = new Map<string, string>();
    const helper: { cmd: string; args: Record<string, unknown> }[] = [];
    const deps: InstallDeps = {
      platform,
      home: '/home/test',
      node: '/usr/bin/node',
      npmCli: '/usr/lib/npm-cli.js',
      run: (cmd, args) => {
        ran.push({ cmd, args });
        return { status: 0, out: '' };
      },
      write: (f, t) => written.set(f, t),
      exists: () => false,
      helper: (cmd, args) => helper.push({ cmd, args }),
    };
    return { deps, ran, written, helper };
  };
  // By default it installs and starts nothing.
  const plain = fake('win32');
  assert.deepEqual(installMachine(o, plain.deps).autostart, { skipped: 'not asked for' });
  assert.equal(plain.helper.length, 0);
  assert.equal(plain.ran.length, 1);
  const win = fake('win32');
  const p = installMachine({ ...o, autostart: true }, win.deps);
  assert.deepEqual(win.ran[0], {
    cmd: '/usr/bin/node',
    args: ['/usr/lib/npm-cli.js', 'install', '--no-audit', '--no-fund', 'playblocks@1.2.0'],
  });
  assert.equal(win.helper[0].cmd, 'autostart');
  assert.match(
    String(win.helper[0].args.args),
    /bin\.js machine\.serve --port 4460 --allow 10\.20\.0\.0\/16 --org acme --team qa --name vdi-07/,
  );
  assert.ok(!win.ran.some((r) => /powershell|cmd(\.exe)?$|^sh$/.test(r.cmd)), 'no script host or shell');
  assert.match(p.serve.join(' '), /machine\.serve/);
  const lin = fake('linux');
  installMachine({ ...o, wholeRun: true, autostart: true }, lin.deps);
  assert.match([...lin.written.values()].join(), /ExecStart="\/usr\/bin\/node" .*"--whole-run"/);
  assert.deepEqual(lin.ran.at(-1)?.args, ['--user', 'enable', '--now', 'playblocks-machine.service']);
  // --plan only says what it would do.
  const planned = fake('darwin');
  assert.match(
    JSON.stringify(installMachine({ ...o, autostart: true }, planned.deps, true).autostart),
    /launch agent/,
  );
  assert.equal(planned.ran.length + planned.written.size, 0);
  assert.throws(() => installMachine({ ...o, allow: [] }, fake('linux').deps), /--allow/);
});

test('a large result crosses by its fingerprint first; the bytes only when this computer lacks them', async () => {
  const { BLOB_FROM, wireResult } = await import('./server.ts');
  const { blobOf } = await import('./client.ts');
  const session: { blobs?: Map<string, Buffer> } = {};
  assert.deepEqual(wireResult(Buffer.from('small'), session), {
    $b64: Buffer.from('small').toString('base64'),
  });
  const big = Buffer.alloc(BLOB_FROM + 10, 7);
  const ref = wireResult(big, session) as { $blob: string; size: number };
  assert.equal(ref.size, big.length);
  assert.match(ref.$blob, /^[0-9a-f]{64}$/);
  assert.ok(session.blobs?.has(ref.$blob), 'kept on the machine for blob.get');
  let fetched = 0;
  const fetch = async () => {
    fetched++;
    return { $b64: session.blobs!.get(ref.$blob)!.toString('base64') };
  };
  assert.ok((await blobOf(ref, fetch)).equals(big));
  assert.ok((await blobOf(ref, fetch)).equals(big));
  assert.equal(fetched, 1, 'the same picture again is never sent twice');
  // Bytes that do not match their fingerprint are refused.
  const other = { $blob: 'ab'.repeat(32), size: 3 };
  await assert.rejects(
    blobOf(other, async () => ({ $b64: 'AAAA' })),
    /damaged/,
  );
  // The machine keeps only the newest few.
  for (let k = 0; k < 20; k++) wireResult(Buffer.alloc(BLOB_FROM, k), session);
  assert.equal(session.blobs?.size, 16);
});

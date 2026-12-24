import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readdirSync,
  realpathSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

const SECRET = 's3cr3t-value-42';

function sh(cwd: string, ...args: string[]) {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@x',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@x',
    },
  });
  assert.equal(r.status, 0, r.stderr);
}

async function cli(cwd: string, ...argv: string[]): Promise<Envelope> {
  let line = '';
  return main(argv, { out: (l) => (line = l), cwd, env: {} }).then((env) => {
    assert.deepEqual(JSON.parse(line), JSON.parse(JSON.stringify(env)));
    return env;
  });
}

function allText(dir: string): string {
  let out = '';
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    out += statSync(p).isDirectory() ? allText(p) : readFileSync(p, 'latin1');
  }
  return out;
}

test('a sample suite produces records; a record reruns at the same commit', async (t) => {
  const dir = freshProject(t, {
    '.gitignore': 'node_modules\nplayblocks-results\ntest-results\n.playblocks\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'shop.spec.ts': `import { readFileSync } from 'node:fs';
import { test, expect, pb, step, entity, log, resolve } from 'playblocks';

test('checkout', async ({ page }) => {
  await step('open cart', async () => {
    entity('account', 'ACC-1001', { role: 'buyer' }, 'write');
    log('cart opened');
    await page.setContent('<button>Pay</button>');
  });
  await step('pay', async () => {
    await page.getByRole('button', { name: 'Pay' }).click();
    expect(readFileSync(new URL('./value.txt', import.meta.url), 'utf8').trim()).toBe('changed');
  });
});

test('fails on an entity', async () => {
  entity('case', 'CASE-77');
  throw new Error('case CASE-77 not found');
});

test('uses a secret', async () => {
  const pw = resolve('{{secret:password}}');
  log('typing ' + pw);
  expect(pw).toBe('${SECRET}');
});

test('a line that is refused', async ({ page }) => {
  await page.setContent('<button>Pay</button>');
  await pb('clik the "Pay" Button', { page });
});
`,
    'package.json': '{ "type": "module" }\n',
  });
  sh(dir, 'init', '-q');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-qm', 'base');
  writeFileSync(join(dir, 'value.txt'), 'changed\n'); // uncommitted, untracked

  const env = { ...process.env, PLAYBLOCKS_SECRET_PASSWORD: SECRET };
  await assert.rejects(runTests(dir, {}, env), /2 failed, 2 passed/);

  const list = await cli(dir, 'records', 'list');
  assert.equal(list.items?.length, 4);
  const checkout = (list.items as { id: string; title: string; ok: boolean }[]).find(
    (r) => r.title === 'checkout',
  )!;
  assert.ok(checkout.ok);

  const opened = await cli(dir, 'records', 'open', checkout.id.split('/')[1]);
  const o = opened.items![0] as { steps: string[]; entities: string[] };
  assert.deepEqual(o.steps, [
    o.steps.find((s) => s.startsWith('ok open cart')),
    o.steps.find((s) => s.startsWith('ok pay')),
  ]);
  assert.deepEqual(o.entities, ['account=ACC-1001 @ open cart']);

  // A refused line is a failed step with its own words and why it was refused.
  const refusedLine = (list.items as { id: string; title: string }[]).find(
    (r) => r.title === 'a line that is refused',
  )!;
  const refusedAt = (await cli(dir, 'records', 'open', refusedLine.id)).items![0] as { steps: string[] };
  assert.match(refusedAt.steps.join('\n'), /clik the "Pay" Button/);

  const ents = await cli(dir, 'records', 'entities', 'case');
  assert.deepEqual(
    (ents.items as { id: string }[]).map((e) => e.id),
    ['CASE-77'],
  );
  const errs = await cli(dir, 'records', 'errors', '--scope', 'entity');
  assert.equal(errs.items?.length, 1);

  const html = await cli(dir, 'records', 'open', checkout.id, '--html');
  assert.match(readFileSync((html.items![0] as { file: string }).file, 'utf8'), /ACC-1001/);

  // Secrets never appear in clear text in records.
  const results = join(dir, 'playblocks-results');
  assert.ok(!allText(results).includes(SECRET));
  const secretRec = (list.items as { id: string; title: string }[]).find((r) => r.title === 'uses a secret')!;
  const rec = JSON.parse(readFileSync(join(results, secretRec.id, 'record.json'), 'utf8'));
  assert.equal(rec.logs[0].msg, 'typing ******');

  const crec = JSON.parse(readFileSync(join(results, checkout.id, 'record.json'), 'utf8'));
  assert.equal(crec.entities[0].use, 'write');
  // The state digest at the start and end of a test that used the page (principle 15): names only.
  const states = (crec.events as { type: string; phase?: string; clean?: boolean }[]).filter(
    (e) => e.type === 'state',
  );
  assert.deepEqual(
    states.map((e) => e.phase),
    ['start', 'end'],
  );
  assert.equal(states[0].clean, true);
  assert.match(crec.steps[0].id, /^shop\.spec\.ts:5:[0-9a-f]{12}$/);
  const launch = JSON.parse(readFileSync(join(results, checkout.id.split('/')[0], 'launch.json'), 'utf8'));
  assert.equal(launch.git.dirty, true);
  assert.equal(launch.counts.failed, 2);

  const exp = await cli(dir, 'records', 'export', checkout.id);
  assert.ok(exp.ok, JSON.stringify(exp.err));

  const branched = await cli(dir, 'records', 'branch', checkout.id, '--name', 'shop-v2.spec.ts');
  assert.match(readFileSync(join(dir, 'shop-v2.spec.ts'), 'utf8'), /^\/\/ playblocks-branch-of: /);
  assert.ok(branched.ok);

  const rerun = await cli(dir, 'records', 'rerun', checkout.id);
  assert.ok(rerun.ok, JSON.stringify(rerun.err));
  const rr = rerun.items![0] as { passed: number; launch: string };
  assert.equal(rr.passed, 1);
  const after = await cli(dir, 'records', 'list', '--launch', rr.launch);
  const again = after.items![0] as { id: string; title: string };
  assert.equal(again.title, 'checkout');
  const againRec = JSON.parse(readFileSync(join(results, again.id, 'record.json'), 'utf8'));
  assert.equal(againRec.rerunOf, checkout.id);

  // --keep leaves the worktree and says that its node_modules is a link; records rerun-cleanup removes it
  // without touching the project's own node_modules.
  const kept = await cli(dir, 'records', 'rerun', checkout.id, '--keep');
  assert.ok(kept.ok, JSON.stringify(kept.err));
  const k = (
    kept.items![0] as { kept: { worktree: string; link: string; linkTarget: string; warning: string } }
  ).kept;
  assert.equal(k.link, join(k.worktree, 'node_modules'));
  assert.equal(realpathSync.native(k.linkTarget), realpathSync.native(join(dir, 'node_modules')));
  assert.ok(lstatSync(k.link).isSymbolicLink());
  assert.match(k.warning, /(junction|symbolic link) to /);
  assert.ok(k.warning.includes(`playblocks records rerun-cleanup "${k.worktree}"`));
  const refused = await cli(dir, 'records', 'rerun-cleanup', dir);
  assert.equal(refused.err?.code, 'E_INPUT');
  const cleaned = await cli(dir, 'records', 'rerun-cleanup', k.worktree);
  assert.ok(cleaned.ok, JSON.stringify(cleaned.err));
  assert.ok(!existsSync(dirname(k.worktree)));
  assert.ok(existsSync(join(dir, 'node_modules', 'playblocks', 'package.json')));
  assert.ok(existsSync(join(dir, 'node_modules', '@playwright', 'test', 'package.json')));
  const twice = await cli(dir, 'records', 'rerun-cleanup', k.worktree);
  assert.equal((twice.items![0] as { already: boolean }).already, true);
});

test('with the library on, a launch and its runs go into the project library', async (t) => {
  let doltlite = true;
  try {
    await import('@dolthub/doltlite' as string);
  } catch {
    doltlite = false;
  }
  const dir = freshProject(t, {
    // Git ignores nothing that a run writes: it is no part of the project all the same.
    '.gitignore': 'node_modules\n.playblocks\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, use: { screenshot: 'only-on-failure' } });\n",
    // As it is read, another run is writing beside this one.
    'lib.spec.ts': `import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect } from 'playblocks';
mkdirSync('test-results/other', { recursive: true });
writeFileSync('test-results/other/events.jsonl', 'as it is');
test('fails with a screenshot', async ({ page }) => {
  await page.setContent('<h1>Library</h1>');
  expect(1).toBe(2);
});
`,
    'package.json': '{ "type": "module" }\n',
  });
  sh(dir, 'init', '-q');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-qm', 'base');
  writeFileSync(join(dir, 'notes.txt'), 'uncommitted\n');
  await assert.rejects(runTests(dir, {}, { ...process.env, PLAYBLOCKS_LIBRARY: '1' }), /1 failed/);
  const results = join(dir, 'playblocks-results');
  const launchId = readdirSync(results)[0];
  const launch = JSON.parse(readFileSync(join(results, launchId, 'launch.json'), 'utf8'));
  assert.equal(launch.library.versioned, doltlite);
  const log = (await cli(dir, 'library', 'log')).items![0] as { launches: { id: string }[] };
  assert.deepEqual(
    log.launches.map((l) => l.id),
    [launchId],
  );
  if (doltlite) {
    const { commits } = (await cli(dir, 'library', 'log')).items![0] as { commits: { message: string }[] };
    assert.equal(commits[0]!.message, `runs of ${launchId}`, 'its tests go in once, when it is over');
    const diff = (await cli(dir, 'library', 'diff', launchId)).items as { path: string; change: string }[];
    assert.deepEqual(diff, [{ path: 'notes.txt', change: 'added' }]);
  }
  // A branch at the launch, for edits made from one of its runs (DoltLite only; plainly refused without).
  const br = await cli(dir, 'library', 'branch', launchId, 'fix-from-run');
  if (doltlite) assert.deepEqual(br.items, [{ branch: 'fix-from-run' }]);
  else assert.equal(br.err?.code, 'E_UNSUPPORTED');
  const restored = await cli(dir, 'library', 'restore', launchId, '--out', 'restored');
  assert.ok(restored.ok, JSON.stringify(restored.err));
  assert.equal(readFileSync(join(dir, 'restored', 'notes.txt'), 'utf8'), 'uncommitted\n');
  const { DatabaseSync } = (await import(doltlite ? ('@dolthub/doltlite' as string) : 'node:sqlite')) as {
    DatabaseSync: new (f: string) => { prepare(s: string): { get(): { n: number } }; close(): void };
  };
  const db = new DatabaseSync(join(dir, '.playblocks', 'library.db'));
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM blobs WHERE type = 'image/png'").get().n,
    1,
    'the screenshot is inside',
  );
  db.close();
  const ex = await cli(dir, 'library', 'export', '--out', 'lib.zip');
  assert.ok(ex.ok && existsSync(join(dir, 'lib.zip')));
});

test('publishing is run-wide: the run and the local dashboard publish when the run ends; a block may not set it', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pub.spec.ts': `import { expect, profile, step, test } from 'playblocks';
test('a block may not publish by itself', async ({ page }) => {
  await step('Checkout', async () => {
    expect(() => profile({ publish: 'folder:pub-step' })).toThrow(/publish is run-wide/);
    await page.setContent('<h1>Step</h1>');
  });
});
test('only in the run', async ({ page }) => {
  await page.setContent('<h1>Run</h1>');
});
`,
    'package.json': '{ "type": "module" }\n',
  });
  // The run's own target and the local dashboard, as a plain run sets them: PLAYBLOCKS_ variables.
  await runTests(
    dir,
    {},
    { ...process.env, PLAYBLOCKS_PUBLISH: 'folder:pub-run', PLAYBLOCKS_LOCAL_DASHBOARD: 'true' },
  );
  const results = join(dir, 'playblocks-results');
  const id = readdirSync(results).find((n) => existsSync(join(results, n, 'launch.json')))!;
  const launch = JSON.parse(readFileSync(join(results, id, 'launch.json'), 'utf8'));
  const sent = (launch.publish as { to: string; level: string; ok: boolean; error?: string }[]).map(
    (p) => `${p.level} ${p.to} ${p.ok ? 'ok' : p.error}`,
  );
  assert.deepEqual(sent.sort(), ['run folder:pub-run ok', 'run local dashboard ok']);
  assert.equal(launch.counts?.failed ?? 0, 0, 'the refusal is what the test expects');
  assert.ok(existsSync(join(dir, 'pub-run', 'index.html')));
  assert.ok(existsSync(join(dir, 'pub-run', 'records', id, 'launch.json')));
  assert.ok(!existsSync(join(dir, 'pub-step')));
  assert.ok(existsSync(join(dir, '.playblocks', 'dashboard', 'index.html')), 'local dashboard rebuilt');
  // A plain run with nothing set publishes nothing.
  rmSync(join(dir, 'pub-run'), { recursive: true });
  await runTests(dir, { grep: 'only in the run' }, { ...process.env });
  assert.ok(!existsSync(join(dir, 'pub-run')));
});

test('a Workbench run of one test keeps a dense timeline, a run of several a light one', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'two.spec.ts': `import { test } from 'playblocks';
test('first', async () => {});
test('second', async () => {});
`,
    'package.json': '{ "type": "module" }\n',
  });
  const densities = async (grep?: string) => {
    rmSync(join(dir, 'playblocks-results'), { recursive: true, force: true });
    await runTests(dir, grep ? { grep } : {}, { ...process.env, PLAYBLOCKS_RUN_KIND: 'workbench' });
    const results = join(dir, 'playblocks-results');
    const launch = join(results, readdirSync(results).filter((x) => !x.startsWith('.'))[0]);
    return readdirSync(launch)
      .filter((d) => existsSync(join(launch, d, 'record.json')))
      .map((d) => JSON.parse(readFileSync(join(launch, d, 'record.json'), 'utf8')).timeline as string)
      .sort();
  };
  assert.deepEqual(await densities('first'), ['dense']);
  assert.deepEqual(await densities(), ['light', 'light']);
});

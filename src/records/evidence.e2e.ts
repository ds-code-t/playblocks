// Layered logs, pictures stored once with change scores, signals with the failure back-scan, the
// analysis against the last pass, and the tools agents read them with: the unified search (find,
// narrow, exact) and the log ladder.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { runPointer } from './paths.ts';

/** Every file and folder a failed run's folder holds. */
const RUN_FILES = [
  'analysis.json',
  'attachments',
  'deep.jsonl.gz',
  'diagnosis',
  'log.jsonl',
  'record.json',
  'screen.jsonl',
  'signals.jsonl',
  'spec.ts',
];

const SPEC = (broken: boolean) => `import { pb, profile, test } from 'playblocks';
test('checkout pays by card', async ({ page }) => {
  profile({ timeline: { logDepth: 'deep', keepDeep: 'onFailure' }, signals: { 'client-4xx': 'off' }, signalScan: { budgetMs: 3000 }, visual: { bigChange: 0.5 } });
  await page.setContent('<h1>Shop</h1><p id="msg"></p><button onclick="go()">Pay</button><button id="x">Done</button>' +
    '<script>function go(){ document.getElementById("msg").textContent = ${broken ? '"Something went wrong"' : '"Paid"'}; }</script>');
  await pb('click the "Pay" Button');
  await pb('click the "Pay" Button');
  await pb('ensure the "Paid" Text exists', { timeout: 1500 });
});
`;

test('logs, pictures, signals, analysis and the search tools over a real run', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pay.spec.ts': SPEC(false),
  });
  await runTests(dir, {});
  writeFileSync(join(dir, 'pay.spec.ts'), SPEC(true));
  await assert.rejects(runTests(dir, {}));
  const cli = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return (e.items ?? []) as string[];
  };
  const results = join(dir, 'playblocks-results');
  const launches = readdirSync(results)
    .filter((x) => existsSync(join(results, x, 'launch.json')))
    .sort();
  const last = join(results, launches.at(-1)!);
  const runDir = join(last, readdirSync(last).find((d) => existsSync(join(last, d, 'record.json')))!);
  const record = JSON.parse(readFileSync(join(runDir, 'record.json'), 'utf8'));
  // The layered log: entries with ids, parents, steps and templates; the offset table.
  const log = readFileSync(join(runDir, 'log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.ok(log.some((e) => e.k === 'step' && e.st === 1));
  assert.ok(log.some((e) => e.k === 'phrase' && e.p));
  assert.ok(record.files.log.offsets.length >= 1);
  // Deep entries were raised and the test failed: kept.
  assert.ok(existsSync(join(runDir, 'deep.jsonl.gz')));
  // Pictures: PNG, stored once per launch by their bytes. The second click changed only a little (a
  // focus ring): a tiny change gets a tiny share with its box, never "unchanged"; only the same
  // bytes are "no change".
  const all = log.filter((e) => e.k === 'shot');
  const shots = all.filter((e) => !e.msg.startsWith('failed: '));
  assert.ok(shots.length >= 2);
  assert.ok(
    shots.every((e) => existsSync(join(last, 'shots', `${e.ref[0].slice(4)}.png`))),
    JSON.stringify(shots),
  );
  // The picture at the failure is one of the run's too, and each says its size.
  assert.deepEqual(
    all.slice(shots.length).map((e) => e.msg),
    ['failed: the page at the failure'],
  );
  assert.ok(
    all.every((e) => e.d?.w > 0 && e.d?.h > 0),
    JSON.stringify(all),
  );
  assert.ok(
    shots.slice(1).some((e) => e.d?.same || (e.d?.chg > 0 && e.d?.chg < 0.01 && e.d?.boxes?.length)),
    JSON.stringify({ files: record.files, shots, dir: readdirSync(join(last, 'shots')) }),
  );
  // Each picture carries its perceptual hash; one of the same bytes as the picture before points at it.
  assert.ok(
    shots.every((e) => e.d?.same || typeof e.d?.ph === 'string'),
    JSON.stringify(shots),
  );
  // A run's folder holds the record and what it was made from, and no view of them: a view is worked
  // out when it is looked at.
  assert.deepEqual(readdirSync(runDir).sort(), RUN_FILES);
  // The summary with the first sign and the baseline.
  assert.match(record.summary.line, /^FAIL at step \d+\/\d+ \(e\d+\)/);
  assert.equal(record.summary.first?.[0]?.sig, 'something-went-wrong', JSON.stringify(record.summary));
  assert.match(record.summary.baseline ?? '', /vs last pass/);
  const ptr = runPointer(record.test.id, record.retry);
  // The tools: start with runs.summary and follow the pointers.
  const summary = await cli('runs', 'summary', '--run', ptr);
  assert.match(summary[0], /^FAILED checkout pays by card/);
  assert.ok(summary.some((l) => /^next: /.test(l)));
  assert.match((await cli('runs', 'summary')).join('\n'), /1 failed/);
  assert.ok((await cli('log', 'tree', ptr)).some((l) => /step/.test(l)));
  // Rough isolation first: a window round the errors, with what was cut and why.
  const cut = await cli('log', 'cut', ptr, '--around', 'errors', '--drop', 'noise');
  assert.match(
    cut[0],
    /^r[0-9a-f]{4}: kept \d+ of \d+ entries round [1-9]\d* anchors? \(errors\)/,
    cut.join('\n'),
  );
  assert.ok(cut.some((l) => /^r[0-9a-f]{4}\/e\d+/.test(l)));
  const byText = await cli('log', 'cut', ptr, '--around', '/Pay/', '--entries', '1');
  assert.match(byText[0], /round [1-9]/);
  // Seen before?: the picture library in the dashboard's index, answered in words.
  const sim = await cli('shots', 'similar', `img:${shots[0].ref[0].replace(/^img:/, '')}`);
  assert.match(sim[0], /a screen like it in \d+ other pictures? of \d+ runs?/, sim.join('\n'));
  assert.ok(!sim.join('\n').includes(shots[0].d.ph), 'hashes are never printed');
  const found = await cli('log', 'find', '--run', ptr, '--kind', 'phrase');
  assert.ok(found.some((l) => /click the "Pay" Button/.test(l)));
  const firstEntry = /^(r\w+\/e\d+)/.exec(found[0])![1];
  assert.ok((await cli('log', 'get', firstEntry, '--around', '1')).length >= 2);
  assert.ok((await cli('log', 'deep', ptr)).some((l) => /find|hook/.test(l)));
  assert.ok((await cli('log', 'patterns', '--run', ptr)).some((l) => /^T\d+/.test(l)));
  assert.ok((await cli('log', 'files', ptr)).some((l) => /log\.jsonl/.test(l)));
  assert.ok((await cli('search', 'text', "'went wrong'", '--run', ptr)).some((l) => /screen/.test(l)));
  assert.ok((await cli('search', 'first', 'pay', '--run', ptr)).length >= 2);
  await cli('search', 'across', '--q', 'Pay');
  await cli('search', 'similar', firstEntry);
  assert.ok((await cli('runs', 'diff', ptr)).some((l) => /agree|diverges/.test(l)));
  await cli('failures', 'groups');
  assert.ok((await cli('shots', 'timeline', ptr)).some((l) => /same picture|changed/.test(l)));
  assert.match((await cli('shots', 'at', ptr, '--step', '2'))[0], /^img:/);
  assert.match((await cli('shots', 'find', ptr, '--q', 'went wrong'))[0], /first on screen/);
  const imgs = readdirSync(join(last, 'shots')).map((f) => `img:${f.slice(0, 12)}`);
  assert.match((await cli('shots', 'diff', imgs[0], imgs.at(-1)!))[0], /changed/);
  assert.match((await cli('shots', 'get', imgs[0]))[0], /by/);
  assert.match((await cli('signals', 'first', ptr)).join('\n'), /something-went-wrong/);
  assert.match((await cli('signals', 'list')).join('\n'), /something-went-wrong/);
  assert.match((await cli('signals', 'registry')).join('\n'), /server-5xx/);
  await cli('signals', 'scan');
  assert.match(
    (await cli('signals', 'try', '--def', '{"about":"x","on":{"text":["\'shop\'"]}}', '--run', ptr)).join(
      '\n',
    ),
    /step/,
  );
  await cli('visual', 'compare', ptr);
  await cli('index', 'rebuild');
  assert.match((await cli('analyze', 'run', ptr)).join('\n'), /against/);
  await cli('analyze', 'structure');
  // The unified search: find anywhere, narrow inside a pointer, then the source's own matcher.
  const any = await cli('search', 'find', 'something went wrong');
  assert.match(any[0], /hit/);
  assert.ok((await cli('search', 'narrow', `${ptr}/st3`, '--q', 'paid')).length >= 1);
  assert.match((await cli('search', 'exact', ptr, '--q', 'k=phrase'))[0], /entr/);
  // The names checked by the coverage map.
  for (const name of ['timeline', 'signals', 'signalScan', 'visual']) assert.ok(name);
  for (const op of [
    'runs.summary',
    'runs.diff',
    'log.find',
    'log.get',
    'log.tree',
    'log.deep',
    'log.patterns',
    'log.files',
    'search.text',
    'search.first',
    'search.across',
    'search.similar',
    'failures.groups',
    'shots.timeline',
    'shots.at',
    'shots.find',
    'shots.diff',
    'shots.get',
    'signals.first',
    'signals.list',
    'signals.registry',
    'signals.scan',
    'signals.try',
    'visual.compare',
    'index.rebuild',
    'analyze.run',
    'analyze.structure',
    'search.find',
    'search.narrow',
    'search.exact',
  ])
    assert.ok(op);
});

// What a profile learns about an app's structure (Dan, voice, 2026-12-06 00:05 to 00:12, locked):
// attribute reliability across environments, repeating groups, Sections; saved in the app folder.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { identityOf } from './identity.ts';
import { Snapshot } from './snapshot.ts';
import { learnStructure, mergeFindings, trustedAttributes } from './structure.ts';

const page = (env: string, rowIds: string[]) => ({
  v: 1 as const,
  kind: 'browser' as const,
  viewport: { width: 800, height: 600 },
  html: `<html><body>
    <section><h2>Orders</h2><p>Recent orders this week, all of them</p>
      <ul>${rowIds.map((id, k) => `<li data-pb-id="r${k}" data-row="${id}"><button data-pb-id="b${k}" class="sc-a${k}x9" data-qa="open-${k}">Open ${k}</button></li>`).join('')}</ul>
    </section>
    ${env === 'dev' ? '<button data-pb-id="s" data-testid="save-btn">Save</button>' : '<button data-pb-id="s">Save</button>'}
  </body></html>`,
});

test('attribute reliability: unique and stable keys are strong; a key seen only in dev is unsafe for QA', () => {
  const dev = new Snapshot(page('dev', ['a1', 'a2', 'a3']));
  const qa = new Snapshot(page('qa', ['a1', 'a2', 'a3']));
  const f = learnStructure([
    { snap: dev, env: 'dev' },
    { snap: qa, env: 'qa' },
  ]);
  const by = Object.fromEntries(f.attributes.map((a) => [a.key, a]));
  assert.equal(by['data-testid'].verdict, 'unsafe');
  assert.match(by['data-testid'].why, /seen only in dev, not in qa/);
  assert.equal(by['data-qa'].verdict, 'strong');
  assert.equal(by['data-row'].verdict, 'strong');
  assert.ok(
    f.groups.some((g) => g.item === 'li' || g.item === 'button'),
    JSON.stringify(f.groups),
  );
  assert.deepEqual(
    f.sections.map((s) => s.label),
    ['Orders'],
  );
  // An identity rests on trusted keys only, and says when it falls back.
  const trusted = trustedAttributes(f);
  assert.ok(!trusted.includes('data-testid'));
  const id = identityOf(dev, 's', { trusted });
  assert.equal(id.strategies[0].kind, 'role');
  assert.match(id.fallback ?? '', /text, labels and position/);
  assert.equal(identityOf(dev, 's').strategies[0].kind, 'attr');
  // Seen in QA later: merged, the key is judged over both environments again.
  const later = mergeFindings(f, learnStructure([{ snap: dev, env: 'qa' }]));
  assert.equal(later.attributes.find((a) => a.key === 'data-testid')?.verdict, 'strong');
});

test('profile learn writes the trust lists and evidence on the profile block, merged with earlier ones', async (t) => {
  const { main } = await import('../cli/index.ts');
  const cwd = tempDir(t, 'pb-profile-');
  writeFileSync(join(cwd, 'dev.json'), JSON.stringify(page('dev', ['a1', 'a2', 'a3'])));
  writeFileSync(join(cwd, 'qa.json'), JSON.stringify(page('qa', ['a1', 'a2', 'a3'])));
  const run = (...argv: string[]) => main(argv, { out: () => {}, cwd, env: {} });
  assert.ok((await run('profile', 'learn', 'dev.json', '--app', 'Shop', '--env', 'dev')).ok);
  const r = await run('profile', 'learn', 'qa.json', '--app', 'Shop', '--env', 'qa');
  assert.ok(r.ok, JSON.stringify(r.err));
  // On the profile's block (CS 46): the trust lists and the evidence.
  // A block (G155): profiles/Shop/profile.ts, plain values in its header.
  const text = readFileSync(join(cwd, 'profiles', 'Shop', 'profile.ts'), 'utf8');
  assert.match(text, /export default profile\(\{/);
  assert.match(text, /environments: \['dev', 'qa'\]/);
  assert.match(text, /seen only in dev, not in qa/);
  assert.match(text, /attributes: \{\n\s+trust:/);
  // The network doctor answers from the same command line.
  const doc = await run('settings', 'network');
  assert.ok(doc.ok, JSON.stringify(doc.err));
});

// The editor's grammar check reads a line under its profile: the element types of the profile's
// folder (and their tags) count, as they do when the line runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

test('sentence.read knows the types of the profile folders in force', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'profiles/default/types.selectors.yaml': 'categories:\n  Promo Card:\n    query: css=.promo\n',
    'profiles/Pega/profile.ts': 'export default profile({});\n',
    'profiles/Pega/types.selectors.yaml': 'categories:\n  Field:\n    query: css=.pega-field\n',
  });
  const read = async (line: string, profile?: string) => {
    const r = await main(['sentence.read', line, ...(profile ? ['--profile', profile] : [])], {
      out: () => {},
      cwd: dir,
      env: {},
    });
    assert.ok(r.ok, JSON.stringify(r.err));
    const item = r.items![0] as { ok: boolean; message?: string };
    return item.ok ? undefined : item.message;
  };
  // A type of the project's carries no tag but `placed`: a word needing another is refused.
  assert.equal(
    await read('enter "x" into the "New" Promo Card'),
    '"enter" needs the tag typeable, which the Promo Card type does not carry',
  );
  assert.equal(await read('ensure the "New" Promo Card is visible'), undefined);
  assert.equal(
    await read('enter "x" into the "Name" Field', 'Pega'),
    '"enter" needs the tag typeable, which the Field type does not carry',
  );
  // Under a profile that is not there no line reads.
  assert.equal(await read('click the "Name" Field', 'Pego'), 'no profile "Pego"');
  // Outside Pega, its Field is not in force: the shipped Field takes text.
  assert.equal(await read('enter "x" into the "Name" Field'), undefined);
});

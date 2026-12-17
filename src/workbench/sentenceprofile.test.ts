// The editor's grammar check reads a line under its profile: the element types of the profile's
// folder (and their accepts) count, as they do when the line runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

test('sentence.read knows the types of the profile folders in force', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'profiles/default/types.selectors.yaml':
      'categories:\n  Promo Card:\n    query: css=.promo\n    accepts:\n      states: [visible]\n',
    'profiles/Pega/types.selectors.yaml':
      'categories:\n  Field:\n    query: css=.pega-field\n    accepts:\n      states: [visible]\n',
  });
  const read = async (line: string, profile?: string) => {
    const r = await main(['sentence.read', line, ...(profile ? ['--profile', profile] : [])], {
      out: () => {},
      cwd: dir,
      env: {},
    });
    assert.ok(r.ok, JSON.stringify(r.err));
    return (r.items![0] as { refused?: string }).refused;
  };
  assert.equal(await read('ensure the "New" Promo Card is checked'), 'the Promo Card does not take checked');
  assert.equal(await read('ensure the "Name" Field is checked', 'Pega'), 'the Field does not take checked');
  // Outside Pega, its Field is not in force.
  assert.equal(await read('ensure the "Name" Field is checked'), undefined);
});

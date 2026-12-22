import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  canonicalTreeNames,
  checkTreeNames,
  pathHead,
  resetTree,
  selectPath,
  selectTreePath,
  treeNameClashes,
  treeNameKey,
} from './index.ts';

test('a tree name ignores the extension, letter case, spaces and punctuation', () => {
  assert.equal(treeNameKey('Order Items.yaml'), 'orderitems');
  assert.equal(treeNameKey('order-items'), 'orderitems');
  assert.equal(treeNameKey('order_items.json'), 'orderitems');
  assert.equal(treeNameKey('orderItems.flow.ts'), 'orderitems');
  assert.notEqual(treeNameKey('order1'), treeNameKey('order2'));
});

test('names that clash in one parent are found, a file and a folder too, and fail the load check', (t) => {
  const dir = tempDir(t, 'pb-names-');
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  writeFileSync(join(dir, 'data', 'users', 'alice.yaml'), 'role: admin\n');
  writeFileSync(join(dir, 'data', 'users', 'bob.yaml'), 'role: user\n');
  resetTree();
  assert.deepEqual(treeNameClashes(dir), []);
  assert.doesNotThrow(() => checkTreeNames(dir));
  // A file and a folder with one name.
  writeFileSync(join(dir, 'data', 'Users.json'), '{}');
  // Two files that differ only by spaces and punctuation, one level down.
  writeFileSync(join(dir, 'data', 'users', 'Bob Smith.yaml'), 'a: 1\n');
  writeFileSync(join(dir, 'data', 'users', 'bob-smith.json'), '{"a": 2}');
  resetTree();
  const c = treeNameClashes(dir);
  assert.equal(c.length, 2);
  assert.deepEqual(c.find((x) => x.folder === 'data')?.names, ['Users.json', 'users/']);
  assert.deepEqual(c.find((x) => x.folder === 'data/users')?.names, ['Bob Smith.yaml', 'bob-smith.json']);
  assert.throws(() => checkTreeNames(dir), /names clash in the data tree: .*Users\.json and users\//);
});

test('one path selector: indexes, quoted names, and tree names matched as the tree matches them', (t) => {
  assert.equal(selectPath({ orders: [{ id: 1 }, { id: 2 }] }, 'orders[-1].id'), 2);
  assert.equal(selectPath({ 'a.b': { c: 3 } }, '["a.b"].c'), 3);
  assert.equal(selectPath({ a: 1 }, 'a.b'), undefined);
  assert.equal(pathHead('orders[0].id'), 'orders');
  assert.equal(pathHead('people[role="admin"].status'), 'people');
  assert.equal(pathHead('["a.b"].c'), 'a.b');
  const dir = tempDir(t, 'pb-names-');
  mkdirSync(join(dir, 'data', 'Order Items'), { recursive: true });
  writeFileSync(join(dir, 'data', 'Order Items', 'alice-smith.yaml'), 'Role: admin\nlist: [1, 2]\n');
  resetTree();
  assert.deepEqual(canonicalTreeNames(['order_items', 'Alice Smith', 'Role'], dir), [
    'Order Items',
    'alice-smith',
    'Role',
  ]);
  assert.equal(selectTreePath('orderItems.ALICE SMITH.Role', dir), 'admin');
  assert.equal(selectTreePath('order-items.alice_smith.list[1]', dir), 2);
  // Keys inside a file keep their exact case.
  assert.equal(selectTreePath('orderItems.aliceSmith.role', dir), undefined);
});

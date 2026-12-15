import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Snapshot } from '../snapshot/index.ts';
import { diffDigest, type StateDigest, shownDigest } from './state.ts';

const empty: StateDigest = { cookies: [], local: [], session: [], idb: [], caches: [], workers: [] };

const page = (body: string) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    meta: { url: 'http://127.0.0.1/form', title: 'Form' },
    html: `<body>${body}</body>`,
  });
const form = (name: string, agree: boolean, hidden = '') =>
  page(
    `${hidden}<p data-pb-box="10,10,200,20">Sign up</p>` +
      `<label data-pb-box="10,40,200,20">Name <input value="${name}" data-pb-box="60,40,150,20"></label>` +
      `<label data-pb-box="10,70,200,20"><input type="checkbox"${agree ? ' checked' : ''} data-pb-box="10,70,20,20"> Agree</label>`,
  );

test('state.digest in human mode holds only what a person sees: address, title, text and fields', () => {
  const before = shownDigest(form('Ava', false));
  assert.deepEqual(Object.keys(before).sort(), ['fields', 'page']);
  assert.deepEqual(
    before.page?.map((r) => r.name),
    ['url', 'title', 'text'],
  );
  assert.deepEqual(
    before.fields?.map((r) => r.name),
    ['textbox "Name"', 'checkbox "Agree"'],
  );
  assert.equal(JSON.stringify(before).includes('Ava'), false, 'names and hashes, never the value');
  // What a person sees changed: the field, the box, and so the text.
  const after = shownDigest(form('Bo', true));
  assert.deepEqual(diffDigest(before, after), {
    added: [],
    removed: [],
    changed: ['page:text', 'fields:textbox "Name"', 'fields:checkbox "Agree"'],
  });
  // Something a person cannot see changes nothing, though every ref after it shifts.
  const unseen = shownDigest(form('Ava', false, '<div data-pb-display="none"><input value="x"></div>'));
  assert.deepEqual(diffDigest(before, unseen), { added: [], removed: [], changed: [] });
  // A human digest has no stored kinds, so a diff with a full one compares only what both hold.
  assert.deepEqual(diffDigest({ ...empty, cookies: [{ name: 'sid', hash: 'a', bytes: 1 }] }, before), {
    added: [],
    removed: [],
    changed: [],
  });
});

test('state.digest and state.diff name storage that appeared and never the value', () => {
  const secret = 's3cret-value';
  const after: StateDigest = {
    ...empty,
    cookies: [{ name: 'sid', hash: 'aaa', bytes: 8 }],
    local: [{ name: 'token', hash: 'bbb', bytes: secret.length }],
    idb: [{ name: 'app', hash: 'ccc', bytes: 20 }],
  };
  const diff = diffDigest(empty, after);
  assert.deepEqual(diff.added.sort(), ['cookies:sid', 'idb:app', 'local:token']);
  assert.equal(JSON.stringify(diff).includes(secret), false);
  const gone = diffDigest(after, empty);
  assert.deepEqual(gone.removed.sort(), ['cookies:sid', 'idb:app', 'local:token']);
  const changed = diffDigest(after, {
    ...after,
    local: [{ name: 'token', hash: 'ddd', bytes: 4 }],
  });
  assert.deepEqual(changed.changed, ['local:token']);
  assert.equal(['state.digest', 'state.diff'].join(','), 'state.digest,state.diff');
});

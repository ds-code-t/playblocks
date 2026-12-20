// Identity's text keys and member ids: a redrawn row is found again by the ids and texts no other
// row shares; keys that are gone or shared drop out; keys that disagree fail the step, and so does
// an element with none left.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CONTAINER_SEL,
  IDENTITY_KEYS,
  identityOf,
  keyBook,
  MEMBER_SEL,
  queryOne,
  replay,
  Snapshot,
} from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const { hash } = keyBook({
  member: MEMBER_SEL,
  container: CONTAINER_SEL,
  order: IDENTITY_KEYS,
  groupMax: 3000,
  spotMax: 60,
});

const page = (html: string) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<main>${html}</main>`,
  });

const row = (who: string, status: string, extra = '') =>
  `<tr${extra}><td>${who}</td><td>${status}</td><td><button>Delete</button></td></tr>`;
const table = (rows: string[], attrs = '') => `<table${attrs}><tbody>${rows.join('')}</tbody></table>`;

const deleteIn = (s: Snapshot, who: string) =>
  s.nodes.find((n) => n.role === 'button' && n.el.closest('tr')?.textContent?.includes(who))!;

test('a button in a redrawn row is found again by the row text no other row shares', () => {
  const before = page(table([row('Alice', 'Pending'), row('Bob', 'Pending'), row('Cara', 'Done')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  // "Pending" is shared at the pick: never a key. Bob's name is (each text kept as a hash).
  assert.ok(id.fingerprint.keys.some((k) => k.endsWith(`=${hash('Bob')}`)));
  assert.ok(!id.fingerprint.keys.some((k) => k.endsWith(`=${hash('Pending')}`)));
  // The rows redrawn in another order, Bob's status changed: his name still points to his row.
  const after = page(table([row('Cara', 'Done'), row('Bob', 'Done'), row('Alice', 'Pending')]));
  const r = replay(after, id);
  assert.equal(r.by, 'text');
  assert.equal(after.node(r.ref).el.closest('tr')!.firstElementChild!.textContent, 'Bob');
});

test('a key shared now drops out; keys left that disagree fail the step', () => {
  const before = page(table([row('Alice', 'Open'), row('Bob', 'Closed')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  // "Bob" now names Alice's row too: it drops; "Closed" still points to one row, which is it.
  const shared = page(table([row('Bob', 'Open'), row('Bob', 'Closed')]));
  const r = replay(shared, id);
  assert.equal(shared.node(r.ref).el.closest('tr')!.textContent, 'BobClosedDelete');
  // Bob's name and his status now sit in different rows: they disagree, and nothing is picked.
  const split = page(table([row('Bob', 'Open'), row('Alice', 'Closed')]));
  assert.throws(() => replay(split, id), /could be any of/);
  // None of its keys left: it was removed.
  const gone = page(table([row('Alice', 'Open'), row('Dan', 'Open')]));
  assert.throws(() => replay(gone, id), /not on the page now/);
});

test("a row's id follows the element inside the row, before any text", () => {
  const before = page(table([row('Alice', 'Open', ' data-id="7"'), row('Bob', 'Open', ' data-id="8"')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  assert.ok(id.fingerprint.keys.includes('p|i:data-id=8'));
  // Every text changed; the row's id still says which row it is.
  const after = page(table([row('Robert', 'Closed', ' data-id="8"'), row('Alice', 'Open', ' data-id="7"')]));
  const r = replay(after, id);
  assert.equal(r.by, 'key');
  assert.equal(after.node(r.ref).el.closest('tr')!.getAttribute('data-id'), '8');
});

test('an id unique only within its group follows the element inside that group alone', () => {
  const two = (a: string[], b: string[]) => table(a, ' id="mine"') + table(b, ' id="theirs"');
  const before = page(
    two(
      [row('Alice', 'Open', ' data-id="1"'), row('Bob', 'Open', ' data-id="2"')],
      [row('Zed', 'Open', ' data-id="1"')],
    ),
  );
  const id = identityOf(before, deleteIn(before, 'Alice').ref);
  assert.ok(id.fingerprint.keys.includes('g|i:data-id=1'));
  // Alice's row is gone from its own table; the other table's row with the same id is not it.
  const after = page(two([row('Bob', 'Open', ' data-id="2"')], [row('Zed', 'Open', ' data-id="1"')]));
  assert.throws(() => replay(after, id), /not on the page now/);
});

test('an element in no row is its own member: its text, unique among its kind, is its key', () => {
  const before = page('<button>Save</button><button>Cancel</button>');
  const save = queryOne(before, 'the "Save" Button');
  const after = page('<div><button>Cancel</button><button>Save</button></div>');
  assert.equal(after.node(replay(after, identityOf(before, save.ref)).ref).name, 'Save');
});

test('the only control of its kind in its container is a key: Play becomes Pause and is still found; a second one, and it is not', () => {
  const player = (buttons: string) =>
    page(
      `<section data-testid="player"><h2>Player</h2>${buttons}</section><section data-testid="other"><button>Play</button><button>Stop</button></section>`,
    );
  const before = player('<button>Play</button>');
  const play = before.nodes.find((n) => n.role === 'button' && n.el.closest('[data-testid="player"]'))!;
  const id = identityOf(before, play.ref);
  assert.ok(id.fingerprint.keys.includes('g|o:'));
  // Clicked: its text changed, the page redrew it; the only button of the player still.
  const after = player('<button>Pause</button>');
  const r = replay(after, id);
  assert.equal(r.via, 'only');
  assert.equal(after.node(r.ref).el.textContent, 'Pause');
  // A second button in the player: the key drops out, and nothing says which one it was.
  assert.throws(
    () => replay(player('<button>Pause</button><button>Next</button>'), id),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('what the key book read is kept while its root keeps its mark, and read again after', async () => {
  const s = page(table([row('Alice', 'Pending'), row('Bob', 'Pending')]));
  const doc = s.nodes[0].el.ownerDocument as unknown as Document;
  const bob = deleteIn(s, 'Bob').el as unknown as Element;
  const cfg = {
    member: MEMBER_SEL,
    container: CONTAINER_SEL,
    order: IDENTITY_KEYS,
    groupMax: 3000,
    spotMax: 60,
  };
  let mark = 1;
  const book = keyBook(cfg, () => mark);
  const name = (keys: string[]) => keys.some((k) => k.endsWith(`=${hash('Bob')}`));
  assert.ok(name(book.take(bob).keys));
  // Another row takes the name while the mark stands (the feed has not said so yet): the book
  // answers from what it read, in a later task too.
  doc.querySelector('td')!.textContent = 'Bob';
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(name(book.take(bob).keys));
  // The root's mark moves: the rows are read again, and a name two rows share is no key.
  mark = 2;
  assert.ok(!name(book.take(bob).keys));
  // With no mark to ask, what was read lasts one task.
  const alone = keyBook(cfg);
  assert.ok(!name(alone.take(bob).keys));
  doc.querySelector('td')!.textContent = 'Alice';
  assert.ok(!name(alone.take(bob).keys), 'the same task: still what was read');
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(name(alone.take(bob).keys));
});

// What is drawn over what, from the layers' numbers and the styles alone: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaintOrder, type PaintedNode } from './paint.ts';

interface Shape {
  id: string;
  style?: Record<string, string>;
  /** Its layer's number: its parent's, where it has none of its own. */
  paint?: number;
  /** What a style draws before or after its parent. */
  pseudo?: 'before' | 'after';
  /** Its own words, drawn at the point asked. */
  text?: boolean;
  kids?: Shape[];
}

/** A page of these shapes, and which of two is drawn over the other where both are. */
function page(...kids: Shape[]): (a: string, b: string) => string {
  const list: PaintedNode[] = [];
  const byId = new Map<string, PaintedNode>();
  const add = (s: Shape, parent: PaintedNode | undefined): void => {
    const style = { display: 'block', position: 'static', ...s.style };
    const n: PaintedNode = { i: list.length, type: 1, name: 'DIV', parent, kids: [], style };
    if (style.display !== 'contents') {
      let up = parent;
      while (up && up.paint === undefined) up = up.parent;
      n.paint = s.paint ?? up?.paint ?? 0;
    }
    if (s.pseudo) n.pseudoKind = s.pseudo;
    list.push(n);
    parent?.kids.push(n);
    byId.set(s.id, n);
    if (s.text) {
      const runs = [{ x: 0, y: 0, w: 10, h: 10 }];
      const t: PaintedNode = {
        i: list.length,
        type: 3,
        name: '#text',
        parent: n,
        kids: [],
        paint: n.paint,
        runs,
      };
      list.push(t);
      n.kids.push(t);
    }
    for (const k of s.kids ?? []) add(k, n);
  };
  add({ id: 'page', kids }, undefined);
  const order = new PaintOrder(list);
  return (a, b) => {
    const over = order.compare(byId.get(a)!, byId.get(b)!, 5, 5);
    assert.equal(
      Math.sign(order.compare(byId.get(b)!, byId.get(a)!, 5, 5)),
      -Math.sign(over),
      'either way round',
    );
    return over > 0 ? a : b;
  };
}

test('blocks by their place in the page, a float over the blocks after it, what stands in a line over both', () => {
  const top = page(
    { id: 'float', style: { float: 'right' }, kids: [{ id: 'in float' }] },
    { id: 'line', style: { display: 'inline-block' } },
    { id: 'block', kids: [{ id: 'in block' }, { id: 'late float', style: { float: 'left' } }] },
    { id: 'last' },
  );
  assert.equal(top('block', 'last'), 'last');
  assert.equal(top('block', 'in block'), 'in block');
  assert.equal(top('float', 'last'), 'float');
  assert.equal(top('in float', 'in block'), 'in float');
  assert.equal(top('float', 'late float'), 'late float');
  assert.equal(top('line', 'late float'), 'line');
  assert.equal(top('line', 'last'), 'line');
});

test("a block's own words are drawn with the lines, over a block pulled up over them", () => {
  const top = page({ id: 'words', text: true }, { id: 'pulled up' }, { id: 'more words', text: true });
  assert.equal(top('words', 'pulled up'), 'words');
  assert.equal(top('words', 'more words'), 'more words');
});

test('the items of a flex box or a grid by their order, each whole', () => {
  const top = page(
    {
      id: 'box',
      style: { display: 'grid' },
      kids: [
        { id: 'first', style: { order: '1' } },
        { id: 'second', kids: [{ id: 'in second', style: { display: 'inline-block' } }] },
        {
          id: 'hidden box',
          style: { display: 'contents' },
          kids: [{ id: 'third', style: { float: 'left' } }],
        },
      ],
    },
    { id: 'after' },
  );
  assert.equal(top('first', 'in second'), 'first');
  assert.equal(top('first', 'third'), 'first');
  assert.equal(top('second', 'third'), 'third');
  assert.equal(top('second', 'after'), 'second');
});

test('a layer by its number, and one placed behind under all but the ground of the layer it is behind', () => {
  const behind = { position: 'absolute', 'z-index': '-1' };
  const top = page(
    {
      id: 'card',
      paint: 1,
      style: { position: 'relative', 'z-index': '0' },
      kids: [
        {
          id: 'back',
          paint: 2,
          style: behind,
          kids: [{ id: 'on back', paint: 3, style: { position: 'relative' } }],
        },
        { id: 'before', pseudo: 'before', paint: 4, style: behind },
        { id: 'title' },
        { id: 'badge', paint: 5, style: { position: 'absolute' } },
      ],
    },
    { id: 'whole page', paint: 6, style: { position: 'fixed', 'z-index': '5' } },
  );
  assert.equal(top('card', 'back'), 'back');
  assert.equal(top('title', 'back'), 'title');
  assert.equal(top('title', 'on back'), 'title');
  assert.equal(top('title', 'before'), 'title');
  assert.equal(top('title', 'badge'), 'badge');
  assert.equal(top('badge', 'whole page'), 'whole page');
  // The card's own words are over what is behind them, where its ground is under it.
  const worded = page({
    id: 'button',
    paint: 1,
    style: { position: 'relative', 'z-index': '0' },
    text: true,
    kids: [{ id: 'colour', pseudo: 'before', paint: 2, style: behind }],
  });
  assert.equal(worded('button', 'colour'), 'button');
  // A number below zero says nothing of an element that is not placed.
  const plain = page({ id: 'words' }, { id: 'faded', paint: 1, style: { opacity: '0.9', 'z-index': '-1' } });
  assert.equal(plain('words', 'faded'), 'faded');
});

test('an element that only cuts off what overflows it is drawn with those round it', () => {
  const cuts = { 'overflow-x': 'clip', 'overflow-y': 'clip', display: 'inline-block' };
  const top = page(
    { id: 'field', paint: 1, style: cuts },
    { id: 'button', style: { display: 'inline-block' } },
    { id: 'placed field', paint: 2, style: { ...cuts, position: 'relative' } },
    { id: 'last button', style: { display: 'inline-block' } },
  );
  assert.equal(top('field', 'button'), 'button');
  assert.equal(top('placed field', 'last button'), 'placed field');
});

test('what a style draws after an element is over what the element holds, and before it under', () => {
  const top = page({
    id: 'card',
    kids: [{ id: 'after', pseudo: 'after' }, { id: 'before', pseudo: 'before' }, { id: 'held' }],
  });
  assert.equal(top('after', 'held'), 'after');
  assert.equal(top('before', 'held'), 'held');
});

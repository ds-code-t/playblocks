// A selector asked of how a page of components stood a moment ago finds what Chrome found in the page then: rows,
// styles and what components are given come, go and move, slots come, go and get another name, one component hands
// on to another what it was given, and a definition comes late. Pages, changes and selectors are made at random
// (the same ones each time).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { PbError } from '../registry/index.ts';
import { select } from '../select/index.ts';
import { Snapshot, snapshotBackend } from '../snapshot/index.ts';
import { feedOf } from './index.ts';
// The grammar the queries read descriptions with is put together by the steps module.
import '../steps/index.ts';

/** Components whose shadow roots hold no tag and no class that the page is made of, so each counts by itself. */
const COMPONENTS = `<script>
  const component = (name, inner, isField = false) => customElements.define(name, class extends HTMLElement {
    static formAssociated = isField;
    constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = inner; }
  });
  component('x-list', '<h6>People</h6><h5><slot name="late"></slot></h5><slot></slot>');
  component('x-card', '<h6><slot><h5></h5></slot></h6><slot name="late"></slot>');
  component('x-mute', '<h6>Nobody</h6>');
  component('x-acc', '<h3>Rows</h3><section class="body"></section>');
  component('x-knob', '<u></u>', true);
  component('x-inner', '<h6><slot></slot></h6>');
  component('x-page', '<h4><x-inner><slot></slot><slot name="late" slot="late"></slot></x-inner></h4>');
</script>`;
const CHANGES = [
  ...['slot comes', 'slot comes', 'slot goes', 'slot is named', 'slot by itself', 'slot in another'],
  ...['given to another slot', 'class', 'moves', 'goes', 'words', 'style', 'definition'],
];

const launch = () => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
};
const viewport = { width: 1280, height: 720 };

test('each change of what a component shows is in the past from when it was made', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<body>${COMPONENTS}<script>component('x-two', '<div><slot></slot></div><div style="visibility:hidden"><slot></slot></div>'); component('x-hand', '<x-acc id="inner"><slot></slot></x-acc>')</script>
    <x-acc id="acc"><style id="look"></style><p id="a" class="k"></p><p id="b" slot="late"></p><template></template><p id="c"></p></x-acc>
    <x-hand id="hand"><style></style><p id="d"></p><p id="e"></p></x-hand>
    <x-acc id="words"></x-acc><x-late id="late"></x-late><x-knob id="knob" disabled></x-knob>
    <x-mute id="mute"><i id="lost"></i></x-mute><x-card id="card"><p id="own"></p></x-card>
    <x-two id="two"><p id="f" style="visibility:visible">Shown</p></x-two></body>`);
  const feed = feedOf(page);
  await feed.keep('log');
  await feed.past(0);
  // Written in the page, where `at` is the element of an id and `body` what the panel of one shows its rows in.
  const changes = [
    `body('acc').append(slot())`,
    `at('look').className = 'look'`,
    `at('acc').querySelector('template').id = 'tip'`,
    `body('acc').firstChild.name = 'late'`,
    `at('a').slot = 'late'`,
    `at('a').className = 'm'`,
    `body('acc').append(slot())`,
    `at('b').slot = ''`,
    `body('acc').firstChild.remove()`,
    `at('a').className = 'k'`,
    `at('a').slot = ''`,
    `at('c').className = 'k'`,
    `body('inner').append(slot())`,
    `body('inner').firstChild.name = 'none'`,
    `at('d').className = 'k'`,
    `body('inner').firstChild.name = ''`,
    `body('inner').innerHTML = '<section></section>'`,
    `body('inner').firstChild.append(slot())`,
    `at('words').append('words')`,
    `at('words').lastChild.remove()`,
    `at('lost').className = 'k'`,
    `at('lost').append('words')`,
    `customElements.define('x-late', class extends HTMLElement {})`,
    `at('knob').removeAttribute('disabled')`,
    `at('own').remove()`,
    `at('two').shadowRoot.querySelector('slot').name = 'none'`,
  ];
  const queries = [
    ...[
      'p:nth-child(2)',
      'p:nth-child(3)',
      'p:last-child',
      'p:nth-of-type(1)',
      'p:nth-of-type(2)',
      'p.k + p',
    ],
    ...['style + p', '.look + p', '#tip + p', 'x-acc > p:first-of-type', 'x-hand > p:nth-last-child(1)'],
    ...['x-acc:empty', 'x-acc:has(.k)', 'x-hand:has(.k + p)', 'x-mute:has(> .k)', 'x-mute:has(:empty)'],
    ...[':not(:defined)', 'x-knob:enabled', 'p:empty, x-knob:disabled'],
  ];
  const then: { at: number; after: string; answers: [css: string, ids: string[]][] }[] = [];
  for (const change of ['', ...changes]) {
    await page.evaluate((code) => {
      const at = (id: string): Element | null =>
        document.getElementById(id) ?? document.getElementById('hand')!.shadowRoot!.getElementById(id);
      const body = (id: string) => at(id)!.shadowRoot!.querySelector('.body');
      new Function('at', 'body', 'slot', code)(at, body, () => document.createElement('slot'));
    }, change);
    // A definition that comes is told by nothing, and looked for a few times a second.
    await page.waitForTimeout(change.startsWith('customElements') ? 400 : 60);
    const [at, answers] = (await page.evaluate(
      (all) => [Date.now(), all.map((q) => [q, [...document.querySelectorAll(q)].map((e) => e.id)])],
      queries,
    )) as [number, [string, string[]][]];
    then.push({ at, after: change, answers });
    await page.waitForTimeout(5);
  }
  const past = (await feed.past(0))!;
  for (const { at, after, answers } of then) {
    const snap = new Snapshot({ v: 1, kind: 'browser', viewport, html: past.at(at) });
    const kept = new Set(snap.nodes.map((n) => n.el.id));
    const backend = snapshotBackend(snap, { mode: 'full' });
    // What a slot shows by itself, where it is given nothing, and what shows in a box that is hidden, no page is asked.
    const isOwn = changes.indexOf(after) >= changes.length - 2;
    assert.equal(
      select(backend, 'css=h6 > slot > h5').nodes.length,
      isOwn ? 1 : 0,
      `after ${after}: its own`,
    );
    assert.equal(select(backend, 'css=#f').nodes[0]?.level, 'visible', `after ${after}: whether it shows`);
    for (const [query, found] of answers) {
      const ours = select(backend, `css=${query}`).nodes.map((n) => snap.node(n.ref).el.id);
      const theirs = found.filter((id) => kept.has(id));
      const own = ours.filter((id) => id && id !== 'inner');
      assert.equal(own.sort().join(' '), theirs.sort().join(' '), `after ${after || 'nothing'}: ${query}`);
    }
  }
});

test('a past page answers a selector as Chrome did then', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  let seed = 4;
  const next = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const chance = (p: number): boolean => next() < p;
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)] ?? all[0]!;
  const TAGS = [
    ...['div', 'p', 'b', 'i', 'input', 'style', 'template'],
    ...['x-list', 'x-card', 'x-page', 'x-mute', 'x-acc', 'x-acc', 'x-knob', 'x-late'],
  ];
  const CLASSES = ['k', 'm', 'n'];
  let made = 0;
  const element = (depth: number): string => {
    const tag = pick(depth > 2 ? ['p', 'b', 'i', 'input', 'style'] : TAGS);
    const own = CLASSES.filter(() => chance(0.35)).join(' ');
    const at = ` id="e${++made}" class="${own}"${chance(0.3) ? ' slot="late"' : ''}`;
    if (tag === 'input') return `<input${at} type="checkbox">`;
    if (/^(?:p|b|i)$/.test(tag)) return `<${tag}${at}>${pick(['', 'words'])}</${tag}>`;
    const holds = !/^(?:style|template)$/.test(tag);
    const inner = holds ? Array.from({ length: pick([0, 2, 3]) }, () => element(depth + 1)) : [];
    return `<${tag}${at}>${inner.join('')}</${tag}>`;
  };
  const place = () => pick(['1', '2', '3', 'odd', '-n+2']);
  const one = () =>
    pick([pick(TAGS), pick(TAGS), `.${pick(CLASSES)}`]) +
    pick([
      ...['', `.${pick(CLASSES)}`, `:not(.${pick(CLASSES)})`],
      ...[`:nth-${pick(['', 'last-'])}child(${place()})`, `:nth-of-type(${place()})`],
      ...[':empty', ':defined', ':enabled'],
    ]);
  const chain = (): string => (chance(0.4) ? one() : `${one()}${pick([' ', ' > ', ' + ', ' ~ '])}${one()}`);
  const css = () => (chance(0.7) ? chain() : `${one()}:has(${pick(['', '> ', '+ ', '~ '])}${chain()})`);

  let met = 0;
  for (let round = 0; round < 5; round++) {
    made = 0;
    await page.goto('about:blank');
    await page.setContent(
      `<body>${COMPONENTS}${Array.from({ length: 4 }, () => element(0)).join('')}</body>`,
    );
    const feed = feedOf(page);
    await feed.keep('log');
    await feed.past(0);
    const then: { at: number; after: string; answers: [css: string, ids: string[]][] }[] = [];
    for (let k = 0; k < 20; k++) {
      const change = { how: pick(CHANGES), what: `e${pick([...Array(made).keys()]) + 1}`, k };
      const into = `e${pick([...Array(made).keys()]) + 1}`;
      const named = pick(['k', 'm', 'k n', '']);
      const done = await page.evaluate(
        ({ how, what, k, into, named }) => {
          const el = document.getElementById(what);
          const at = document.getElementById(into);
          const holds = !!at && !/^(?:INPUT|STYLE|TEMPLATE)$/.test(at.nodeName);
          const slots = [...document.querySelectorAll('*')].flatMap((e) => [
            ...(e.shadowRoot?.querySelectorAll('slot') ?? []),
          ]);
          const slot = slots[(k * 7) % (slots.length || 1)];
          const panels = [...document.querySelectorAll('x-acc')];
          const body = panels[k % (panels.length || 1)]?.shadowRoot?.querySelector('.body');
          const make = (tag: string, name = '') =>
            Object.assign(document.createElement(tag), { className: name });
          if (how === 'slot comes' && body) {
            const comes = document.createElement('slot');
            if (named === 'k') comes.name = 'late';
            if (named === 'm') comes.append(make('h5'));
            body.append(comes);
          } else if (how === 'slot in another' && body) {
            const inner = make('x-inner');
            inner.append(make('slot'));
            body.append(inner);
          } else if (how === 'slot goes' && slot) slot.remove();
          else if (how === 'slot is named' && slot) slot.name = slot.name ? '' : 'late';
          else if (how === 'slot by itself' && slot)
            slot.firstChild ? slot.replaceChildren() : slot.append(make('h5'));
          else if (how === 'given to another slot' && el) el.slot = el.slot ? '' : 'late';
          else if (how === 'class' && el) el.className = named;
          else if (how === 'moves' && el && holds && !el.contains(at)) at.append(el);
          else if (how === 'goes' && el) el.remove();
          else if (how === 'words' && holds)
            at.lastChild?.nodeType === 3 ? at.lastChild.remove() : at.append('more');
          else if (how === 'style' && holds) at.prepend(make('style', named));
          else if (how === 'definition' && k > 9 && !customElements.get('x-late'))
            customElements.define('x-late', class extends HTMLElement {});
          else return false;
          return true;
        },
        { ...change, into, named },
      );
      if (!done) continue;
      // A definition that comes is told by nothing, and looked for a few times a second.
      await page.waitForTimeout(change.how === 'definition' ? 400 : 100);
      const [at, answers] = await page.evaluate(
        (all) => [
          Date.now(),
          all.map((q): [string, string[]] => [q, [...document.querySelectorAll(q)].map((e) => e.id)]),
        ],
        Array.from({ length: 30 }, css),
      );
      then.push({
        at: at as number,
        after: `${change.how} ${change.what}`,
        answers: answers as [string, string[]][],
      });
    }
    const past = (await feed.past(0))!;
    for (const { at, after, answers } of then) {
      const snap = new Snapshot({ v: 1, kind: 'browser', viewport, html: past.at(at) });
      const kept = new Set(snap.nodes.map((n) => n.el.id));
      const backend = snapshotBackend(snap, { mode: 'full' });
      const ids = (all: string[]) =>
        [...new Set(all.filter((id) => /^e\d/.test(id) && kept.has(id)))].sort().join(' ');
      for (const [query, found] of answers) {
        const theirs = ids(found);
        if (theirs) met++;
        let ours: string;
        try {
          ours = ids(select(backend, `css=${query}`).nodes.map((n) => snap.node(n.ref).el.id));
        } catch (e) {
          // Of a component that no slot takes nothing is told, and a line says so.
          assert.ok(e instanceof PbError && /stands where no slot shows it$/.test(e.message), String(e));
          continue;
        }
        assert.equal(ours, theirs, `round ${round}, after ${after}: ${query}`);
      }
    }
  }
  assert.ok(met > 200, `${met} of the selectors found something`);
});

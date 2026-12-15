import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Q27 (Dan, held 2026-12-14, locked 4:44 PM): confirmations are not popups; the choice shows in
// place, inside the definition, the Inspector or the tab.
const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');

test('no browser prompt, confirm or modal dialog is left in the Definitions, tabs, Explorer and definition editor', () => {
  for (const f of ['defs.js', 'tabs.js', 'explorer.js', 'defeditor.js']) {
    const js = site(f);
    assert.ok(!/\bprompt\(|\bconfirm\(|showModal\(|createElement\('dialog'\)/.test(js), f);
  }
});

// A tiny DOM, enough for inline.js.
class El {
  children: El[] = [];
  parent?: El;
  listeners: Record<string, ((e: Record<string, unknown>) => void)[]> = {};
  attrs: Record<string, string> = {};
  dataset: Record<string, string> = {};
  textContent = '';
  className = '';
  type = '';
  name = '';
  value = '';
  placeholder = '';
  focused = false;
  tag: string;
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...k: El[]) {
    for (const c of k) {
      c.parent = this;
      this.children.push(c);
    }
  }
  prepend(...k: El[]) {
    for (const c of k) c.parent = this;
    this.children.unshift(...k);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  addEventListener(t: string, f: (e: Record<string, unknown>) => void) {
    (this.listeners[t] ??= []).push(f);
  }
  fire(t: string, e: Record<string, unknown> = {}) {
    for (const f of this.listeners[t] ?? []) f({ preventDefault() {}, stopPropagation() {}, ...e });
  }
  all(): El[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  querySelector(s: string) {
    return this.all().find((c) => c.tag === s) ?? null;
  }
  focus() {
    this.focused = true;
  }
  get elements() {
    return Object.fromEntries(
      this.all()
        .filter((c) => c.tag === 'input')
        .map((c) => [c.name, c]),
    );
  }
}

test('a choice is drawn inside its host, the safe first button has the focus, and it answers', async () => {
  const window: { pbInline?: { choose: Function; form: Function } } = {};
  runInNewContext(site('inline.js'), { window, document: { createElement: (t: string) => new El(t) } });
  const host = new El('div');
  const answer = window.pbInline!.choose(host, 'Unsaved edits', 'a.spec.ts has unsaved edits.', [
    ['cancel', 'Cancel'],
    ['discard', 'Discard'],
    ['save', 'Save'],
  ]);
  const bar = host.children[0];
  assert.equal(bar.className, 'inline-bar');
  const buttons = bar.all().filter((c) => c.tag === 'button');
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ['Cancel', 'Discard', 'Save'],
  );
  assert.equal(buttons[0].focused, true, 'the safe choice has the focus');
  buttons[2].fire('click');
  assert.equal(await answer, 'save');
  assert.equal(host.children.length, 0, 'the bar goes once answered');
  // Esc cancels; a second bar in the same host answers the first with cancel.
  const first = window.pbInline!.choose(host, 'One', '', [['a', 'A']]);
  const second = window.pbInline!.choose(host, 'Two', '', [['b', 'B']]);
  assert.equal(await first, 'cancel');
  host.children[0].fire('keydown', { key: 'Escape' });
  assert.equal(await second, 'cancel');
});

test('a small form in place gives its values, or null when cancelled', async () => {
  const window: { pbInline?: { choose: Function; form: Function } } = {};
  runInNewContext(site('inline.js'), { window, document: { createElement: (t: string) => new El(t) } });
  const host = new El('div');
  const got = window.pbInline!.form(host, 'A new profile', [{ name: 'name', label: 'Name' }], 'Make it');
  const form = host.children[0].querySelector('form')!;
  form.elements.name.value = 'Pega';
  form.fire('submit');
  assert.deepEqual({ ...(await got) }, { name: 'Pega' });
  const none = window.pbInline!.form(host, 'x', [{ name: 'v', label: 'V' }]);
  host.children[0]
    .all()
    .find((c) => c.textContent === 'Cancel')!
    .fire('click');
  assert.equal(await none, null);
});

// A raw desktop dump (scripts/composite-dump.ts --desktop) is the sources' own reading; the same
// tree becomes a snapshot through uiaToMarkup, and evidence works on it (Grok's composite check,
// part 5: new Snapshot on the raw dump failed with "snapshot needs html").
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { evidence, Snapshot } from '../snapshot/index.ts';
import { type UiaNode, uiaToMarkup } from './index.ts';

const corpus = join(import.meta.dirname, '..', 'snapshot', 'corpus', 'desktop-notepad.uia.json');

test('a raw desktop dump says what to open; its tree as a snapshot gives evidence', () => {
  const raw = JSON.parse(readFileSync(corpus, 'utf8')) as { meta: unknown; states: UiaNode[] };
  assert.throws(() => new Snapshot(raw as never), /raw desktop tree, not a snapshot/);
  const c = uiaToMarkup(raw.states[0]);
  const snap = new Snapshot({ v: 1, kind: 'desktop', viewport: c.viewport, html: c.html });
  const editor = snap.nodes.find((n) => n.role === 'textbox' || n.tag === 'textarea');
  assert.ok(editor, 'the text editor is in the snapshot');
  const ev = evidence(snap, editor.ref);
  assert.equal(ev.ref, editor.ref);
  assert.ok(['visible', 'reachable', 'hidden'].includes(ev.level));
});

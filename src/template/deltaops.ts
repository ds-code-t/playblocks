// Ops for deltas on references and the payload editor.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import {
  adaptDelta,
  applyChanges,
  changesOf,
  type Delta,
  type DeltaChange,
  deltaStatus,
  isDelta,
  makeDelta,
  originalAt,
  patchText,
  readTree,
  type TextChange,
  type TextFormat,
} from '../data/index.ts';
import { defineOp, type OpTags, PbError } from '../registry/index.ts';
import { resolve } from './resolve.ts';

const READ: OpTags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' };
const WRITE: OpTags = { ...READ, effect: 'write' };

const original = (ref: string, cwd: string) => resolve(`{{${ref}}}`, { cwd, display: true });
const asDelta = (d: unknown): Delta => {
  if (!isDelta(d)) throw new PbError('E_INPUT', 'a delta is {"$delta": "<reference>", "changes": [...]}');
  return d;
};

export const deltaMake = defineOp({
  name: 'delta.make',
  group: 'data',
  summary:
    'Change referenced data just here: a delta on the reference (set, delete, blank, required, link), pinned to the original Git commit and content hash',
  tags: READ,
  params: {
    ref: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'the reference, e.g. calls.order.body or file:users/ada.yaml',
    },
    changes: {
      type: 'json',
      desc: '[{"op": "set", "path": "qty", "value": 3}, {"op": "delete", "path": "note"}]',
    },
    use: { type: 'strings', desc: 'named sets of changes from data/deltas/, laid on first' },
  },
  run(i: { ref: string; changes?: DeltaChange[]; use?: string[] }, ctx) {
    const d = makeDelta(i.ref, i.changes ?? [], i.use ?? [], ctx.cwd);
    const { value, stale, missing } = applyChanges(original(i.ref, ctx.cwd), changesOf(d, ctx.cwd));
    return { delta: d, value, stale, missing };
  },
});

export const deltaStatusOp = defineOp({
  name: 'delta.status',
  group: 'data',
  summary:
    'How a delta stands: the version it was made against, whether the original changed since, changes that do not fit the original as it is now, required fields missing',
  tags: READ,
  params: { delta: { type: 'json', required: true, pos: 0 } },
  run(i: { delta: unknown }, ctx) {
    const d = asDelta(i.delta);
    return deltaStatus(d, original(d.$delta, ctx.cwd), ctx.cwd);
  },
});

export const deltaAdapt = defineOp({
  name: 'delta.adapt',
  group: 'data',
  summary:
    'Adapt a delta to the original as it is now: drop changes that do not fit it and pin it to the new version',
  tags: READ,
  params: { delta: { type: 'json', required: true, pos: 0 } },
  run(i: { delta: unknown }, ctx) {
    const d = asDelta(i.delta);
    return adaptDelta(d, original(d.$delta, ctx.cwd), ctx.cwd);
  },
});

export const deltaOriginal = defineOp({
  name: 'delta.original',
  group: 'data',
  summary: "The original's text at the commit a delta was made against (to compare, or go back to it)",
  tags: READ,
  params: { delta: { type: 'json', required: true, pos: 0 } },
  run(i: { delta: unknown }, ctx) {
    const d = asDelta(i.delta);
    const text = originalAt(d, ctx.cwd);
    if (text === undefined)
      throw new PbError('E_NOT_FOUND', 'the delta has no committed original to go back to', {
        possibleCause: 'this may be because it was made against a file never committed, or not a file',
      });
    return { file: d.base?.file, commit: d.base?.commit, text };
  },
});

export const payloadTree = defineOp({
  name: 'payload.tree',
  group: 'data',
  summary:
    'A JSON, YAML or XML body as one tree (XML: @attributes, #text, _comment, _cdata, _pi, _declaration, _doctype)',
  tags: READ,
  params: {
    file: { type: 'string', pos: 0, desc: 'a file, from the project folder' },
    text: { type: 'string', desc: 'or the text itself' },
    format: { type: 'string', desc: 'json, yaml or xml (worked out from the text when left out)' },
  },
  run(i: { file?: string; text?: string; format?: TextFormat }, ctx) {
    const text = i.text ?? (i.file ? readFileSync(resolvePath(ctx.cwd, i.file), 'utf8') : undefined);
    if (text === undefined) throw new PbError('E_INPUT', 'give a file or the text');
    return readTree(text, i.format);
  },
});

export const payloadPatch = defineOp({
  name: 'payload.patch',
  group: 'data',
  summary:
    'Edit an original JSON, YAML or XML body: only the parts touched change, everything else stays byte for byte',
  tags: WRITE,
  params: {
    file: { type: 'string', pos: 0, desc: 'the file to change, from the project folder' },
    text: { type: 'string', desc: 'or the text itself (the patched text is returned)' },
    changes: {
      type: 'json',
      required: true,
      desc: '[{"op": "set", "path": "Order.qty", "value": 3}, {"op": "delete", "path": "Order.@note"}]',
    },
    format: { type: 'string', desc: 'json, yaml or xml' },
  },
  run(i: { file?: string; text?: string; changes: TextChange[]; format?: TextFormat }, ctx) {
    const file = i.file ? resolvePath(ctx.cwd, i.file) : undefined;
    if (file && !existsSync(file)) throw new PbError('E_NOT_FOUND', `no file ${i.file}`);
    const text = i.text ?? (file ? readFileSync(file, 'utf8') : undefined);
    if (text === undefined) throw new PbError('E_INPUT', 'give a file or the text');
    const out = patchText(text, i.changes, i.format);
    if (file && i.text === undefined) writeFileSync(file, out);
    return { ...(file ? { file: i.file } : {}), text: out, changed: out !== text };
  },
});

export const deltaOps = [deltaMake, deltaStatusOp, deltaAdapt, deltaOriginal, payloadTree, payloadPatch];

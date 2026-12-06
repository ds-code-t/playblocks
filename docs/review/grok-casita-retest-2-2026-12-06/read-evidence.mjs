// Load the desktop snapshot from the 125% dump and print evidence() for the editor and File.
import { readFileSync, writeFileSync } from 'node:fs';
import { Snapshot, evidence } from '../../../src/snapshot/index.ts';

const snapPath = process.argv[2];
const rawPath = process.argv[3];
const file = JSON.parse(readFileSync(snapPath, 'utf8'));
const snap = new Snapshot(file);

function keysOf(value, prefix, out) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) keysOf(item, prefix, out);
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (/scale|dpi|pixelratio/i.test(k)) out.push({ path, value: v });
    keysOf(v, path, out);
  }
}

const scaleKeys = [];
keysOf(file, '', scaleKeys);
const raw = rawPath ? JSON.parse(readFileSync(rawPath, 'utf8')) : null;
const rawKeys = [];
if (raw) keysOf(raw, 'raw', rawKeys);

const editor = snap.nodes.find((n) => n.role === 'textbox' && /text editor/i.test(n.name || ''));
const fileItem = snap.nodes.find((n) => n.role === 'menuitem' && n.name === 'File');
const picked = [editor, fileItem].filter(Boolean).map((n) => ({
  ref: n.ref,
  role: n.role,
  name: n.name,
  level: n.level,
  box: n.box,
  evidence: evidence(snap, n.ref),
}));

const summary = {
  viewport: file.viewport,
  meta: file.meta,
  frame: file.frame ?? null,
  sources: file.sources ?? null,
  kind: file.kind,
  scaleKeys,
  rawScaleKeys: rawKeys,
  rawMeta: raw?.meta ?? null,
  rawRect: raw?.states?.[0]?.rect ?? null,
  editor: editor ? { ref: editor.ref, box: editor.box } : null,
  file: fileItem ? { ref: fileItem.ref, box: fileItem.box } : null,
  nodeCount: snap.nodes.length,
};
const out = { summary, picked };
const dest = process.argv[4];
if (dest) writeFileSync(dest, JSON.stringify(out, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log('EVIDENCE');
console.log(JSON.stringify(picked, null, 2));

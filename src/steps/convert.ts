import { randomUUID } from 'node:crypto';
// Format conversions and a deep merge as $ functions (pickleball's ~XML, ~YAML and ~merge
// directives as the idea): read XML or YAML text as data, write data as XML or YAML text, and merge
// one object into another.
import type * as YAMLTypes from 'yaml';
import { escapeXml, parseXml } from '../calls/index.ts';
import { PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light.
const YAML = lazyModule<typeof YAMLTypes>('yaml');
import { useHandingOn, useStructures } from '../lexicon/index.ts';
import {
  convertDataType,
  forUse,
  FUNCTION_HELP,
  maskText,
  registerFunction,
  resolveRaw,
  taggedSpans,
  unmask,
} from '../template/index.ts';

/** Data as XML: keys are elements, "@name" keys attributes, "#text" text, lists repeat the element. */
function dataToXml(v: unknown, root?: unknown): string {
  const el = (name: string, x: unknown): string => {
    if (Array.isArray(x)) return x.map((i) => el(name, i)).join('');
    if (x === null || x === undefined) return `<${name}/>`;
    if (typeof x !== 'object') return `<${name}>${escapeXml(String(x))}</${name}>`;
    const o = x as Record<string, unknown>;
    const attrs = Object.entries(o)
      .filter(([k]) => k.startsWith('@'))
      .map(([k, a]) => ` ${k.slice(1)}="${escapeXml(String(a))}"`)
      .join('');
    const body = Object.entries(o)
      .filter(([k]) => !k.startsWith('@'))
      .map(([k, c]) => (k === '#text' ? escapeXml(String(c)) : el(k, c)))
      .join('');
    return body ? `<${name}${attrs}>${body}</${name}>` : `<${name}${attrs}/>`;
  };
  if (root !== undefined) return el(String(root), v);
  if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1) {
    const [k, x] = Object.entries(v)[0];
    return el(k, x);
  }
  throw new PbError('E_INPUT', '$dataToXml needs one top key, or a root name', {
    possibleCause:
      'this may be because the data has several top keys and no root name was given ($dataToXml(order, "order"))',
  });
}

const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** b merged into a, field by field and all the way down; lists are joined (a's items, then b's). */
function deepMerge(a: unknown, b: unknown): unknown {
  if (plain(a) && plain(b)) {
    const out: Record<string, unknown> = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = k in out ? deepMerge(out[k], v) : v;
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  return b === undefined ? a : b;
}

const FNS: Record<string, [(...a: unknown[]) => unknown, string]> = {
  xmlToData: [
    (t) => parseXml(String(t)),
    '$xmlToData(text): XML text as data ("@name" attributes, "#text" text, repeated elements as lists).',
  ],
  dataToXml: [dataToXml, '$dataToXml(data, root?): data as XML text (the reverse of $xmlToData).'],
  yamlToData: [(t) => YAML.parse(String(t)), '$yamlToData(text): YAML text as data.'],
  dataToYaml: [(v) => YAML.stringify(v), '$dataToYaml(data): data as YAML text.'],
  jsonToData: [(t) => JSON.parse(String(t)), '$jsonToData(text): JSON text as data.'],
  escapeXml: [(t) => escapeXml(String(t)), '$escapeXml(text): text safe inside XML.'],
  uuid: [
    () => randomUUID(),
    '$uuid(): a new random ID (a version 4 UUID). Remember it on its block to keep one per loop, step or test.',
  ],
  deepMerge: [
    deepMerge,
    "$deepMerge(a, b): b merged into a, all the way down; lists are joined (JSONata's own $merge is shallow).",
  ],
};

// The lexicon reads and writes keys, values and lists by the same readers these functions use, and
// hands a value on (`mask`, `raw`) by the template module's tagged values.
useStructures({
  yaml: { read: (t) => YAML.parse(t), write: (v) => YAML.stringify(v) },
  xml: { read: (t) => parseXml(t), write: (v) => dataToXml(v) },
});
const HANDED: Record<string, (v: unknown) => unknown> = { resolve: resolveRaw, unmask };
useHandingOn({
  on(v, way) {
    // Nothing was found: there is nothing to mask, to keep raw or to fill.
    if (v === null || v === undefined) return v;
    return way in HANDED ? HANDED[way](v) : convertDataType(v, way as 'raw' | 'mask' | 'key');
  },
  off: forUse,
  through(v, read) {
    const used = forUse(v);
    const out = read(used);
    if (typeof used !== 'string' || typeof out !== 'string') return out;
    const tagged = typeof v === 'string' && taggedSpans(v).some((s) => s.tag === 'mask');
    // A secret filled in before it is read has no tag any more; the mask map knows it.
    if (!tagged && (out === used || maskText(used).trim() !== '******')) return out;
    const sealed = convertDataType(out, 'mask');
    return tagged ? sealed : out;
  },
});

for (const [name, [fn, help]] of Object.entries(FNS)) {
  registerFunction(name, fn);
  FUNCTION_HELP[name] = help;
}

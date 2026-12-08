import { randomUUID } from 'node:crypto';
// Format conversions and a deep merge as $ functions (Phase 52; pickleball's ~XML, ~YAML and
// ~merge directives as the idea): read XML or YAML text as data, write data as XML or YAML text,
// and merge one object into another.
import type * as YAMLTypes from 'yaml';
import { escapeXml, parseXml } from '../calls/index.ts';
import { PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light (round 10, R10-4).
const YAML = lazyModule<typeof YAMLTypes>('yaml');
import { FUNCTION_HELP, registerFunction } from '../template/index.ts';

/** Data as XML: keys are elements, "@name" keys attributes, "#text" text, lists repeat the element. */
export function dataToXml(v: unknown, root?: unknown): string {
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
export function deepMerge(a: unknown, b: unknown): unknown {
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

for (const [name, [fn, help]] of Object.entries(FNS)) {
  registerFunction(name, fn);
  FUNCTION_HELP[name] = help;
}

import { randomUUID } from 'node:crypto';
// Format conversions and a deep merge as $ functions (pickleball's ~XML, ~YAML and ~merge
// directives as the idea): read XML or YAML text as data, write data as XML or YAML text, and merge
// one object into another.
import type * as YAMLTypes from 'yaml';
import { escapeXml, parseXml } from '../calls/index.ts';
import { PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light.
const YAML = lazyModule<typeof YAMLTypes>('yaml');
import { Kept, readAsOf, standsFor, useHandingOn, useStructures } from '../lexicon/index.ts';
import { getTestScope } from '../data/index.ts';
import {
  addSecret,
  convertDataType,
  forUse,
  FUNCTION_HELP,
  MASK,
  maskText,
  registerFunction,
  resolveRaw,
  taggedSpans,
  unmask,
  unwrapped,
} from '../template/index.ts';

/** Data as XML: keys are elements, "@name" keys attributes, "#text" text, lists repeat the element. */
function dataToXml(v: unknown, root?: unknown): string {
  const el = (name: string, given: unknown): string => {
    const x = standsFor(given);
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

const plain = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Kept);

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

/**
 * The parts of what was read from a secret are secrets too, for as long as the test runs: each number,
 * and each text where the `whole` of it was one (else the mask finds the secret in a text by itself).
 * True, false and the names of keys are not: masked, they would star those words all over a log.
 */
function maskParts(read: unknown, whole: boolean): void {
  const parts: unknown[] = [];
  const walk = (x: unknown): void => {
    // How a kept value is written is the secret, and what it is compared by.
    if (x instanceof Kept) {
      walk(standsFor(x));
      walk(readAsOf(x)?.plain);
    } else if (x instanceof RegExp) walk(x.source);
    else if (typeof x === 'string' ? whole : typeof x === 'number' && (whole || holdsSecret(String(x))))
      parts.push(x);
    else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  walk(read);
  const owner = getTestScope();
  addSecret(parts, owner ? { owner } : {});
}
const holdsSecret = (text: string): boolean => maskText(text) !== text;

/** A value read: what a secret reads as is a secret too, whatever it becomes. */
function readThrough(v: unknown, read: (v: unknown) => unknown): unknown {
  const used = unwrapped(v);
  const out = read(used);
  // The number a secret was read as may be read on (`"{{n}}" money`), and so may a typed value.
  const text = typeof used === 'number' ? String(used) : standsFor(used);
  if (typeof text !== 'string') return out;
  const tagged = typeof v === 'string' && taggedSpans(v).some((s) => s.tag === 'mask');
  if (!tagged && (out === used || !holdsSecret(text))) return out;
  // A secret filled in before it is read has no tag any more; the mask map knows it. One among other
  // words that stands in what they read as is masked there as it is.
  const written = out instanceof Kept ? standsFor(out) : out;
  const whole =
    tagged ||
    maskText(text).trim() === MASK ||
    typeof written === 'number' ||
    (typeof written === 'string' && !holdsSecret(written));
  if (typeof out !== 'string') maskParts(out, whole);
  else if (tagged) return convertDataType(out, 'mask');
  else if (whole) convertDataType(out, 'mask');
  return out;
}
/** A function that reads its first argument as the value type of its kind does. */
const reads =
  (read: (text: string) => unknown) =>
  (t: unknown): unknown =>
    readThrough(t, (x) => read(String(x)));

const FNS: Record<string, [(...a: unknown[]) => unknown, string]> = {
  xmlToData: [
    reads((t) => parseXml(t)),
    '$xmlToData(text): XML text as data ("@name" attributes, "#text" text, repeated elements as lists).',
  ],
  dataToXml: [dataToXml, '$dataToXml(data, root?): data as XML text (the reverse of $xmlToData).'],
  yamlToData: [reads((t) => YAML.parse(t)), '$yamlToData(text): YAML text as data.'],
  dataToYaml: [(v) => YAML.stringify(v), '$dataToYaml(data): data as YAML text.'],
  jsonToData: [reads((t) => JSON.parse(t)), '$jsonToData(text): JSON text as data.'],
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
  off: unwrapped,
  through: readThrough,
  masked(v) {
    const used = forUse(v);
    return (typeof used === 'string' || typeof used === 'number') && holdsSecret(String(used));
  },
});

for (const [name, [fn, help]] of Object.entries(FNS)) {
  registerFunction(name, fn, 'kept');
  FUNCTION_HELP[name] = help;
}

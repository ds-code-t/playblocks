// Making recorded (or any) steps into a flow, a test or a service call.
// - A flow: the steps move into a new flow, written in flows/ (found by what it holds, wherever it moves); each fixed value typed becomes an
//   input, with that value as its default (any can stay fixed); the steps are replaced by a run of
//   the flow.
// - A test: a new test with those steps, standing alone; the typed values become a table on it, so
//   rows can be added and it runs once per row.
// - A service call: from a request the recording saw (the watcher keeps every request), saved in
//   the calls folder with its URL, method, headers and body; its values become inputs.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PbError } from '../registry/index.ts';
import type { Reading } from '../backbone/index.ts';
import { parseSentence, rewrite } from '../steps/index.ts';
import { relativePosix } from '../paths/index.ts';
import { hasReference } from '../template/index.ts';

/** A fixed value a step types, picks or checks: the input it could become. */
export interface StepValue {
  /** Which step (0-based) and which of its phrases. */
  step: number;
  phrase: number;
  value: string;
  /** A name made from what it goes into ("Full name" Textbox -> fullName). */
  name: string;
}

/** A camelCase name from words. */
export function nameFrom(words: string, fallback = 'value'): string {
  const parts = words
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return fallback;
  const n = parts
    .map((p, i) => (i ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p.toLowerCase()))
    .join('');
  return /^\d/.test(n) ? `v${n}` : n;
}

/** The fixed values in some steps, each with a suggested input name (unique). */
export function stepValues(sentences: string[]): StepValue[] {
  const out: StepValue[] = [];
  const used = new Map<string, number>();
  sentences.forEach((s, step) => {
    let plan: ReturnType<typeof parseSentence>;
    try {
      plan = parseSentence(s);
    } catch {
      return;
    }
    plan.actions.forEach((a, phrase) => {
      // A value typed, pasted, chosen or set into a thing (a set of a saved name is no thing's value).
      const into =
        ['enter', 'paste', 'select'].includes(a.word) || (a.word === 'set' && a.target !== undefined);
      if (!into || a.value === undefined || hasReference(a.value)) return;
      const t = a.target && !('it' in a.target) ? a.target : undefined;
      let name = nameFrom(t?.text ?? t?.category ?? 'value');
      const n = (used.get(name) ?? 0) + 1;
      used.set(name, n);
      if (n > 1) name = `${name}${n}`;
      out.push({ step, phrase, value: a.value, name });
    });
  });
  return out;
}

/** A copy of a reading with one node or written value in it put in another's place. */
function swap(r: Reading, from: (x: Reading) => boolean, to: Reading): Reading {
  let done = false;
  const walk = (x: unknown): unknown => {
    if (done) return x;
    if ((typeof x === 'string' || (x && typeof x === 'object' && !Array.isArray(x))) && from(x as Reading)) {
      done = true;
      return to;
    }
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'is' || k === 'at' ? v : walk(v)]));
  };
  return walk(r) as Reading;
}

/** A written value in double quotes, as the text it stands for. */
const unquoted = (x: Reading): string | undefined =>
  typeof x === 'string' && /^".*"$/s.test(x) ? x.slice(1, -1).replace(/\\(.)/g, '$1') : undefined;

/** The sentences with the chosen values replaced by {{name}}: their readings edited, written back. */
function withInputs(sentences: string[], inputs: StepValue[]): string[] {
  return sentences.map((s, step) => {
    const mine = inputs.filter((i) => i.step === step);
    if (!mine.length) return s;
    const plan = parseSentence(s);
    let reading = plan.reading;
    for (const i of mine) {
      const a = plan.actions[i.phrase];
      if (!a?.reading || a.value === undefined) continue;
      // The value's place in the reading of its phrase holds the reference instead.
      const action = swap(a.reading, (x) => unquoted(x) === a.value, `"{{${i.name}}}"`);
      reading = swap(reading, (x) => x === a.reading, action);
    }
    return rewrite(plan, reading);
  });
}

const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '') || 'steps';

/** Write a new flow; gives the file and the sentence that runs it. */
export function makeFlow(
  cwd: string,
  name: string,
  sentences: string[],
  inputs: StepValue[],
): { file: string; run: string } {
  if (!name.trim()) throw new PbError('E_INPUT', 'a flow needs a name');
  // A new flow goes in flows/; it is found by what it holds, wherever it is moved to.
  const dir = join(cwd, 'flows');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${slug(name)}.ts`);
  if (existsSync(file))
    throw new PbError('E_INPUT', `${relative(cwd, file)} already exists`, {
      possibleCause: 'a file of that name may already be there from before',
    });
  const names = inputs.map((i) => i.name);
  const body = withInputs(sentences, inputs)
    .map((s) => `    await pb(${q(s)});`)
    .join('\n');
  const defaults = inputs.map((i) => `${i.name}: ${q(i.value)}`).join(', ');
  const text = [
    `// Made from steps in the Workbench (${new Date().toISOString().slice(0, 10)}). Each value typed is an input,`,
    '// with the value used as its default.',
    "import { flow, pb } from 'playblocks';",
    '',
    `export const ${nameFrom(name, 'madeFlow')} = flow(`,
    `  ${q(name)},`,
    `  async (${names.length ? `{ ${names.join(', ')} }` : ''}) => {`,
    ...(names.length ? [`    void [${names.join(', ')}];`] : []),
    body,
    '  },',
    ...(defaults ? [`  { defaults: { ${defaults} } },`] : []),
    ');',
    '',
  ].join('\n');
  writeFileSync(file, text);
  return { file: relativePosix(cwd, file), run: `run "${name.replace(/"/g, '\\"')}"` };
}

/** Write a new test whose typed values are a table: it runs once per row. */
export function makeTest(
  cwd: string,
  name: string,
  sentences: string[],
  inputs: StepValue[],
): { file: string } {
  if (!name.trim()) throw new PbError('E_INPUT', 'a test needs a name');
  const dir = existsSync(join(cwd, 'tests')) ? join(cwd, 'tests') : cwd;
  const file = join(dir, `${slug(name)}.spec.ts`);
  if (existsSync(file))
    throw new PbError('E_INPUT', `${relative(cwd, file)} already exists`, {
      possibleCause: 'a file of that name may already be there from before',
    });
  const steps = withInputs(sentences, inputs);
  const lines = [`// Made from steps in the Workbench (${new Date().toISOString().slice(0, 10)}).`];
  if (inputs.length) {
    const head = JSON.stringify(inputs.map((i) => i.name));
    const row = JSON.stringify(inputs.map((i) => i.value));
    lines.push(
      '// The values typed are a table: add rows to run it once per row.',
      "import { eachRow, pb, table } from 'playblocks';",
      '',
      `eachRow(table([${head}, ${row}]), ${q(`${name} ({{${inputs[0].name}}})`)}, async () => {`,
    );
  } else lines.push("import { pb, test } from 'playblocks';", '', `test(${q(name)}, async () => {`);
  lines.push(...steps.map((s) => `  await pb(${q(s)});`), '});', '');
  writeFileSync(file, lines.join('\n'));
  return { file: relativePosix(cwd, file) };
}

/** A request the recording saw, as the watcher keeps it. */
export interface SeenRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
}

/**
 * Write a service call from a request: its query values and JSON body fields become {{inputs}},
 * with the values seen as their defaults (in `defaults`).
 */
export function makeCall(cwd: string, name: string, req: SeenRequest): { file: string; call: string } {
  if (!name.trim()) throw new PbError('E_INPUT', 'a service call needs a name');
  const u = new URL(req.url);
  const defaults: Record<string, unknown> = {};
  const query: Record<string, string> = {};
  for (const [k, v] of u.searchParams) {
    const n = nameFrom(k);
    query[k] = `{{${n}}}`;
    defaults[n] = v;
  }
  u.search = '';
  let body: unknown;
  if (req.body) {
    try {
      const j = JSON.parse(req.body) as unknown;
      if (j && typeof j === 'object' && !Array.isArray(j)) {
        body = Object.fromEntries(
          Object.entries(j as Record<string, unknown>).map(([k, v]) => {
            if (v === null || typeof v === 'object') return [k, v];
            const n = nameFrom(k);
            defaults[n] = v;
            return [k, `{{${n}}}`];
          }),
        );
      } else body = j;
    } catch {
      body = req.body;
    }
  }
  // Headers that belong to the browser or the session are left out.
  const skip =
    /^(cookie|authorization|host|origin|referer|user-agent|accept-encoding|connection|content-length|sec-|:)/i;
  const headers = Object.fromEntries(Object.entries(req.headers ?? {}).filter(([k]) => !skip.test(k)));
  const def = {
    protocol: 'http',
    method: req.method.toUpperCase(),
    endpoint: u.toString(),
    ...(Object.keys(query).length ? { query } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(Object.keys(defaults).length ? { defaults } : {}),
  };
  const dir = join(cwd, 'calls');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${slug(name)}.call.json`);
  if (existsSync(file))
    throw new PbError('E_INPUT', `${relative(cwd, file)} already exists`, {
      possibleCause: 'a file of that name may already be there from before',
    });
  writeFileSync(file, `${JSON.stringify(def, null, 2)}\n`);
  return { file: relativePosix(cwd, file), call: `call the "${slug(name)}" Service` };
}

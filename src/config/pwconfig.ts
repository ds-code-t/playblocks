// Playwright's config in the master block.
// `playwright.config.ts` stays exactly as Playwright expects; the master block's top slot shows it
// as a fixed block. Simple values (workers, retries, headless ...) are form fields that rewrite the
// file in place, keeping its layout and comments: only the value's own characters change. Anything
// worked out in code, or complex, is shown as text and opened as text. Playwright reads them once,
// before any test, so they are constants: never overridden by a step or a flow.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { parse as parseBabel } from '@babel/parser';
import { PbError } from '../registry/index.ts';

type Node = { type: string; start: number; end: number; [k: string]: unknown };

export const PW_CONFIG_FILES = [
  'playwright.config.ts',
  'playwright.config.mts',
  'playwright.config.js',
  'playwright.config.mjs',
];

export interface PwValue {
  /** Dotted path: workers, use.headless, use.baseURL. */
  path: string;
  /** The value when it is a plain literal; otherwise undefined and `code` holds the text. */
  value?: string | number | boolean | null;
  code?: string;
  /** Plain literal values are edited as fields; the rest as text. */
  simple: boolean;
}

export function pwConfigFile(cwd: string): string | undefined {
  for (const f of PW_CONFIG_FILES) if (existsSync(join(cwd, f))) return join(cwd, f);
  return undefined;
}

/** The object the config exports: `defineConfig({...})`, or a plain object, by default. */
function configObject(text: string): Node | undefined {
  const ast = parseBabel(text, { sourceType: 'module', plugins: ['typescript'] }) as unknown as {
    program: { body: Node[] };
  };
  const vars = new Map<string, Node>();
  for (const st of ast.program.body) {
    if (st.type === 'VariableDeclaration')
      for (const d of st.declarations as Node[]) {
        const id = d.id as Node;
        if (id.type === 'Identifier' && d.init) vars.set(id.name as string, d.init as Node);
      }
  }
  const unwrap = (n: Node | undefined): Node | undefined => {
    let d = n;
    while (d && (d.type === 'TSAsExpression' || d.type === 'TSSatisfiesExpression')) d = d.expression as Node;
    if (d?.type === 'CallExpression') d = (d.arguments as Node[])[0];
    if (d?.type === 'Identifier') d = unwrap(vars.get(d.name as string));
    return d?.type === 'ObjectExpression' ? d : undefined;
  };
  for (const st of ast.program.body)
    if (st.type === 'ExportDefaultDeclaration') return unwrap(st.declaration as Node);
  return undefined;
}

const keyOf = (p: Node): string | undefined => {
  const k = p.key as Node;
  return k.type === 'Identifier'
    ? (k.name as string)
    : k.type === 'StringLiteral'
      ? (k.value as string)
      : undefined;
};

function literalOf(n: Node): { ok: boolean; value?: string | number | boolean | null } {
  switch (n.type) {
    case 'NumericLiteral':
    case 'StringLiteral':
    case 'BooleanLiteral':
      return { ok: true, value: n.value as never };
    case 'NullLiteral':
      return { ok: true, value: null };
    case 'UnaryExpression':
      if (n.operator === '-' && (n.argument as Node).type === 'NumericLiteral')
        return { ok: true, value: -((n.argument as Node).value as number) };
      return { ok: false };
    default:
      return { ok: false };
  }
}

/** Every top-level setting of the config, and `use`'s, each a field or text. */
export function readPwConfig(cwd: string): { file?: string; values: PwValue[] } {
  const file = pwConfigFile(cwd);
  if (!file) return { values: [] };
  const text = readFileSync(file, 'utf8');
  const obj = configObject(text);
  if (!obj) return { file, values: [] };
  const values: PwValue[] = [];
  const walk = (o: Node, prefix: string) => {
    for (const p of o.properties as Node[]) {
      if (p.type !== 'ObjectProperty') continue;
      const k = keyOf(p);
      if (!k) continue;
      const v = p.value as Node;
      if (k === 'use' && !prefix && v.type === 'ObjectExpression') {
        walk(v, 'use.');
        continue;
      }
      const lit = literalOf(v);
      values.push(
        lit.ok
          ? { path: prefix + k, value: lit.value, simple: true }
          : { path: prefix + k, code: text.slice(v.start, v.end), simple: false },
      );
    }
  };
  walk(obj, '');
  return { file, values };
}

/** Change one simple value in place (only its own characters); a new key is added at the end. */
export function writePwConfig(cwd: string, path: string, value: string | number | boolean | null): string {
  const file = pwConfigFile(cwd);
  if (!file) throw new PbError('E_NOT_FOUND', 'no playwright.config.ts in this project');
  const text = readFileSync(file, 'utf8');
  const obj = configObject(text);
  if (!obj) throw new PbError('E_CONFIG', `${file} does not export its settings as an object`);
  const parts = path.split('.');
  if (parts.length > 2 || (parts.length === 2 && parts[0] !== 'use'))
    throw new PbError('E_INPUT', `"${path}": only top-level settings and use.<name> are fields`);
  const lit = JSON.stringify(value);
  let target = obj;
  if (parts.length === 2) {
    const use = (obj.properties as Node[]).find((p) => p.type === 'ObjectProperty' && keyOf(p) === 'use');
    if (!use) return put(file, text, obj, 'use', `{ ${parts[1]}: ${lit} }`);
    if ((use.value as Node).type !== 'ObjectExpression')
      throw new PbError('E_INPUT', '"use" is worked out in code: edit it as text');
    target = use.value as Node;
  }
  const name = parts.at(-1)!;
  const prop = (target.properties as Node[]).find((p) => p.type === 'ObjectProperty' && keyOf(p) === name);
  if (prop) {
    const v = prop.value as Node;
    if (!literalOf(v).ok) throw new PbError('E_INPUT', `"${path}" is worked out in code: edit it as text`);
    const quoted = v.type === 'StringLiteral' && text[v.start] === "'" && typeof value === 'string';
    const out = quoted ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : lit;
    const next = text.slice(0, v.start) + out + text.slice(v.end);
    writeFileSync(file, next);
    return file;
  }
  return put(file, text, target, name, lit);
}

function put(file: string, text: string, obj: Node, name: string, code: string): string {
  const props = obj.properties as Node[];
  const last = props.at(-1);
  const close = obj.end - 1;
  let next: string;
  if (last) {
    const ls = text.lastIndexOf('\n', last.start) + 1;
    const indent = /^[ \t]*/.exec(text.slice(ls))![0];
    const comma = /^\s*,/.test(text.slice(last.end)) ? '' : ',';
    const at = last.end + (/^\s*,/.exec(text.slice(last.end))?.[0].length ?? 0);
    next = `${text.slice(0, last.end)}${comma}${text.slice(last.end, at)}\n${indent}${name}: ${code},${text.slice(at)}`;
  } else next = `${text.slice(0, close)} ${name}: ${code} ${text.slice(close)}`;
  writeFileSync(file, next);
  return file;
}

/** Take one setting out of playwright.config.ts (its own line or characters): Playwright's default again. */
export function removePwConfig(cwd: string, path: string): string {
  const file = pwConfigFile(cwd);
  if (!file) throw new PbError('E_NOT_FOUND', 'no playwright.config.ts in this project');
  const text = readFileSync(file, 'utf8');
  const obj = configObject(text);
  if (!obj) throw new PbError('E_CONFIG', `${file} does not export its settings as an object`);
  const parts = path.split('.');
  let target = obj;
  if (parts.length === 2) {
    const use = (obj.properties as Node[]).find((p) => p.type === 'ObjectProperty' && keyOf(p) === 'use');
    if (!use || (use.value as Node).type !== 'ObjectExpression') return file;
    target = use.value as Node;
  }
  const prop = (target.properties as Node[]).find(
    (p) => p.type === 'ObjectProperty' && keyOf(p) === parts.at(-1),
  );
  if (!prop) return file;
  // The property with its trailing comma; its whole line when it stands alone on one.
  let start = prop.start;
  let end = prop.end;
  const after = /^\s*,/.exec(text.slice(end));
  if (after) end += after[0].length;
  const ls = text.lastIndexOf('\n', start) + 1;
  const le = text.indexOf('\n', end);
  if (
    /^[ \t]*$/.test(text.slice(ls, start)) &&
    /^[ \t]*$/.test(text.slice(end, le === -1 ? text.length : le))
  )
    [start, end] = [ls, le === -1 ? text.length : le + 1];
  writeFileSync(file, text.slice(0, start) + text.slice(end));
  return file;
}

/** The groups Playwright's options are shown in: General (the ones most projects set) first. */
export const PW_GROUPS = ['General', 'Run', 'Browser and page', 'Recording'] as const;

export interface PwOption {
  /** workers, use.video ... */
  path: string;
  /** Its plain name: "Headless (no browser window)", "Accept downloads". */
  label: string;
  /** One of the options most projects set: shown first, on General as well as in its group. */
  general?: true;
  group: Exclude<(typeof PW_GROUPS)[number], 'General'>;
  /** The type as Playwright declares it, shortened. */
  type: string;
  /** Playwright's own description, first sentences. */
  help: string;
}

/**
 * The options most projects set, in this order, with their plain names: General, shown first.
 * Every other option's plain name is its key's last word, spelt out (acceptDownloads: "Accept
 * downloads").
 */
export const PW_GENERAL: Record<string, string> = {
  'use.browserName': 'Browser',
  'use.channel': 'Browser channel',
  'use.headless': 'Headless (no browser window)',
  'use.screenshot': 'Screenshots',
  'use.video': 'Video',
  'use.trace': 'Trace',
  'use.viewport': 'Viewport size',
  'use.baseURL': 'Base URL',
  timeout: 'Test timeout',
  retries: 'Retries',
  workers: 'Workers',
};
/** An option's plain name: General's own, else its key's last word spelt out. */
export function pwLabel(path: string): string {
  if (PW_GENERAL[path]) return PW_GENERAL[path];
  const w = (path.split('.').at(-1) ?? path)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .replace(/\b(url|csp|http|https|css|id|ui|git)\b/g, (m) => m.toUpperCase());
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** Recording options PlayBlocks has its own version of (both may run; noted). */
export const PW_OVERLAPS: Record<string, string> = {
  'use.screenshot':
    "PlayBlocks keeps its own step pictures (masked); Playwright's screenshots run as well and are not masked",
  'use.trace':
    "PlayBlocks keeps its own timeline (pictures, changes, input); Playwright's trace runs as well, is not masked, and PlayBlocks never reads it",
  'use.video': "Playwright's video, lined up on PlayBlocks' timeline clock; not masked",
};

/**
 * Every option the installed Playwright supports, read from that
 * version's own type definitions, so the list is right for that version and carries Playwright's own
 * description. Top-level settings and use.<name> (test and worker options).
 */
export function pwOptionsCatalog(cwd: string): { version?: string; options: PwOption[]; from?: string } {
  let dir: string | undefined;
  for (const base of [join(cwd, 'package.json'), import.meta.filename])
    try {
      dir = dirname(createRequire(base).resolve('playwright/package.json'));
      break;
    } catch {}
  if (!dir) return { options: [] };
  const types = join(dir, 'types', 'test.d.ts');
  if (!existsSync(types)) return { options: [] };
  const version = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version?: string })
    .version;
  const t = readFileSync(types, 'utf8');
  const body = (name: string): string | undefined => {
    const m = new RegExp(`\\n(?:export )?interface ${name}(?:<[^>]*>)? (?:extends [^{]*)?\\{`).exec(t);
    if (!m) return undefined;
    let i = m.index + m[0].length;
    let depth = 1;
    const s = i;
    while (depth && i < t.length) {
      if (t[i] === '{') depth++;
      else if (t[i] === '}') depth--;
      i++;
    }
    return t.slice(s, i - 1);
  };
  const members = (b: string | undefined, prefix: string): { path: string; type: string; help: string }[] => {
    if (!b) return [];
    const out: { path: string; type: string; help: string }[] = [];
    const re = /(\/\*\*([\s\S]*?)\*\/\s*)?\n {2}(\w+)\??:\s*([^\n]*)/g;
    for (const m of b.matchAll(re)) {
      const doc = (m[2] ?? '')
        .split('\n')
        .map((l) => l.replace(/^\s*\*\s?/, ''))
        .join(' ')
        .replace(/\*\*Usage\*\*[\s\S]*/, '')
        .replace(/```[\s\S]*?```/g, '')
        // Links read as their text: [page.goto(url[, options])](https://…) is page.goto(url[, options]).
        .replace(/\]\((?:https?:\/\/|\.\/|#)[^)\s]*\)/g, ']')
        .replace(/\[((?:[^[\]]|\[[^\]]*\])*)\]/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      const help = (doc.match(/^(.*?[.!?])(\s|$)/)?.[1] ?? doc).slice(0, 300);
      out.push({ path: prefix + m[3], type: m[4].replace(/;$/, '').slice(0, 120), help });
    }
    return out;
  };
  const seen = new Set<string>();
  const options: PwOption[] = [];
  const add = (
    rows: { path: string; type: string; help: string }[],
    group: (p: string) => PwOption['group'],
  ) => {
    for (const r of rows) {
      // `use` is the block that holds the options for every test, not an option of its own.
      if (seen.has(r.path) || r.path === 'use') continue;
      seen.add(r.path);
      options.push({
        ...r,
        label: pwLabel(r.path),
        ...(PW_GENERAL[r.path] ? { general: true as const } : {}),
        group: group(r.path),
      });
    }
  };
  add(members(body('TestConfig'), ''), () => 'Run');
  const rec = new Set(['use.video', 'use.trace', 'use.screenshot']);
  const page = (p: string) => (rec.has(p) ? 'Recording' : 'Browser and page');
  add(members(body('PlaywrightTestOptions'), 'use.'), page);
  add(members(body('PlaywrightWorkerOptions'), 'use.'), page);
  return { version, options, from: types };
}

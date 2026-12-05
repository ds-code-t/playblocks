// Playwright's config in the master block (Dan, voice, 2026-12-04 16:33 to 16:39, locked).
// `playwright.config.ts` stays exactly as Playwright expects; the master block's top slot shows it
// as a fixed block. Simple values (workers, retries, headless ...) are form fields that rewrite the
// file in place, keeping its layout and comments: only the value's own characters change. Anything
// worked out in code, or complex, is shown as text and opened as text. Playwright reads them once,
// before any test, so they are constants: never overridden by a step or a flow.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

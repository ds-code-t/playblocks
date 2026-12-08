// Settings blocks saved as plain TypeScript block files (AGENTS.md principle 18; the plan's "No
// exceptions", 2026-12-05 16:22; batch 11, G155). Every PlayBlocks setting lives on a block: the
// master block (`pb_settings/master.ts`), a profile's block (`profiles/<Name>/profile.ts`), the
// utilities block (`pb_settings/utilities.ts`) and the profile builder's catalog map
// (`profiles/<App>/catalog-map.ts`) are all one shape:
//
//   import { profile } from 'playblocks';
//   export default profile({ includes: ['Pega'], winners: { Field: 'Pega' } });
//
// The header holds plain values only (text, numbers, true or false, lists and maps of them), so it
// is read without running the file (a CI job, the Workbench, an agent) and written back in place,
// keeping the rest of the file and its comments. The Workbench shows each as a block; the text is
// editable without it.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parse as parseBabel } from '@babel/parser';
import { PbError } from '../registry/index.ts';

type Node = { type: string; start?: number | null; end?: number | null; [k: string]: unknown };

const BLOCK = Symbol.for('playblocks.block');

/** A block as its file exports it: which kind, and its header. */
export interface SettingsBlock<K extends string = string> {
  readonly kind: K;
  readonly header: Record<string, unknown>;
  readonly [BLOCK]: true;
}

function block<K extends string>(kind: K, header: Record<string, unknown> = {}): SettingsBlock<K> {
  return { kind, header, [BLOCK]: true } as SettingsBlock<K>;
}

/** A profile's settings block (`profiles/<Name>/profile.ts`). */
export const profile = (header: Record<string, unknown> = {}) => block('profile', header);
/** The utilities block (`pb_settings/utilities.ts`): clean-up rules and other upkeep. */
export const utilities = (header: Record<string, unknown> = {}) => block('utilities', header);
/** The profile builder's catalog map (`profiles/<App>/catalog-map.ts`). */
export const catalogMap = (header: Record<string, unknown> = {}) => block('catalogMap', header);

/** The `<fn>(...)` call that the file exports by default. */
export function blockCall(text: string, file: string, fn: string): { args: Node[] } {
  let ast: { program: { body: Node[] } };
  try {
    ast = parseBabel(text, { sourceType: 'module', plugins: ['typescript'] }) as never;
  } catch (e) {
    throw new PbError('E_CONFIG', `${file} cannot be read: ${(e as Error).message}`);
  }
  for (const st of ast.program.body) {
    if (st.type !== 'ExportDefaultDeclaration') continue;
    let d = st.declaration as Node;
    while (d.type === 'TSAsExpression' || d.type === 'TSSatisfiesExpression') d = d.expression as Node;
    if (
      d.type === 'CallExpression' &&
      (d.callee as Node).type === 'Identifier' &&
      (d.callee as Node).name === fn
    )
      return { args: d.arguments as Node[] };
  }
  throw new PbError('E_CONFIG', `${file} does not export a ${fn} block`, {
    possibleCause: `the file may have no export default ${fn}({ ... }) (import { ${fn} } from 'playblocks')`,
  });
}

const PLAIN =
  'the header is read without running it, so it may hold only plain values (text, numbers, true or false, lists and maps)';

/** A plain value written in a header: literals, lists and maps of them. */
export function literal(n: Node, file: string): unknown {
  switch (n.type) {
    case 'ObjectExpression': {
      const out: Record<string, unknown> = {};
      for (const p of n.properties as Node[]) {
        if (p.type !== 'ObjectProperty' || p.computed)
          throw new PbError('E_CONFIG', `${file}: the header holds plain values only`, {
            possibleCause: PLAIN,
          });
        const k = p.key as Node;
        const key = k.type === 'Identifier' ? (k.name as string) : String(k.value);
        out[key] = literal(p.value as Node, file);
      }
      return out;
    }
    case 'ArrayExpression':
      return (n.elements as Node[]).map((e) => literal(e, file));
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return n.value;
    case 'NullLiteral':
      return null;
    case 'TemplateLiteral':
      if ((n.expressions as Node[]).length === 0)
        return (n.quasis as Node[])[0].value && ((n.quasis as Node[])[0].value as { cooked: string }).cooked;
      break;
    case 'UnaryExpression':
      if (n.operator === '-' && (n.argument as Node).type === 'NumericLiteral')
        return -((n.argument as Node).value as number);
      break;
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
      return literal(n.expression as Node, file);
  }
  throw new PbError('E_CONFIG', `${file}: the header holds plain values only (found ${n.type})`, {
    possibleCause: PLAIN,
  });
}

const IDENT = /^[A-Za-z_$][\w$]*$/;

/** A plain value as TypeScript source, in the project's style (single quotes, trailing commas). */
export function sourceOf(v: unknown, indent = ''): string {
  const inner = `${indent}  `;
  if (v === null) return 'null';
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const one = `[${v.map((x) => sourceOf(x, indent)).join(', ')}]`;
    if (!one.includes('\n') && one.length < 90) return one;
    return `[\n${v.map((x) => `${inner}${sourceOf(x, inner)},`).join('\n')}\n${indent}]`;
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    if (!entries.length) return '{}';
    return `{\n${entries.map(([k, x]) => `${inner}${IDENT.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`}: ${sourceOf(x, inner)},`).join('\n')}\n${indent}}`;
  }
  if (typeof v === 'string')
    return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
  return String(v);
}

const cache = new Map<
  string,
  { mtime: number; size: number; header: Record<string, unknown>; args: number }
>();

/** A block file's header and how many arguments its call has; undefined without the file. */
export function readBlockFile(
  file: string,
  fn: string,
  shown = file,
): { header: Record<string, unknown>; args: number } | undefined {
  if (!existsSync(file)) return undefined;
  // Time and size: a quick second write on Windows can keep the same time.
  const { mtimeMs: mtime, size } = statSync(file);
  const c = cache.get(file);
  if (c && c.mtime === mtime && c.size === size) return { header: c.header, args: c.args };
  const { args } = blockCall(readFileSync(file, 'utf8'), shown, fn);
  const header = args[0] ? (literal(args[0], shown) as Record<string, unknown>) : {};
  if (header === null || typeof header !== 'object' || Array.isArray(header))
    throw new PbError('E_CONFIG', `${shown}: the header is a map of settings`);
  cache.set(file, { mtime, size, header, args: args.length });
  return { header, args: args.length };
}

/**
 * Write a block file's header, keeping the rest of the file (comments, a body) as it is; a new
 * file gets `intro` (comment lines) and the import.
 */
export function writeBlockFile(
  file: string,
  fn: string,
  header: Record<string, unknown>,
  intro = '',
  shown = file,
): void {
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      `${intro}import { ${fn} } from 'playblocks';\n\nexport default ${fn}(${sourceOf(header)});\n`,
    );
  } else {
    const text = readFileSync(file, 'utf8');
    const { args } = blockCall(text, shown, fn);
    const at = args[0];
    const next =
      at && at.start != null && at.end != null
        ? text.slice(0, at.start) + sourceOf(header) + text.slice(at.end)
        : text.replace(new RegExp(`${fn}\\(\\s*\\)`), `${fn}(${sourceOf(header)})`);
    writeFileSync(file, next);
  }
  cache.delete(file);
}

// YAML data in specs: const users = yaml`...`. The parser loads only when a spec uses it.
import { createRequire } from 'node:module';
import { PbError } from '../registry/index.ts';

let parser: { parse(text: string): unknown } | undefined;

/** Strip the indentation every non-empty line shares, so YAML can be indented with the code. */
export function dedent(text: string): string {
  const lines = text
    .replace(/^\n/, '')
    .replace(/\n\s*$/, '')
    .split('\n');
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
  return lines.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join('\n');
}

/** Parse YAML text (a tagged template or a plain string) into data. */
export function yaml(strings: TemplateStringsArray | string, ...values: unknown[]): unknown {
  const text =
    typeof strings === 'string'
      ? strings
      : strings.reduce((a, s, i) => a + s + (i < values.length ? String(values[i]) : ''), '');
  parser ??= createRequire(import.meta.filename)('yaml') as { parse(text: string): unknown };
  try {
    return parser.parse(dedent(text));
  } catch (e) {
    throw new PbError('E_INPUT', `YAML: ${(e as Error).message.split('\n')[0]}`);
  }
}

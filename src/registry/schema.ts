// Tiny parameter schema. Enough to validate CLI, MCP, and GUI input and to
// describe parameters to agents, without a schema library.
import { PbError } from './errors.ts';

type ParamType = 'string' | 'number' | 'boolean' | 'json' | 'strings';

export interface ParamSpec {
  type: ParamType;
  desc?: string;
  required?: boolean;
  default?: unknown;
  /** Allowed values for a string parameter. */
  enum?: readonly string[];
  /** Position when passed without a flag on the CLI (0-based). */
  pos?: number;
  /**
   * A list that takes the words after the positional ones on the CLI (`sandbox run NAME FILE...`).
   * An op with one has single-word positionals: extra words go here, not into the last positional.
   */
  rest?: boolean;
  /**
   * For a list: 'sentences' means each item is a whole sentence (spaces and commas inside it are
   * kept). One value is one item; several come as a JSON list or by repeating the flag.
   */
  items?: 'sentences';
  /**
   * Given, the call reads files alone and no live session, so it runs where it is called, whatever the
   * operation's other calls need (`inHost`).
   */
  files?: boolean;
}

export type Params = Record<string, ParamSpec>;

function coerce(name: string, spec: ParamSpec, v: unknown): unknown {
  switch (spec.type) {
    case 'string':
      // A flag given with no value ("--text" at the end) arrives as true: that is a missing value,
      // not the text "true".
      if (v === true)
        throw new PbError('E_INPUT', `${name}: needs a value`, {
          possibleCause: `the flag may be given with no value (--${name} "...")`,
        });
      if (typeof v === 'number' || typeof v === 'boolean') v = String(v);
      if (typeof v !== 'string') throw new PbError('E_INPUT', `${name}: expected text`);
      if (spec.enum && !spec.enum.includes(v))
        throw new PbError('E_INPUT', `${name}: "${v}" is not allowed`, { candidates: [...spec.enum] });
      return v;
    case 'number': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || Number.isNaN(n))
        throw new PbError('E_INPUT', `${name}: expected a number`);
      return n;
    }
    case 'boolean':
      if (v === 'true' || v === '' || v === true) return true;
      if (v === 'false' || v === false) return false;
      throw new PbError('E_INPUT', `${name}: expected true or false`);
    case 'strings':
      if (spec.items === 'sentences' && typeof v === 'string') {
        const t = v.trim();
        if (t.startsWith('[')) {
          try {
            const a = JSON.parse(t);
            if (Array.isArray(a))
              return a
                .map((x) =>
                  String(x)
                    .trim()
                    .replace(/\s*,\s*$/, ''),
                )
                .filter(Boolean);
          } catch {}
          throw new PbError('E_INPUT', `${name}: a list of sentences must be a JSON list of strings`);
        }
        // A trailing comma is not part of the sentence: no step ends in a comma.
        const one = t.replace(/\s*,\s*$/, '');
        return one ? [one] : [];
      }
      if (typeof v === 'string') return v.split(',').filter(Boolean);
      if (Array.isArray(v)) return v.map(String);
      throw new PbError('E_INPUT', `${name}: expected a list`);
    case 'json':
      if (typeof v === 'string') {
        const t = v.trim();
        if (/^[[{"]|^-?\d|^(true|false|null)$/.test(t)) {
          try {
            return JSON.parse(t);
          } catch {
            return v;
          }
        }
      }
      return v;
  }
}

/** Validate and coerce input against a schema. Unknown keys are rejected. */
export function validate(params: Params, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (!(key in params)) {
      throw new PbError('E_INPUT', `unknown parameter "${key}"`, {
        possibleCause: `the name may be misspelt; this operation's parameters are: ${Object.keys(params).join(', ') || '(none)'}`,
        candidates: Object.keys(params),
      });
    }
  }
  for (const [name, spec] of Object.entries(params)) {
    const v = input[name];
    if (v === undefined) {
      if (spec.required)
        throw new PbError('E_INPUT', `missing parameter "${name}"`, { possibleCause: spec.desc });
      if (spec.default !== undefined) out[name] = spec.default;
      continue;
    }
    out[name] = coerce(name, spec, v);
  }
  return out;
}

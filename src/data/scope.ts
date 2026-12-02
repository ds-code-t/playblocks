import { PbError } from '../registry/index.ts';
import { isMissing, parsePath, walk } from './path.ts';

export type ScopeKind = 'run' | 'worker' | 'test' | 'step';

export class Scope {
  readonly kind: ScopeKind;
  readonly name: string;
  readonly parent?: Scope;
  readonly values = new Map<string, unknown>();
  #readonly = false;

  constructor(kind: ScopeKind, name: string, parent?: Scope, values?: Record<string, unknown>) {
    this.kind = kind;
    this.name = name;
    this.parent = parent;
    if (values) for (const [k, v] of Object.entries(values)) this.values.set(k, v);
  }

  get readonly(): boolean {
    return this.#readonly;
  }

  freeze(): this {
    this.#readonly = true;
    return this;
  }

  /** Set a value in this scope. */
  set(key: string, value: unknown): void {
    if (this.#readonly) {
      throw new PbError('E_STATE', `${this.kind} values are read-only here`, {
        fix:
          this.kind === 'run' ? 'set run values in globalSetup, or use data.worker / data.test' : undefined,
      });
    }
    if (!key || /[.[\]]/.test(key)) throw new PbError('E_INPUT', `bad key "${key}": use a plain name`);
    this.values.set(key, value);
  }

  /** The scope that holds `key`, searching innermost first. */
  owner(key: string): Scope | undefined {
    for (let s: Scope | undefined = this; s; s = s.parent) if (s.values.has(key)) return s;
    return undefined;
  }

  /** Look up a dotted path, innermost scope first. Returns undefined when absent. */
  get(path: string): unknown {
    const v = this.lookup(path);
    return isMissing(v) ? undefined : v;
  }

  has(path: string): boolean {
    return !isMissing(this.lookup(path));
  }

  lookup(path: string): unknown {
    const [head, ...rest] = parsePath(path);
    const owner = this.owner(String(head));
    if (!owner) return walk(undefined, [head]);
    return walk(owner.values.get(String(head)), rest);
  }

  /** Every visible key, innermost wins. */
  all(): Record<string, unknown> {
    const chain: Scope[] = [];
    for (let s: Scope | undefined = this; s; s = s.parent) chain.unshift(s);
    const out: Record<string, unknown> = {};
    for (const s of chain) for (const [k, v] of s.values) out[k] = v;
    return out;
  }

  child(kind: ScopeKind, name: string): Scope {
    return new Scope(kind, name, this);
  }

  /** The nearest scope of a kind in the chain. */
  find(kind: ScopeKind): Scope | undefined {
    for (let s: Scope | undefined = this; s; s = s.parent) if (s.kind === kind) return s;
    return undefined;
  }
}

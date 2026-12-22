// The proof engine's core: an LR(1) table builder with no dependencies.
//
// Why this is a proof: an LR(1) parser reads a sentence left to right and, in every state and for
// every next token, has at most one thing it can do. A grammar whose tables can be built with no
// conflict is LR(1), and every LR(1) grammar is unambiguous: each sentence has at most one parse.
// (The reverse does not hold, and deciding ambiguity for grammars in general is impossible; staying
// inside LR(1) is what makes the check possible.)
//
// Two modes. `lr1` builds the canonical LR(1) tables and is the proof of record. `lalr` merges the
// states that differ only in their lookaheads: far fewer states, and a conflict-free LALR(1) grammar
// is also LR(1), so it proves the same thing; it may refuse a few grammars that `lr1` accepts.

export interface Production {
  /** What it builds. */
  lhs: string;
  /** Its parts, in order. A symbol that is never an `lhs` is a terminal. */
  rhs: string[];
  /** Where it came from (a template id, a word), for conflict reports and readings. */
  id: string;
}

interface Conflict {
  kind: 'shift-reduce' | 'reduce-reduce';
  /** The terminal on which two actions are possible. */
  on: string;
  /** The productions involved (their ids). For shift-reduce, the first is the one being shifted into. */
  productions: string[];
  /** A shortest sequence of symbols that leads to the state. */
  path: string[];
  state: number;
}

type Action = { type: 'shift'; to: number } | { type: 'reduce'; prod: number } | { type: 'accept' };

export interface Tables {
  productions: Production[];
  terminals: string[];
  nonterminals: string[];
  /** Per state: terminal -> action. */
  action: Map<string, Action>[];
  /** Per state: nonterminal -> state. */
  goto: Map<string, number>[];
  conflicts: Conflict[];
  states: number;
  mode: 'lr1' | 'lalr';
  /** FIRST sets by nonterminal (terminals only), for the joiner classes and error messages. */
  first: Map<string, Set<string>>;
}

const END = '$end';
const START = "$start'";

const MAX_RHS = 64;

/** A set of terminals as bits. */
class Bits {
  words: Uint32Array;
  constructor(n: number) {
    this.words = new Uint32Array((n + 31) >>> 5);
  }
  static from(o: Bits): Bits {
    const b = new Bits(0);
    b.words = o.words.slice();
    return b;
  }
  add(i: number): void {
    this.words[i >>> 5] |= 1 << (i & 31);
  }
  remove(i: number): void {
    this.words[i >>> 5] &= ~(1 << (i & 31));
  }
  has(i: number): boolean {
    return (this.words[i >>> 5] & (1 << (i & 31))) !== 0;
  }
  /** Adds every bit of `o`; true when something changed. */
  union(o: Bits): boolean {
    let changed = false;
    for (let i = 0; i < this.words.length; i++) {
      const v = (this.words[i] | o.words[i]) >>> 0;
      if (v !== this.words[i]) {
        this.words[i] = v;
        changed = true;
      }
    }
    return changed;
  }
  key(): string {
    return String.fromCharCode(...new Uint16Array(this.words.buffer));
  }
  *each(n: number): Generator<number> {
    for (let i = 0; i < n; i++) if (this.has(i)) yield i;
  }
}

export function buildTables(
  start: string,
  productions: Production[],
  opts: { mode?: 'lr1' | 'lalr' } = {},
): Tables {
  const mode = opts.mode ?? 'lr1';
  const prods: Production[] = [{ lhs: START, rhs: [start], id: '$start' }, ...productions];
  for (const p of prods) if (p.rhs.length >= MAX_RHS) throw new Error(`production too long: ${p.id}`);

  // ---- symbols
  const ntNames = [...new Set(prods.map((p) => p.lhs))];
  const ntIndex = new Map(ntNames.map((n, i) => [n, i]));
  const termNames = [END];
  const termIndex = new Map<string, number>([[END, 0]]);
  for (const p of prods)
    for (const s of p.rhs)
      if (!ntIndex.has(s) && !termIndex.has(s)) {
        termIndex.set(s, termNames.length);
        termNames.push(s);
      }
  const T = termNames.length;
  // A symbol as a number: terminals 0..T-1, nonterminals T..
  const sym = (s: string): number => termIndex.get(s) ?? T + (ntIndex.get(s) as number);
  const isTerm = (s: number): boolean => s < T;
  const rhs = prods.map((p) => p.rhs.map(sym));
  const lhs = prods.map((p) => T + (ntIndex.get(p.lhs) as number));
  const byLhs = new Map<number, number[]>();
  prods.forEach((_, i) => {
    const l = byLhs.get(lhs[i]) ?? [];
    l.push(i);
    byLhs.set(lhs[i], l);
  });

  // ---- nullable and FIRST
  const N = ntNames.length;
  const nullable = new Array<boolean>(N).fill(false);
  const first = Array.from({ length: N }, () => new Bits(T));
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < prods.length; i++) {
      const a = lhs[i] - T;
      let allNullable = true;
      for (const s of rhs[i]) {
        if (isTerm(s)) {
          if (!first[a].has(s)) {
            first[a].add(s);
            changed = true;
          }
          allNullable = false;
          break;
        }
        if (first[a].union(first[s - T])) changed = true;
        if (!nullable[s - T]) {
          allNullable = false;
          break;
        }
      }
      if (allNullable && !nullable[a]) {
        nullable[a] = true;
        changed = true;
      }
    }
  }
  /** FIRST of the rest of production `p` from position `from`, followed by the lookaheads `la`. */
  const firstOfRest = (p: number, from: number, la: Bits): Bits => {
    const out = new Bits(T);
    const r = rhs[p];
    for (let i = from; i < r.length; i++) {
      const s = r[i];
      if (isTerm(s)) {
        out.add(s);
        return out;
      }
      out.union(first[s - T]);
      if (!nullable[s - T]) return out;
    }
    out.union(la);
    return out;
  };

  // ---- items: a core is production * MAX_RHS + dot; each carries its lookaheads
  type Items = Map<number, Bits>;
  const closure = (kernel: Items): Items => {
    const items: Items = new Map();
    for (const [c, la] of kernel) items.set(c, Bits.from(la));
    const work = [...items.keys()];
    while (work.length) {
      const c = work.pop() as number;
      const p = Math.floor(c / MAX_RHS);
      const d = c % MAX_RHS;
      const next = rhs[p][d];
      if (next === undefined || isTerm(next)) continue;
      const la = firstOfRest(p, d + 1, items.get(c) as Bits);
      for (const q of byLhs.get(next) ?? []) {
        const qc = q * MAX_RHS;
        const have = items.get(qc);
        if (!have) {
          items.set(qc, Bits.from(la));
          work.push(qc);
        } else if (have.union(la)) work.push(qc);
      }
    }
    return items;
  };
  const kernelKey = (k: Items): string => {
    const cores = [...k.keys()].sort((a, b) => a - b);
    return cores.map((c) => `${c}:${(k.get(c) as Bits).key()}`).join(',');
  };

  // ---- the states
  const symName = (s: number): string => (isTerm(s) ? termNames[s] : ntNames[s - T]);
  interface Built {
    trans: Map<number, number>[];
    via: ({ from: number; sym: number } | undefined)[];
    /** Per state: every item (core) with a terminal or nothing after its dot, and its lookaheads. */
    ends: (si: number) => { shifts: Map<number, number>; reduces: [number, Bits][] };
  }

  /** Canonical LR(1): states differ by their lookaheads too. Exact, and large. */
  const canonical = (): Built => {
    const kernels: Items[] = [];
    const trans: Map<number, number>[] = [];
    const via: ({ from: number; sym: number } | undefined)[] = [];
    const index = new Map<string, number>();
    const startLa = new Bits(T);
    startLa.add(0);
    const k0: Items = new Map([[0, startLa]]);
    kernels.push(k0);
    trans.push(new Map());
    via.push(undefined);
    index.set(kernelKey(k0), 0);
    for (let si = 0; si < kernels.length; si++) {
      const items = closure(kernels[si]);
      const moves = new Map<number, Items>();
      for (const [c, la] of items) {
        const next = rhs[Math.floor(c / MAX_RHS)][c % MAX_RHS];
        if (next === undefined) continue;
        const k = moves.get(next) ?? new Map();
        k.set(c + 1, Bits.from(la));
        moves.set(next, k);
      }
      for (const [sy, k] of moves) {
        const key = kernelKey(k);
        let ti = index.get(key);
        if (ti === undefined) {
          ti = kernels.length;
          kernels.push(k);
          trans.push(new Map());
          via.push({ from: si, sym: sy });
          index.set(key, ti);
        }
        trans[si].set(sy, ti);
      }
    }
    return {
      trans,
      via,
      ends: (si) => {
        const shifts = new Map<number, number>();
        const reduces: [number, Bits][] = [];
        for (const [c, la] of closure(kernels[si])) {
          const p = Math.floor(c / MAX_RHS);
          const next = rhs[p][c % MAX_RHS];
          if (next === undefined) reduces.push([p, la]);
          else if (isTerm(next) && !shifts.has(next)) shifts.set(next, p);
        }
        return { shifts, reduces };
      },
    };
  };

  /**
   * LALR(1): the states of the grammar without lookaheads (LR(0)), then the lookaheads worked out
   * for each state by letting them flow along the transitions until nothing changes. The result is
   * the canonical tables with the states that differ only in lookaheads merged.
   */
  const merged = (): Built => {
    // What a nonterminal brings into a state: every production reachable at its left edge, with
    // the lookaheads that arise on the way (`gen`) and whether the lookahead of the item that
    // called for the nonterminal passes through to it (`through`).
    const DUMMY = T;
    const bring: { prods: number[]; gen: Bits[]; through: boolean[] }[] = [];
    for (let n = 0; n < N; n++) {
      const la = new Map<number, Bits>();
      const work: number[] = [];
      const give = (q: number, bits: Bits): void => {
        const have = la.get(q);
        if (!have) {
          la.set(q, Bits.from(bits));
          work.push(q);
        } else if (have.union(bits)) work.push(q);
      };
      const seed = new Bits(T + 1);
      seed.add(DUMMY);
      for (const q of byLhs.get(T + n) ?? []) give(q, seed);
      while (work.length) {
        const q = work.pop() as number;
        const next = rhs[q][0];
        if (next === undefined || isTerm(next)) continue;
        // FIRST of what follows the nonterminal in q, then q's own lookaheads if that can be empty.
        const out = new Bits(T + 1);
        let open = true;
        for (let i = 1; i < rhs[q].length && open; i++) {
          const x = rhs[q][i];
          if (isTerm(x)) {
            out.add(x);
            open = false;
          } else {
            out.union(first[x - T]);
            open = nullable[x - T];
          }
        }
        if (open) out.union(la.get(q) as Bits);
        for (const r of byLhs.get(next) ?? []) give(r, out);
      }
      const ps = [...la.keys()];
      bring.push({
        prods: ps,
        gen: ps.map((q) => {
          const g = Bits.from(la.get(q) as Bits);
          g.remove(DUMMY);
          return g;
        }),
        through: ps.map((q) => (la.get(q) as Bits).has(DUMMY)),
      });
    }

    // The LR(0) states: a kernel is a sorted list of cores.
    const kernels: number[][] = [[0]];
    const trans: Map<number, number>[] = [new Map()];
    const via: ({ from: number; sym: number } | undefined)[] = [undefined];
    const index = new Map<string, number>([['0', 0]]);
    /** Per state: its items as [core], kernel first, and for each closure item how its lookaheads arise. */
    interface Inner {
      cores: number[];
      /** For a closure item (index >= kernel length): lookaheads that arise in the state itself. */
      gen: (Bits | undefined)[];
      /** For a closure item: the kernel items whose lookaheads flow into it. */
      from: number[][];
      /** For each item with a symbol after its dot: where it goes (state, index in that kernel). */
      to: ([number, number] | undefined)[];
    }
    const inner: Inner[] = [];
    for (let si = 0; si < kernels.length; si++) {
      const kernel = kernels[si];
      const cores = [...kernel];
      const gen: (Bits | undefined)[] = kernel.map(() => undefined);
      const from: number[][] = kernel.map(() => []);
      const at = new Map<number, number>();
      kernel.forEach((c, ki) => {
        const p = Math.floor(c / MAX_RHS);
        const d = c % MAX_RHS;
        const next = rhs[p][d];
        if (next === undefined || isTerm(next)) return;
        const rest = new Bits(T + 1);
        let open = true;
        for (let i = d + 1; i < rhs[p].length && open; i++) {
          const x = rhs[p][i];
          if (isTerm(x)) {
            rest.add(x);
            open = false;
          } else {
            rest.union(first[x - T]);
            open = nullable[x - T];
          }
        }
        const b = bring[next - T];
        b.prods.forEach((q, bi) => {
          const core = q * MAX_RHS;
          let idx = at.get(core);
          if (idx === undefined) {
            idx = cores.length;
            at.set(core, idx);
            cores.push(core);
            gen.push(new Bits(T + 1));
            from.push([]);
          }
          (gen[idx] as Bits).union(b.gen[bi]);
          if (b.through[bi]) {
            (gen[idx] as Bits).union(rest);
            if (open && !from[idx].includes(ki)) from[idx].push(ki);
          }
        });
      });
      // Transitions.
      const moves = new Map<number, number[]>();
      cores.forEach((c) => {
        const next = rhs[Math.floor(c / MAX_RHS)][c % MAX_RHS];
        if (next === undefined) return;
        const k = moves.get(next) ?? [];
        k.push(c + 1);
        moves.set(next, k);
      });
      const targets = new Map<number, { state: number; pos: Map<number, number> }>();
      for (const [sy, k] of moves) {
        k.sort((x, y) => x - y);
        const key = k.join(',');
        let ti = index.get(key);
        if (ti === undefined) {
          ti = kernels.length;
          kernels.push(k);
          trans.push(new Map());
          via.push({ from: si, sym: sy });
          index.set(key, ti);
        }
        trans[si].set(sy, ti);
        targets.set(sy, { state: ti, pos: new Map(kernels[ti].map((c, i) => [c, i])) });
      }
      const to = cores.map((c): [number, number] | undefined => {
        const next = rhs[Math.floor(c / MAX_RHS)][c % MAX_RHS];
        if (next === undefined) return undefined;
        const t = targets.get(next) as { state: number; pos: Map<number, number> };
        return [t.state, t.pos.get(c + 1) as number];
      });
      inner.push({ cores, gen, from, to });
    }

    // Lookaheads of the kernel items, to a fixed point.
    const la: Bits[][] = kernels.map((k) => k.map(() => new Bits(T + 1)));
    la[0][0].add(0);
    const itemLa = (si: number): Bits[] => {
      const { cores, gen, from } = inner[si];
      const klen = kernels[si].length;
      return cores.map((_, i) => {
        if (i < klen) return la[si][i];
        const out = Bits.from(gen[i] as Bits);
        for (const ki of from[i]) out.union(la[si][ki]);
        return out;
      });
    };
    const dirty = new Set<number>(kernels.map((_, i) => i));
    const queue = kernels.map((_, i) => i);
    while (queue.length) {
      const si = queue.shift() as number;
      dirty.delete(si);
      const all = itemLa(si);
      inner[si].to.forEach((t, i) => {
        if (!t) return;
        if (la[t[0]][t[1]].union(all[i]) && !dirty.has(t[0])) {
          dirty.add(t[0]);
          queue.push(t[0]);
        }
      });
    }
    return {
      trans,
      via,
      ends: (si) => {
        const shifts = new Map<number, number>();
        const reduces: [number, Bits][] = [];
        const all = itemLa(si);
        inner[si].cores.forEach((c, i) => {
          const p = Math.floor(c / MAX_RHS);
          const next = rhs[p][c % MAX_RHS];
          if (next === undefined) reduces.push([p, all[i]]);
          else if (isTerm(next) && !shifts.has(next)) shifts.set(next, p);
        });
        return { shifts, reduces };
      },
    };
  };

  const built = mode === 'lalr' ? merged() : canonical();

  // ---- actions, and every place where two are possible
  const pathTo = (si: number): string[] => {
    const out: string[] = [];
    for (let v = built.via[si]; v; v = built.via[v.from]) out.unshift(symName(v.sym));
    return out;
  };
  const action: Map<string, Action>[] = [];
  const goto: Map<string, number>[] = [];
  const conflicts: Conflict[] = [];
  built.trans.forEach((tr, si) => {
    const act = new Map<string, Action>();
    const go = new Map<string, number>();
    for (const [sy, to] of tr) {
      if (isTerm(sy)) act.set(termNames[sy], { type: 'shift', to });
      else go.set(ntNames[sy - T], to);
    }
    const { shifts, reduces } = built.ends(si);
    for (const [p, la] of reduces) {
      for (const t of la.each(T)) {
        const name = termNames[t];
        const have = act.get(name);
        if (!have) {
          act.set(name, p === 0 ? { type: 'accept' } : { type: 'reduce', prod: p });
          continue;
        }
        if (have.type === 'shift')
          conflicts.push({
            kind: 'shift-reduce',
            on: name,
            productions: [prods[shifts.get(t) as number].id, prods[p].id],
            path: pathTo(si),
            state: si,
          });
        else if (have.type === 'reduce' && have.prod !== p)
          conflicts.push({
            kind: 'reduce-reduce',
            on: name,
            productions: [prods[have.prod].id, prods[p].id],
            path: pathTo(si),
            state: si,
          });
      }
    }
    action.push(act);
    goto.push(go);
  });
  const stateCount = built.trans.length;

  const firstOut = new Map<string, Set<string>>();
  for (const [i, n] of ntNames.entries())
    firstOut.set(n, new Set([...first[i].each(T)].map((t) => termNames[t])));
  return {
    productions: prods,
    terminals: termNames,
    nonterminals: ntNames,
    action,
    goto,
    conflicts,
    states: stateCount,
    mode,
    first: firstOut,
  };
}

// ---------- the parser the tables drive ----------

export interface Token {
  /** The terminal it is. */
  term: string;
  /** The text as written. */
  text: string;
  /** Where it starts in the line. */
  at: number;
  /** Where it ends, when that is not the end of its text: a word that fills a slot ends where the slot does. */
  end?: number;
  /** The slot it fills, as written in the line. */
  slot?: string;
  /** What the lexer knows about it (the word's key, a number's value). */
  info?: Record<string, unknown>;
}

export interface Node {
  /** The id of the production that built it. */
  id: string;
  lhs: string;
  children: (Node | Token)[];
}

type ParseResult =
  | { ok: true; tree: Node }
  | { ok: false; at: number; got: Token | undefined; expected: string[] };

export function parse(tables: Tables, tokens: Token[]): ParseResult {
  const stack: number[] = [0];
  const nodes: (Node | Token)[] = [];
  let i = 0;
  for (;;) {
    const tok = tokens[i];
    const term = tok ? tok.term : END;
    const act = tables.action[stack[stack.length - 1]].get(term);
    if (!act)
      return {
        ok: false,
        at: tok ? tok.at : -1,
        got: tok,
        expected: [...tables.action[stack[stack.length - 1]].keys()],
      };
    if (act.type === 'shift') {
      stack.push(act.to);
      nodes.push(tok);
      i++;
    } else if (act.type === 'reduce') {
      const p = tables.productions[act.prod];
      const n = p.rhs.length;
      const children = nodes.splice(nodes.length - n, n);
      stack.length -= n;
      nodes.push({ id: p.id, lhs: p.lhs, children });
      stack.push(tables.goto[stack[stack.length - 1]].get(p.lhs) as number);
    } else return { ok: true, tree: nodes[0] as Node };
  }
}

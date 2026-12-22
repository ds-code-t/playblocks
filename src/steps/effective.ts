// A profile's effective state: every definition in force there, own or inherited, each as its parts
// and with the layer it comes from. The Workbench draws it as blocks, the inherited ones greyed and
// locked until copied; agents read the same through `profile.effective`.
import { type Category, categoryNames, typeSources } from '../element-types/index.ts';
import { kinds } from '../registry/index.ts';
import { type DefinitionLayer, layersOf, needProfile, profileDir, ROOT_PROFILE } from './profilefiles.ts';
import { foldProfiles, profileChain, showProfile, underProfile } from './profiles.ts';

/** How a definition stands to the one above it, when it does not stand alone. */
interface Stands {
  above?: true | string;
  while?: string;
}

/** One row of a profile's effective view. */
interface EffectiveEntry extends Stands {
  kind: string;
  key: string;
  /** The definition in force, as its parts, never a pointer; null when it is switched off here. */
  value: unknown;
  /** The layer it comes from: PlayBlocks, a built-in profile, default, or a profile in the chain. */
  from: string;
  /** Defined by this profile itself (else inherited: shown greyed with its source). */
  own: boolean;
  /** Every layer that defines it, most specific first (which one may start from). */
  layers: { from: string; value: unknown }[];
}

export function effectiveProfile(
  cwd: string,
  name: string,
): { profile: string; chain: string[]; entries: EffectiveEntry[]; clashes: unknown[] } {
  const want = name.trim();
  needProfile(cwd, want);
  const chain = profileChain(want, cwd);
  const me = chain.at(-1) ?? ROOT_PROFILE;
  const clashes = profileDir(cwd, want) ? showProfile(cwd, want).clashes : [];
  const entries = underProfile(cwd, want, ([first]) => {
    if (first) throw first.error;
    return [...typesHere(cwd, chain, me), ...definitionsHere(cwd, layersOf(cwd, chain), me)];
  });
  return { profile: me, chain, entries, clashes };
}

/** Every element type in force, and the ones this profile switches off. */
function typesHere(cwd: string, chain: string[], me: string): EffectiveEntry[] {
  const folded = foldProfiles(cwd, chain);
  const mine = folded.layers.at(-1)?.types;
  return [...categoryNames(), ...folded.removed].flatMap((t): EffectiveEntry[] => {
    const src = typeSources(t);
    const [top] = src;
    if (!top && !folded.removed.includes(t.toLowerCase())) return [];
    // A type of the profiles in force is named by the layer of the chain that defines it last (Pega's
    // own type shows as Pega's in Pega/Claims).
    const definer = [...folded.layers].reverse().find((l) => l.types.has(t.toLowerCase()))?.name;
    const nameOf = (f: string) => (f === 'the profile in force' && definer ? definer : layerName(f, me));
    const from = top ? nameOf(top.from) : me;
    return [
      {
        kind: 'type',
        key: t,
        value: top ? plainDef(top.def) : null,
        from,
        own: from === me && (!top || !!mine?.has(t.toLowerCase())),
        layers: src.map((x) => ({ from: nameOf(x.from), value: plainDef(x.def) })),
      },
    ];
  });
}

/** Every definition in force of the kinds PlayBlocks ships whole, and every one the profiles give. */
function definitionsHere(cwd: string, layers: DefinitionLayer[], me: string): EffectiveEntry[] {
  const out: EffectiveEntry[] = [];
  for (const kind of kinds()) {
    if (kind.program || kind.keeps) continue;
    const rows = new Map<string, EffectiveEntry>();
    for (const e of kind.entries?.(cwd) ?? []) {
      const value = kind.shipped?.(e.key) ?? { about: e.about };
      rows.set(e.key.toLowerCase(), {
        kind: kind.id,
        key: e.key,
        value,
        from: 'PlayBlocks',
        own: false,
        layers: [{ from: 'PlayBlocks', value }],
      });
    }
    for (const l of layers)
      for (const h of l.held.filter((x) => x.kind === kind.id)) {
        const { above, while: when } = h.own.parts as Stands;
        const value = h.parts ?? null;
        const had = rows.get(h.key.toLowerCase());
        rows.set(h.key.toLowerCase(), {
          kind: kind.id,
          key: h.key,
          value,
          from: l.profile,
          own: l.profile === me,
          ...(above === undefined ? {} : { above }),
          ...(when === undefined ? {} : { while: when }),
          layers: [{ from: l.profile, value }, ...(had?.layers ?? [])],
        });
      }
    out.push(...rows.values());
  }
  return out;
}

function layerName(from: string, me: string): string {
  if (from === "PlayBlocks' default profile") return 'PlayBlocks';
  if (from === "the project's default profile" || from === 'default') return ROOT_PROFILE;
  if (from.startsWith('built-in profile ')) return `builtin:${from.slice(17)}`;
  if (from === 'the profile in force') return me;
  const m = /^profile:(.+)$/.exec(from);
  return m ? m[1].split(' > ').at(-1)! : from;
}

/** A definition as plain values (what the blocks show). */
const plainDef = (c: Category): Record<string, unknown> =>
  JSON.parse(JSON.stringify(c, (k, v) => (k === 'pack' ? undefined : v)));

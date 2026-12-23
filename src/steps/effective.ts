// A profile's effective state: every definition in force there, own or inherited, each as its parts
// and with the layer it comes from. The Workbench draws it as blocks, the inherited ones greyed and
// locked until copied; agents read the same through `profile.effective`.
import { categoryNames, titled, typeSources } from '../element-types/index.ts';
import { kinds } from '../registry/index.ts';
import {
  type DefinitionLayer,
  layersOf,
  needProfile,
  profileDir,
  readWithout,
  type RefusedDefinition,
  ROOT_PROFILE,
  showProfile,
} from './profilefiles.ts';
import { profileChain, underProfile } from './profiles.ts';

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
): {
  profile: string;
  chain: string[];
  entries: EffectiveEntry[];
  clashes: unknown[];
  /** The definitions that are not in force since something is wrong with them: a run stops at them. */
  refused: RefusedDefinition[];
} {
  const want = name.trim();
  needProfile(cwd, want);
  const chain = profileChain(want, cwd);
  const me = chain.at(-1) ?? ROOT_PROFILE;
  const clashes = profileDir(cwd, want) ? showProfile(cwd, want).clashes : [];
  return underProfile(cwd, want, (refused) => {
    // One that is wrong only once it is put in force is in force no more than any other: the one above it is.
    const wrong = refused.length ? new Map(refused.map((r) => [r.own.file, r.error])) : undefined;
    const layers = wrong ? readWithout(wrong, () => layersOf(cwd, chain)) : layersOf(cwd, chain);
    return { profile: me, chain, entries: definitionsHere(cwd, layers, me), clashes, refused };
  });
}

/** The element types PlayBlocks ships, those of the built-in profiles of the branch in force too: each with its layer. */
const shippedTypes = (): { key: string; from: string; value: unknown }[] =>
  categoryNames().flatMap((key) => {
    const ours = typeSources(key).find(
      (s) => s.from.startsWith('built-in profile ') || s.from.startsWith('PlayBlocks'),
    );
    return ours ? [{ key: titled(key), from: layerName(ours.from), value: plainDef(ours.def) }] : [];
  });

/** Every definition in force of the kinds PlayBlocks ships whole, and every one the profiles give. */
function definitionsHere(cwd: string, layers: DefinitionLayer[], me: string): EffectiveEntry[] {
  const out: EffectiveEntry[] = [];
  for (const kind of kinds()) {
    if (kind.program || kind.keeps) continue;
    const rows = new Map<string, EffectiveEntry>();
    const shipped =
      kind.id === 'type'
        ? shippedTypes()
        : (kind.entries?.(cwd) ?? []).map(({ key, about }) => ({
            key,
            from: 'PlayBlocks',
            value: kind.shipped?.(key) ?? { about },
          }));
    for (const { key, from, value } of shipped)
      rows.set(key.toLowerCase(), {
        kind: kind.id,
        key,
        value,
        from,
        own: false,
        layers: [{ from, value }],
      });
    for (const l of layers)
      for (const h of [...l.included, ...l.held].filter((x) => x.kind === kind.id)) {
        const { above, while: when } = h.own.parts as Stands;
        const value = h.parts ? plainDef(h.parts) : null;
        const had = rows.get(h.key.toLowerCase());
        // One a profile includes is the one's that writes it.
        const from = h.through?.at(-1) ?? l.profile;
        rows.set(h.key.toLowerCase(), {
          kind: kind.id,
          // A type a profile includes is known by its name in lowercase.
          key: h.through ? titled(h.key) : h.key,
          value,
          from,
          own: from === me,
          ...(above === undefined ? {} : { above }),
          ...(when === undefined ? {} : { while: when }),
          layers: [{ from, value }, ...(had?.layers ?? [])],
        });
      }
    out.push(...rows.values());
  }
  return out;
}

/** A source of the element types PlayBlocks ships, as a layer: its default profile, or a built-in one. */
const layerName = (from: string): string =>
  from.startsWith('built-in profile ') ? `builtin:${from.slice(17)}` : 'PlayBlocks';

/** A definition as plain values (what the blocks show). */
const plainDef = (parts: object): Record<string, unknown> =>
  JSON.parse(JSON.stringify(parts, (k, v) => (k === 'pack' ? undefined : v)));

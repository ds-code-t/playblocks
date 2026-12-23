// The code of a definition. A definition's file is read, never run, so a part that is code is its text
// everywhere (the Workbench, an agent, `check`). A run imports the file for it, once, when a step needs
// the part; until then, and in every tool, the code is there and cannot be called.
import { pathToFileURL } from 'node:url';
import type { CodeFrom } from '../data/index.ts';
import { type CodeText, type Definition, holdsCode, isCode, later, PbError } from '../registry/index.ts';
import type { HeldDefinition } from './profilefiles.ts';

/** The definitions whose files this process has imported, by file. */
const imported = new Map<string, Definition>();

/** The definition whose file writes a part: this one, or the one it starts from. */
const writes = (h: HeldDefinition, part: string): HeldDefinition =>
  h.own.parts[part] === undefined && h.base ? writes(h.base, part) : h;

/** The pieces of code in a value, at any depth. */
const codeIn = (v: unknown): CodeText[] =>
  isCode(v) ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(codeIn) : [];

/** Each piece of code a definition holds where it is in force, with the file that writes it: its own, or the one of a definition it starts from. */
export const codeOf = (h: HeldDefinition): CodeFrom[] =>
  Object.entries(h.parts ?? {}).flatMap(([part, v]) =>
    codeIn(v).flatMap((code) => {
      let at: HeldDefinition | undefined = h;
      while (at && !codeIn(at.own.parts[part]).some((c) => c.code === code.code)) at = at.base;
      return at ? [{ code, path: at.own.path, file: at.own.file }] : [];
    }),
  );

/** Whether a part of a definition is code this process has not imported. */
function isCodeUnread(h: HeldDefinition, part: string): boolean {
  const { own } = writes(h, part);
  return holdsCode(own.parts[part]) && !imported.has(own.path);
}

/** The parts of a definition that are code this process has not imported. */
export const codeUnread = (h: HeldDefinition): string[] =>
  Object.keys(h.parts ?? {}).filter((part) => isCodeUnread(h, part));

/** Import the files that write the code of the definitions given, which a step needs. */
export async function importCode(held: HeldDefinition[]): Promise<void> {
  for (const { own } of held.flatMap((h) => codeUnread(h).map((part) => writes(h, part)))) {
    if (imported.has(own.path)) continue;
    const mod = (await later(() => import(pathToFileURL(own.path).href)).catch((e: unknown) => {
      throw new PbError('E_CONFIG', `${own.file} cannot be run: ${(e as Error)?.message ?? String(e)}`, {
        possibleCause:
          'this may be because what the file imports is not there, or because it fails as it is read: the code of each definition in force is imported with the first line a run reads',
      });
    })) as { default?: Definition };
    // A project compiled to CommonJS gives its default export one level further in.
    const def = (mod.default as { default?: Definition } | undefined)?.default ?? mod.default;
    if (!def?.parts) throw new PbError('E_CONFIG', `${own.file} exports no definition`);
    imported.set(own.path, def);
  }
}

/** A part of a definition as a run has it: its code as functions, or ones that say where they run. */
export function withCode(h: HeldDefinition, part: string): unknown {
  const said = h.parts?.[part];
  const { own } = writes(h, part);
  if (!holdsCode(said) || !holdsCode(own.parts[part])) return said;
  const ran = imported.get(own.path);
  if (ran) return ran.parts[part];
  const notHere = () => {
    throw onlyInATest(h, 'what', 'means');
  };
  const closed = (v: unknown): unknown =>
    isCode(v)
      ? notHere
      : Array.isArray(v)
        ? v.map(closed)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, closed(x)]))
          : v;
  return closed(said);
}

const onlyInATest = (h: HeldDefinition, what: string, does: string): PbError =>
  new PbError(
    'E_STATE',
    `${[what, `"${h.key}"`, does].filter(Boolean).join(' ')} is code (${h.own.file}), and it runs only in a test`,
    {
      possibleCause:
        'this may be because it is asked for outside a test run: a tool reads the code of a project and never runs it',
    },
  );

const WAITS = Symbol('waits for its code');
/** Whether a value holds code of a definition that this process has not imported, at any depth. */
export const waitsForCode = (v: unknown): boolean =>
  typeof v === 'function'
    ? !!(v as { [WAITS]?: () => boolean })[WAITS]?.()
    : !!v && typeof v === 'object' && Object.values(v).some(waitsForCode);

/**
 * A part of a definition whose code is asked for each time it is called: a function (or a map of them)
 * that is there from the start, does its work once the file is imported, and says why it cannot before.
 */
export function liveCode(h: HeldDefinition, part: string): unknown {
  const said = h.parts?.[part];
  const { own } = writes(h, part);
  const live = (v: unknown, path: string[]): unknown => {
    if (isCode(v)) {
      const call = (...args: unknown[]) => {
        const ran = imported.get(own.path);
        if (!ran) throw onlyInATest(h, `the \`${part}\` of`, '');
        const at = path.reduce<unknown>((x, k) => (x as Record<string, unknown>)?.[k], ran.parts[part]);
        return typeof at === 'function' ? at(...args) : at;
      };
      return Object.assign(call, { [WAITS]: () => !imported.has(own.path) });
    }
    if (Array.isArray(v)) return v.map((x, i) => live(x, [...path, String(i)]));
    return v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, live(x, [...path, k])]))
      : v;
  };
  return live(said, []);
}

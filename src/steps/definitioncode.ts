// The code of a definition. A definition's file is read, never run, so a part that is code is its text
// everywhere (the Workbench, an agent, `check`). A run imports the file for it, once, when a step needs
// the part; until then, and in every tool, the code is there and cannot be called.
import { pathToFileURL } from 'node:url';
import { type Definition, holdsCode, isCode, later, PbError } from '../registry/index.ts';
import type { HeldDefinition } from './profilefiles.ts';

/** The definitions whose files this process has imported, by file. */
const imported = new Map<string, Definition>();

/** The definition whose file writes a part: this one, or the one it starts from. */
const writes = (h: HeldDefinition, part: string): HeldDefinition =>
  h.own.parts[part] === undefined && h.base ? writes(h.base, part) : h;

/** Whether a part of a definition is code this process has not imported. */
export function isCodeUnread(h: HeldDefinition, part: string): boolean {
  const { own } = writes(h, part);
  return holdsCode(own.parts[part]) && !imported.has(own.path);
}

/** Import the files that write a part of the definitions given, whose code a step needs. */
export async function importCode(held: HeldDefinition[], part: string): Promise<void> {
  for (const { own } of held.map((h) => writes(h, part))) {
    if (imported.has(own.path)) continue;
    const mod = (await later(() => import(pathToFileURL(own.path).href))) as { default?: Definition };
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
    throw new PbError('E_STATE', `what "${h.key}" means is code (${own.file}), and it runs only in a test`, {
      possibleCause:
        'this may be because the step runs outside a test run: a tool reads the code of a project and never runs it',
    });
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

// The master block (Dan, voice, 2026-12-04 16:10 to 16:22, locked): PlayBlocks' global settings
// are one block, saved as a flow in `pb_settings/master.ts` at the project root. Its header holds
// the settings as plain values; its body runs at the start of every test, inside the master block,
// for what depends on something (a value on Windows only: an ordinary condition reading $INITIATOR),
// hooks and triggers. Every test and flow runs as if nested inside it, so its settings, hooks and
// triggers cascade like any parent block's. `playblocks.settings.yaml`, `byOs` and `byDriver` are
// gone; nothing PlayBlocks reads as a setting lives outside this block or a block's own settings.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getTestScope, getWorkerScope, runInScope, type Scope, useMasterScope } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { blockCall, literal, sourceOf } from '../data/index.ts';

export const MASTER_DIR = 'pb_settings';
export const MASTER_FILE = `${MASTER_DIR}/master.ts`;
/** The name the master block's scope carries (and the source a setting from its body shows). */
export const MASTER_NAME = 'master block';

const MASTER = Symbol.for('playblocks.master');

/** What the body is given: the system it runs on. */
export interface MasterBodyInput {
  system: { os: 'windows' | 'mac' | 'linux' };
}

export interface MasterBlock {
  readonly header: Record<string, unknown>;
  readonly body?: (input: MasterBodyInput) => unknown;
  readonly [MASTER]: true;
}

/**
 * The master block, as `pb_settings/master.ts` writes it:
 *   export default master({ phrasePause: 50 }, async ({ system }) => { ... });
 * The header holds plain values (numbers, text, true or false, lists and maps of them), so the
 * Workbench reads and edits it without running it; the body is ordinary code.
 */
export function master(
  header: Record<string, unknown> = {},
  body?: (input: MasterBodyInput) => unknown,
): MasterBlock {
  return { header, ...(body ? { body } : {}), [MASTER]: true } as MasterBlock;
}

export function masterPath(root: string): string {
  return join(root, MASTER_FILE);
}

/** The `master(...)` call that the file exports by default. */
function masterCall(text: string, file: string) {
  return blockCall(text, file, 'master');
}

let headerCache:
  | { file: string; mtime: number; size: number; header: Record<string, unknown>; body: boolean }
  | undefined;

/** The master block's header (its settings) and whether it has a body; {} without the file. */
export function readMaster(root: string): { header: Record<string, unknown>; body: boolean; file?: string } {
  const file = masterPath(root);
  if (!existsSync(file)) return { header: {}, body: false };
  // Time and size: a quick second write on Windows can keep the same time.
  const { mtimeMs: mtime, size } = statSync(file);
  if (headerCache?.file === file && headerCache.mtime === mtime && headerCache.size === size)
    return { header: headerCache.header, body: headerCache.body, file };
  const { args } = masterCall(readFileSync(file, 'utf8'), MASTER_FILE);
  const header = args[0] ? (literal(args[0], MASTER_FILE) as Record<string, unknown>) : {};
  if (header === null || typeof header !== 'object' || Array.isArray(header))
    throw new PbError('E_CONFIG', `${MASTER_FILE}: the header is a map of settings`);
  headerCache = { file, mtime, size, header, body: args.length > 1 };
  return { header, body: args.length > 1, file };
}

export { sourceOf };

const TEMPLATE = (
  header: string,
) => `// The master block: PlayBlocks' global settings. Every test and flow runs as if nested inside it.
// The header holds the settings as plain values; the Workbench shows this file as the block around
// everything. A body, as a second argument, runs at the start of every test, for what depends on
// something: async ({ system }) => { if (system.os === 'windows') settings({ phrasePause: 100 }); }
import { master } from 'playblocks';

export default master(${header});
`;

/** Write the master block's header, keeping the rest of the file (its body and comments) as it is. */
export function writeMasterHeader(root: string, header: Record<string, unknown>): string {
  const file = masterPath(root);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, TEMPLATE(sourceOf(header)));
  } else {
    const text = readFileSync(file, 'utf8');
    const { args } = masterCall(text, MASTER_FILE);
    const at = args[0];
    const next =
      at && at.start != null && at.end != null
        ? text.slice(0, at.start) + sourceOf(header) + text.slice(at.end)
        : text.replace(/master\(\s*\)/, `master(${sourceOf(header)})`);
    writeFileSync(file, next);
  }
  headerCache = undefined;
  return MASTER_FILE;
}

// ---------- at run time: the master block around every test ----------

const masterScopes = new WeakMap<object, Scope>();

/**
 * Each test's master block scope: a parent of the test's own, under the worker's. What the body
 * sets there (settings, hooks, saved values) every step of the test inherits, as from any parent.
 */
useMasterScope((info) => {
  let s = masterScopes.get(info);
  if (!s) {
    s = getWorkerScope().child('step', MASTER_NAME);
    masterScopes.set(info, s);
  }
  return s;
});

let bodyCache: { file: string; mtime: number; block?: MasterBlock } | undefined;

/** The master block's body, run inside the test's master block scope (before the test's steps). */
export async function runMasterBody(info: object, root = process.cwd()): Promise<void> {
  const m = readMaster(root);
  if (!m.body || !m.file) return;
  const mtime = statSync(m.file).mtimeMs;
  if (bodyCache?.file !== m.file || bodyCache.mtime !== mtime) {
    const mod = (await import(`${pathToFileURL(m.file).href}?v=${mtime}`)) as { default?: MasterBlock };
    bodyCache = { file: m.file, mtime, block: mod.default };
  }
  const body = bodyCache.block?.body;
  if (!body) return;
  getTestScope(info as never);
  const scope = masterScopes.get(info);
  if (!scope) return;
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  await runInScope(scope, () => body({ system: { os } }));
}

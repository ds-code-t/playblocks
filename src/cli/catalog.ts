// Lazy catalog of modules that contribute operations. Listing an op loads only
// the module that owns it; `playblocks ops` loads them all (definitions are light,
// heavy dependencies are imported inside handlers).
import { type OpDef, Registry } from '../registry/index.ts';

type Loader = () => Promise<{ ops: OpDef[] }>;

export const MODULE_LOADERS: Record<string, Loader> = {
  cli: () => import('./ops.ts'),
  config: () => import('../config/index.ts'),
  template: () => import('../template/index.ts'),
  'record-tools': () => import('../record-tools/index.ts'),
  calls: () => import('../calls/index.ts'),
  describe: () => import('../describe/index.ts'),
  snapshot: () => import('../snapshot/index.ts'),
};

/** First op-name segment -> owning module. */
export const PREFIX_OWNER: Record<string, string> = {
  ops: 'cli',
  run: 'cli',
  doctor: 'cli',
  config: 'config',
  test: 'config',
  resolve: 'template',
  records: 'record-tools',
  calls: 'calls',
  call: 'calls',
  describe: 'describe',
  snapshot: 'snapshot',
};

export async function loadRegistry(opWords?: string[]): Promise<Registry> {
  const reg = new Registry();
  const owner = opWords?.length ? PREFIX_OWNER[opWords[0]] : undefined;
  const keys = owner ? [...new Set(['cli', owner])] : Object.keys(MODULE_LOADERS);
  for (const k of keys) reg.add(...(await MODULE_LOADERS[k]()).ops);
  return reg;
}

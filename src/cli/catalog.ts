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
  agent: () => import('../agent/index.ts'),
  mcp: () => import('../mcp/index.ts'),
  dashboard: () => import('../dashboard/index.ts'),
  workbench: () => import('../workbench/index.ts'),
  steps: () => import('../steps/index.ts'),
  sandbox: () => import('../sandbox/index.ts'),
};

/** First op-name segment -> owning module. */
export const PREFIX_OWNER: Record<string, string> = {
  ops: 'cli',
  run: 'cli',
  doctor: 'cli',
  agents: 'cli',
  config: 'config',
  machine: 'config',
  services: 'dashboard',
  triage: 'dashboard',
  init: 'cli',
  test: 'config',
  suite: 'config',
  projects: 'config',
  resolve: 'template',
  keys: 'template',
  template: 'template',
  data: 'template',
  check: 'workbench',
  bookmark: 'workbench',
  runs: 'workbench',
  flows: 'workbench',
  pause: 'workbench',
  make: 'workbench',
  frozen: 'workbench',
  reserved: 'workbench',
  fields: 'workbench',
  prefs: 'workbench',
  records: 'record-tools',
  library: 'record-tools',
  calls: 'calls',
  call: 'calls',
  describe: 'describe',
  snapshot: 'snapshot',
  select: 'snapshot',
  session: 'agent',
  open: 'agent',
  snap: 'agent',
  find: 'agent',
  act: 'agent',
  reveal: 'agent',
  wait: 'agent',
  screenshot: 'agent',
  eval: 'agent',
  cdp: 'agent',
  vitals: 'agent',
  audit: 'agent',
  network: 'agent',
  logs: 'agent',
  host: 'agent',
  step: 'agent',
  page: 'agent',
  mcp: 'mcp',
  dashboard: 'dashboard',
  xref: 'dashboard',
  overlap: 'dashboard',
  workbench: 'workbench',
  parse: 'steps',
  phrases: 'steps',
  settings: 'steps',
  categories: 'steps',
  screen: 'steps',
  capture: 'agent',
  watch: 'agent',
  sandbox: 'sandbox',
  diagnose: 'agent',
  spec: 'workbench',
  blocks: 'workbench',
  code: 'workbench',
  overlay: 'workbench',
  chat: 'workbench',
  ask: 'workbench',
  guide: 'workbench',
  palette: 'workbench',
  wb: 'workbench',
  events: 'workbench',
  point: 'workbench',
  demo: 'workbench',
  control: 'workbench',
  record: 'workbench',
};

export async function loadRegistry(opWords?: string[]): Promise<Registry> {
  const reg = new Registry();
  const first = opWords?.[0];
  // Listing and generic run need every module; other ops load only their owner.
  const owner = first && first !== 'ops' && first !== 'run' ? PREFIX_OWNER[first] : undefined;
  const keys = owner ? [...new Set(['cli', owner])] : Object.keys(MODULE_LOADERS);
  for (const k of keys) reg.add(...(await MODULE_LOADERS[k]()).ops);
  return reg;
}

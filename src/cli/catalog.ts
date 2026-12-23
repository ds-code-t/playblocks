// Lazy catalog of modules that contribute operations. Listing an op loads only
// the module that owns it; `playblocks ops` loads them all (definitions are light,
// heavy dependencies are imported inside handlers).
import { type OpDef, Registry } from '../registry/index.ts';

type Loader = () => Promise<OpDef[]>;

/**
 * A module whose operations read a description in words (a query, a search) or a template reads it with
 * what the project defines (its grammar, its functions, its users), which the steps module puts together
 * and hands in as it loads.
 */
const withGrammar =
  (load: Loader): Loader =>
  async () => {
    await import('../steps/index.ts');
    return load();
  };

/** A saved snapshot may be named by a pointer into a run's record, which the record tools read. */
const withRecords =
  (load: Loader): Loader =>
  async () => {
    await import('../record-tools/index.ts');
    return load();
  };

export const MODULE_LOADERS: Record<string, Loader> = {
  cli: async () => (await import('./ops.ts')).ops,
  config: async () => (await import('../config/index.ts')).ops,
  template: withGrammar(async () => (await import('../template/index.ts')).ops),
  'record-tools': async () => (await import('../record-tools/index.ts')).ops,
  calls: async () => (await import('../calls/index.ts')).ops,
  snapshot: withGrammar(withRecords(async () => (await import('../snapshot/index.ts')).ops)),
  agent: async () => (await import('../agent/index.ts')).ops,
  mcp: async () => (await import('../mcp/index.ts')).ops,
  dashboard: withGrammar(async () => (await import('../dashboard/index.ts')).ops),
  workbench: async () => (await import('../workbench/index.ts')).ops,
  steps: async () => (await import('../steps/index.ts')).ops,
  sandbox: async () => (await import('../sandbox/index.ts')).ops,
  search: withGrammar(async () => (await import('../search/index.ts')).ops),
  remote: async () => (await import('../remote/index.ts')).ops,
  backbone: async () => (await import('../backbone/index.ts')).ops,
};

/** First op-name segment -> owning module. */
export const PREFIX_OWNER: Record<string, string | string[]> = {
  ops: 'cli',
  batch: 'cli',
  run: 'cli',
  doctor: 'cli',
  agents: 'cli',
  config: 'config',
  machine: ['config', 'remote'],
  machines: 'steps',
  desktop: 'steps',
  clip: 'steps',
  services: 'dashboard',
  triage: 'dashboard',
  init: 'cli',
  coverage: 'cli',
  test: 'config',
  suite: 'config',
  projects: 'config',
  pwconfig: 'config',
  resolve: 'template',
  keys: 'template',
  delta: 'template',
  payload: 'template',
  template: 'template',
  data: 'template',
  check: 'workbench',
  bookmark: 'workbench',
  runs: ['workbench', 'record-tools'],
  flows: 'workbench',
  pause: 'workbench',
  make: 'workbench',
  frozen: 'workbench',
  frames: 'workbench',
  reserved: 'workbench',
  fields: 'workbench',
  launch: 'workbench',
  records: 'record-tools',
  trial: 'record-tools',
  library: 'record-tools',
  calls: 'calls',
  call: 'calls',
  snapshot: 'snapshot',
  select: 'snapshot',
  session: 'agent',
  open: 'agent',
  snap: 'agent',
  find: 'agent',
  act: 'agent',
  reveal: 'agent',
  evidence: 'agent',
  resize: 'agent',
  device: 'agent',
  variants: 'agent',
  wait: 'agent',
  screenshot: 'agent',
  eval: 'agent',
  cdp: 'agent',
  net: 'agent',
  perf: 'agent',
  emulate: 'agent',
  styles: 'agent',
  listeners: 'agent',
  ax: 'agent',
  logpoint: 'agent',
  mem: 'agent',
  view: 'agent',
  attention: 'agent',
  dialog: 'agent',
  state: 'agent',
  vitals: 'agent',
  audit: 'agent',
  network: 'agent',
  logs: 'agent',
  host: 'agent',
  step: 'agent',
  glance: 'agent',
  page: 'agent',
  mcp: 'mcp',
  dashboard: 'dashboard',
  admin: 'dashboard',
  search: ['search', 'record-tools'],
  analyze: 'search',
  log: 'record-tools',
  export: 'record-tools',
  shots: ['record-tools', 'dashboard'],
  signals: 'record-tools',
  failures: 'record-tools',
  visual: 'record-tools',
  index: 'record-tools',
  xref: 'dashboard',
  entities: 'dashboard',
  overlap: 'dashboard',
  workbench: 'workbench',
  project: 'workbench',
  defs: 'workbench',
  trail: 'workbench',
  valuetypes: 'workbench',
  parse: 'steps',
  phrases: 'steps',
  hints: 'steps',
  settings: 'steps',
  profile: 'steps',
  upgrade: 'steps',
  report: 'steps',
  categories: 'steps',
  targets: 'steps',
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
  query: 'workbench',
  palette: 'workbench',
  wb: 'workbench',
  tutorial: 'workbench',
  gallery: 'workbench',
  sentence: 'workbench',
  scratch: 'workbench',
  types: 'workbench',
  events: 'workbench',
  point: 'workbench',
  demo: 'workbench',
  control: 'workbench',
  record: 'workbench',
  grammar: ['backbone'],
};

export async function loadRegistry(opWords?: string[]): Promise<Registry> {
  const reg = new Registry();
  const first = opWords?.[0];
  // Listing and generic run need every module; other ops load only their owner.
  const owner = first && first !== 'ops' && first !== 'run' ? PREFIX_OWNER[first] : undefined;
  const keys = owner
    ? [...new Set(['cli', ...(Array.isArray(owner) ? owner : [owner])])]
    : Object.keys(MODULE_LOADERS);
  for (const k of keys) reg.add(...(await MODULE_LOADERS[k]()));
  return reg;
}

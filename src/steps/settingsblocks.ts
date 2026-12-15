// Settings blocks of a project's own. A project defines a
// settings block for any service it uses (its own reporting tool, say) as plain data in
// pb_settings/blocks/<key>.yaml: fields with a type, a description, a default, and whether a field is
// secret. Values are ordinary inherited settings (`services: { <key>: { ... } }`) set on the master
// block or any block below; a secret field is never written in a file: it comes from the environment
// variable its definition names, and is masked everywhere. The project's own reporter or hook code
// reads the merged values with serviceSettings('<key>'). The ReportPortal block is one such block,
// shipped with PlayBlocks (its definition is built in; its values keep their own key, reportPortal).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { lazyModule, PbError } from '../registry/index.ts';
import { addSecret } from '../template/index.ts';
import { currentSettings, onCheckServices } from './settings.ts';

// Loaded on first use only: importing PlayBlocks never loads yaml.
const YAML = lazyModule<typeof import('yaml')>('yaml');

export interface SettingsField {
  type: 'text' | 'number' | 'boolean' | string[];
  help?: string;
  default?: unknown;
  /** Secret: read only from the environment variable `env`, masked everywhere. */
  secret?: boolean;
  env?: string;
}

export interface SettingsBlockDef {
  key: string;
  name: string;
  help?: string;
  /** How its values are set. */
  example?: string;
  fields: Record<string, SettingsField>;
  builtIn?: boolean;
}

export const SETTINGS_BLOCKS_DIR = join('pb_settings', 'blocks');

/** The ReportPortal block, as a definition like any other. */
export const REPORTPORTAL_BLOCK: SettingsBlockDef = {
  key: 'reportPortal',
  name: 'ReportPortal',
  builtIn: true,
  help: 'Results to a ReportPortal server through its own Playwright agent: pictures as ordinary attachments and a link back to the run in the dashboard. Its values are the setting reportPortal.',
  example: "reportPortal: { endpoint: 'https://rp.example.com/api/v1', project: 'shop', launch: 'nightly' }",
  fields: {
    endpoint: { type: 'text', help: 'The server, for example https://rp.example.com/api/v1' },
    project: { type: 'text', help: 'The ReportPortal project' },
    launch: { type: 'text', help: 'The launch name' },
    apiKey: {
      type: 'text',
      secret: true,
      env: 'RP_API_KEY',
      help: 'The API key (from the environment only)',
    },
  },
};

const envName = (key: string, field: string) =>
  `PLAYBLOCKS_${key}_${field}`
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .replace(/\W+/g, '_')
    .toUpperCase();

/** Every settings block the project defines, and the built-in ones. */
export function settingsBlocks(cwd = process.cwd()): SettingsBlockDef[] {
  const out: SettingsBlockDef[] = [REPORTPORTAL_BLOCK];
  const dir = join(cwd, SETTINGS_BLOCKS_DIR);
  for (const f of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!/\.(ya?ml|json)$/.test(f)) continue;
    const raw = readFileSync(join(dir, f), 'utf8');
    let d: Partial<SettingsBlockDef>;
    try {
      d = (f.endsWith('.json') ? JSON.parse(raw) : YAML.parse(raw)) as Partial<SettingsBlockDef>;
    } catch (e) {
      throw new PbError('E_CONFIG', `${join(SETTINGS_BLOCKS_DIR, f)}: ${(e as Error).message}`);
    }
    const key = d.key ?? f.replace(/\.(ya?ml|json)$/, '');
    if (!d.fields || typeof d.fields !== 'object')
      throw new PbError(
        'E_CONFIG',
        `${join(SETTINGS_BLOCKS_DIR, f)} needs fields: { <name>: { type, help, default } }`,
      );
    for (const [n, fd] of Object.entries(d.fields)) if (fd.secret) fd.env ??= envName(key, n);
    out.push({
      key,
      name: d.name ?? key,
      ...(d.help ? { help: d.help } : {}),
      ...(d.example ? { example: d.example } : {}),
      fields: d.fields,
    });
  }
  return out;
}

/** Define one of the project's own settings blocks: pb_settings/blocks/<key>.yaml, read back at once. */
export function writeSettingsBlock(
  cwd: string,
  key: string,
  def: { name?: string; help?: string; example?: string; fields: Record<string, SettingsField> },
): string {
  if (!/^[A-Za-z][\w-]*$/.test(key))
    throw new PbError(
      'E_INPUT',
      `not a settings block key: ${key} (letters, digits, dashes and underscores)`,
    );
  if (!def.fields || typeof def.fields !== 'object' || Array.isArray(def.fields))
    throw new PbError('E_INPUT', 'a settings block needs fields: { <name>: { type, help, default } }');
  if (key === REPORTPORTAL_BLOCK.key)
    throw new PbError('E_INPUT', `${key} is shipped with PlayBlocks; give the project's block its own key`);
  const dir = join(cwd, SETTINGS_BLOCKS_DIR);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${key}.yaml`);
  writeFileSync(file, YAML.stringify({ key, ...def }));
  settingsBlocks(cwd);
  return join(SETTINGS_BLOCKS_DIR, `${key}.yaml`).split(sep).join('/');
}

/** A secret field written as a value is refused: secrets live only in the environment. */
export function checkServices(v: unknown, where: string, cwd = process.cwd()): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError(
      'E_INPUT',
      `setting "services" in ${where} is a map: { <block key>: { <field>: value } }`,
    );
  let defs: SettingsBlockDef[] = [];
  try {
    defs = settingsBlocks(cwd);
  } catch {}
  for (const [k, vals] of Object.entries(v as Record<string, unknown>)) {
    if (vals === null || typeof vals !== 'object' || Array.isArray(vals))
      throw new PbError('E_INPUT', `services.${k} in ${where} is a map of fields`);
    const def = defs.find((d) => d.key === k);
    for (const f of Object.keys(vals as object))
      if (def?.fields[f]?.secret)
        throw new PbError('E_INPUT', `services.${k}.${f} is secret: it is never written in a file`, {
          possibleCause: `this may be because the environment variable ${def.fields[f].env} is not set`,
        });
  }
}

/** A settings block's values here: defaults, then the inherited settings, then secrets from the environment. */
export function serviceSettings(key: string, cwd = process.cwd()): Record<string, unknown> {
  const def = settingsBlocks(cwd).find((d) => d.key === key);
  if (!def)
    throw new PbError('E_NOT_FOUND', `no settings block "${key}"`, {
      possibleCause: `the settings block may not be defined yet (in ${join(SETTINGS_BLOCKS_DIR, `${key}.yaml`)})`,
    });
  const out: Record<string, unknown> = {};
  for (const [n, f] of Object.entries(def.fields))
    if (f.default !== undefined && !f.secret) out[n] = f.default;
  let set: Record<string, unknown> = {};
  try {
    set = currentSettings().services?.[key] ?? {};
  } catch {}
  Object.assign(out, set);
  for (const [n, f] of Object.entries(def.fields)) {
    if (!f.secret) continue;
    const v = process.env[f.env ?? envName(key, n)];
    if (v) {
      addSecret(v);
      out[n] = v;
    }
  }
  return out;
}

onCheckServices((v, where) => checkServices(v, where));

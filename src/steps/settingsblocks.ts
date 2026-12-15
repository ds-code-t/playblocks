// Services of a project's own. What a service is (its own reporting tool, say) is defined in a
// profile, as an entry of its services: fields with a type, a description, a default, and whether a
// field is secret (and, for a health check, its address and calls). The root profile defines the
// project's own; a named profile's are in force where it is. Values are ordinary inherited settings
// (`serviceValues: { <key>: { ... } }`) set on the root profile or any block below; a secret field
// is never written in a file: it comes from the environment variable its definition names, and is
// masked everywhere. The project's own reporter or hook code reads the merged values with
// serviceSettings('<key>'). The ReportPortal block is one such service, shipped with PlayBlocks (its
// definition is built in; its values keep their own key, reportPortal).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readBlockFile, writeBlockFile } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { addSecret } from '../template/index.ts';
import { currentSettings, onCheckServices } from './settings.ts';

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
  /** The profile that defines it (default: the root profile) and its file; none for a built-in one. */
  profile?: string;
  file?: string;
}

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

/** Every profile folder with a settings block: the root profile (default) and each named one, nested as Pega/Claims. */
function profilesWithBlocks(cwd: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, at: string[]) => {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    for (const n of names) {
      if (n.startsWith('.') || n === 'node_modules') continue;
      const full = join(dir, n);
      try {
        if (!statSync(full).isDirectory()) continue;
      } catch {
        continue;
      }
      if (existsSync(join(full, 'profile.ts'))) out.push([...at, n].join('/'));
      if (at.length < 6) walk(full, [...at, n]);
    }
  };
  walk(join(cwd, 'profiles'), []);
  return out;
}

const fileOf = (profile: string) => `profiles/${profile}/profile.ts`;

/**
 * Every service with fields that the profiles define (only those named, or every profile), and the
 * built-in ones. A service is defined once: a key two profiles define is the innermost one's.
 */
export function settingsBlocks(cwd = process.cwd(), profiles?: string[]): SettingsBlockDef[] {
  const out: SettingsBlockDef[] = [REPORTPORTAL_BLOCK];
  for (const profile of profiles ?? profilesWithBlocks(cwd)) {
    const file = fileOf(profile);
    const h = readBlockFile(
      join(cwd, 'profiles', ...profile.split('/'), 'profile.ts'),
      'profile',
      file,
    )?.header;
    const services = (h?.services ?? {}) as Record<string, Partial<SettingsBlockDef>>;
    if (typeof services !== 'object' || Array.isArray(services))
      throw new PbError('E_CONFIG', `${file}: services is a map of services by key`);
    for (const [key, d] of Object.entries(services)) {
      if (!d || typeof d !== 'object' || d.fields === undefined) continue;
      if (typeof d.fields !== 'object' || Array.isArray(d.fields))
        throw new PbError(
          'E_CONFIG',
          `${file}: services.${key}.fields is { <name>: { type, help, default } }`,
        );
      const fields = structuredClone(d.fields) as Record<string, SettingsField>;
      for (const [n, fd] of Object.entries(fields)) if (fd.secret) fd.env ??= envName(key, n);
      const def: SettingsBlockDef = {
        key,
        name: d.name ?? key,
        ...(d.help ? { help: d.help } : {}),
        ...(d.example ? { example: d.example } : {}),
        fields,
        profile,
        file,
      };
      const had = out.findIndex((x) => x.key === key);
      if (had > 0) out[had] = def;
      else if (had < 0) out.push(def);
    }
  }
  return out;
}

/** Define a service in a profile (the root profile, default, unless named): an entry of its services, written back at once. */
export function writeSettingsBlock(
  cwd: string,
  key: string,
  def: { name?: string; help?: string; example?: string; fields: Record<string, SettingsField> },
  profile = 'default',
): string {
  if (!/^[A-Za-z][\w-]*$/.test(key))
    throw new PbError('E_INPUT', `not a service key: ${key} (letters, digits, dashes and underscores)`);
  if (!def.fields || typeof def.fields !== 'object' || Array.isArray(def.fields))
    throw new PbError('E_INPUT', 'a service needs fields: { <name>: { type, help, default } }');
  if (key === REPORTPORTAL_BLOCK.key)
    throw new PbError('E_INPUT', `${key} is shipped with PlayBlocks; give the project's service its own key`);
  const file = fileOf(profile);
  const full = join(cwd, 'profiles', ...profile.split('/'), 'profile.ts');
  const header = { ...(readBlockFile(full, 'profile', file)?.header ?? {}) };
  header.services = { ...((header.services ?? {}) as Record<string, unknown>), [key]: def };
  writeBlockFile(full, 'profile', header, '', file);
  settingsBlocks(cwd);
  return file;
}

/** Add a secret-field definition to a profile (the root profile, default, unless named): its secretFields list. */
export function writeSecretField(cwd: string, d: Record<string, unknown>, profile = 'default'): string {
  const keys = ['type', 'autocomplete', 'words', 'attribute', 'about', 'example'];
  if (!d || typeof d !== 'object' || Array.isArray(d) || !Object.keys(d).length)
    throw new PbError(
      'E_INPUT',
      'a secret field is { type, autocomplete, words, attribute, about, example }',
    );
  for (const k of Object.keys(d))
    if (!keys.includes(k)) throw new PbError('E_INPUT', `a secret field has no "${k}"`, { candidates: keys });
  const file = fileOf(profile);
  const full = join(cwd, 'profiles', ...profile.split('/'), 'profile.ts');
  const header = { ...(readBlockFile(full, 'profile', file)?.header ?? {}) };
  header.secretFields = [...((header.secretFields ?? []) as unknown[]), d];
  writeBlockFile(full, 'profile', header, '', file);
  return file;
}

/** A secret field written as a value is refused: secrets live only in the environment. */
export function checkServices(v: unknown, where: string, cwd = process.cwd()): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError(
      'E_INPUT',
      `setting "serviceValues" in ${where} is a map: { <service key>: { <field>: value } }`,
    );
  let defs: SettingsBlockDef[] = [];
  try {
    defs = settingsBlocks(cwd);
  } catch {}
  for (const [k, vals] of Object.entries(v as Record<string, unknown>)) {
    if (vals === null || typeof vals !== 'object' || Array.isArray(vals))
      throw new PbError('E_INPUT', `serviceValues.${k} in ${where} is a map of fields`);
    const def = defs.find((d) => d.key === k);
    for (const f of Object.keys(vals as object))
      if (def?.fields[f]?.secret)
        throw new PbError('E_INPUT', `serviceValues.${k}.${f} is secret: it is never written in a file`, {
          possibleCause: `this may be because the environment variable ${def.fields[f].env} is not set`,
        });
  }
}

/** A service's values here: defaults, then the inherited settings, then secrets from the environment. */
export function serviceSettings(key: string, cwd = process.cwd()): Record<string, unknown> {
  // The services of the profiles in force: the root profile and each level of the one switched on.
  let named: string[] = [];
  try {
    const p = String(currentSettings().profile ?? '')
      .split(/[\\/]/)
      .filter(Boolean);
    named = p.map((_, i) => p.slice(0, i + 1).join('/'));
  } catch {}
  const def = settingsBlocks(cwd, ['default', ...named]).find((d) => d.key === key);
  if (!def)
    throw new PbError('E_NOT_FOUND', `no service "${key}" in the profiles in force`, {
      possibleCause: `the service may not be defined yet (services: { ${key}: { fields: { ... } } } in a profile, profiles/default/profile.ts for the project)`,
    });
  const out: Record<string, unknown> = {};
  for (const [n, f] of Object.entries(def.fields))
    if (f.default !== undefined && !f.secret) out[n] = f.default;
  let set: Record<string, unknown> = {};
  try {
    set = currentSettings().serviceValues?.[key] ?? {};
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

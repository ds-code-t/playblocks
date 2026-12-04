// Settings that cascade (Dan, 2026-12-03, locked): PlayBlocks' defaults, then the project's
// global settings (playblocks.settings.yaml), then a test or flow, then any block with steps
// nested under it, then a single step. The nearest setting wins, and a block further in can set it
// back. A setting on a step applies to that step itself (its own phrases) and to everything nested
// under it, the way values saved to a step are seen by its nested steps: settings ride on the same
// scope chain.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { currentScope, type Scope } from '../data/index.ts';
import { PbError } from '../registry/index.ts';

/** When a joiner drops focus: never, only after text fields and text areas, or after any page interaction. */
export type FocusRule = 'never' | 'text' | 'any';

export interface Settings {
  /** The normal joiner's pause after a page interaction, in ms. */
  phrasePause: number;
  /** The chained joiner's pause, in ms (much shorter). */
  chainedPause: number;
  /** The pause between steps, in ms. */
  stepPause: number;
  /** How long a step waits for an element or a check before failing, in ms (unset: Playwright's). */
  waitTime?: number;
  /** How long an if, while or until condition looks before it counts as false, in ms. */
  conditionLook: number;
  /** Whether each joiner drops focus between phrases, and when. */
  focus: { normal: FocusRule; chained: FocusRule };
  /** Screenshots: after each page interaction (default), also during waits, or never. */
  screenshots: 'interactions' | 'waits' | 'never';
  /** Frozen pages for picture mode (Dan, 2026-12-03, locked): before each element action, or never. */
  frozenPages: 'actions' | 'never';
  /** How long live reserved objects ($BROWSERS, $BROWSER, a project's defineLive) are kept, in ms. */
  liveCache: number;
  /** Overrides for one operating system (windows, mac, linux). */
  byOs?: Partial<Record<'windows' | 'mac' | 'linux', SettingsPatch>>;
  /** Overrides for one driver (browser, windows). */
  byDriver?: Partial<Record<'browser' | 'windows', SettingsPatch>>;
}

/** Part of the settings, as a project, test, flow, block or step sets them. */
export type SettingsPatch = Partial<Omit<Settings, 'focus'>> & { focus?: Partial<Settings['focus']> };

export const SETTINGS_DEFAULTS: Settings = {
  phrasePause: 50,
  chainedPause: 0,
  stepPause: 0,
  conditionLook: 250,
  focus: { normal: 'text', chained: 'never' },
  screenshots: 'interactions',
  frozenPages: 'actions',
  liveCache: 250,
};

export const SETTINGS_HELP: Record<string, string> = {
  phrasePause: 'The pause after a page interaction before the next phrase, with the normal joiner (ms).',
  chainedPause: 'The pause with the chained joiner ";" (ms); usually none.',
  stepPause: 'The pause between steps (ms).',
  waitTime: "How long a step waits for an element or a check before it fails (ms). Unset: Playwright's own.",
  conditionLook: 'How long an if, while or until condition looks before it counts as false (ms).',
  'focus.normal':
    'When the normal joiner drops focus between phrases: never, after text fields (text), or after any interaction (any).',
  'focus.chained': 'When the chained joiner drops focus: never (default), text, or any.',
  screenshots: 'Screenshots after each page interaction (interactions), also after waits (waits), or never.',
  frozenPages:
    'Frozen pages for picture mode: the page each element action acts on, saved next to the test (actions), or never.',
  liveCache:
    'How long a live value ($BROWSERS, $BROWSER, a defineLive of the project) is kept before it is worked out again (ms; 0: always fresh).',
};

export const SETTINGS_FILE = 'playblocks.settings.yaml';

const marks = new WeakMap<Scope, SettingsPatch>();
let projectCache: { dir: string; mtime: number; value: SettingsPatch } | undefined;

/** The project's global settings (playblocks.settings.yaml in the project folder). */
export function projectSettings(dir = process.cwd()): SettingsPatch {
  const file = join(dir, SETTINGS_FILE);
  if (!existsSync(file)) return {};
  const { mtimeMs } = statSync(file);
  if (projectCache?.dir === dir && projectCache.mtime === mtimeMs) return projectCache.value;
  const value = check(YAML.parse(readFileSync(file, 'utf8')) ?? {}, SETTINGS_FILE);
  projectCache = { dir, mtime: mtimeMs, value };
  return value;
}

/** Write the project's global settings (the Workbench's settings panel). */
export function writeProjectSettings(patch: SettingsPatch, dir = process.cwd()): void {
  check(patch, SETTINGS_FILE);
  writeFileSync(join(dir, SETTINGS_FILE), YAML.stringify(patch));
  projectCache = undefined;
}

const KEYS = new Set([...Object.keys(SETTINGS_DEFAULTS), 'waitTime', 'byOs', 'byDriver']);
const RULES = ['never', 'text', 'any'];

function check(p: unknown, where: string): SettingsPatch {
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `settings in ${where} must be a map`);
  for (const [k, v] of Object.entries(p)) {
    if (!KEYS.has(k))
      throw new PbError('E_INPUT', `unknown setting "${k}" in ${where}`, { candidates: [...KEYS] });
    if (
      ['phrasePause', 'chainedPause', 'stepPause', 'waitTime', 'conditionLook', 'liveCache'].includes(k) &&
      typeof v !== 'number'
    )
      throw new PbError('E_INPUT', `setting "${k}" in ${where} is a number of ms`);
    if (k === 'screenshots' && !['interactions', 'waits', 'never'].includes(v as string))
      throw new PbError('E_INPUT', `setting "screenshots" in ${where} is interactions, waits or never`);
    if (k === 'frozenPages' && !['actions', 'never'].includes(v as string))
      throw new PbError('E_INPUT', `setting "frozenPages" in ${where} is actions or never`);
    if (k === 'focus')
      for (const [j, r] of Object.entries(v as object))
        if (!['normal', 'chained'].includes(j) || !RULES.includes(r as string))
          throw new PbError('E_INPUT', `setting "focus.${j}" in ${where} is never, text or any`);
    if (k === 'byOs' || k === 'byDriver')
      for (const [j, sub] of Object.entries(v as object)) check(sub, `${where} ${k}.${j}`);
  }
  return p as SettingsPatch;
}

function merge(into: Settings, p: SettingsPatch | undefined): Settings {
  if (!p) return into;
  const { focus, byOs, byDriver, ...rest } = p;
  return {
    ...into,
    ...rest,
    focus: { ...into.focus, ...(focus ?? {}) },
    ...(byOs ? { byOs: { ...into.byOs, ...byOs } } : {}),
    ...(byDriver ? { byDriver: { ...into.byDriver, ...byDriver } } : {}),
  } as Settings;
}

/** Set settings on a scope (a test, a flow, a block or a step); they apply to everything inside it. */
export function setSettings(scope: Scope, patch: SettingsPatch): void {
  marks.set(
    scope,
    merge({ ...(marks.get(scope) as Settings) } as Settings, check(patch, 'a step')) as SettingsPatch,
  );
}

/** Set settings for the rest of the current test, flow or block: settings({ phrasePause: 200 }). */
export function settings(patch: SettingsPatch): void {
  setSettings(currentScope(), patch);
}

const osName = (): 'windows' | 'mac' | 'linux' =>
  process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

/** Where each value came from: default, project, or the scope (test, flow, block or step) that set it. */
export function settingsWithSources(
  scope: Scope = currentScope(),
  driver: 'browser' | 'windows' = 'browser',
): { settings: Settings; sources: Record<string, string> } {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent) chain.unshift(s);
  const sources: Record<string, string> = {};
  const note = (p: SettingsPatch | undefined, from: string) => {
    if (!p) return;
    for (const [k, v] of Object.entries(p)) {
      if (k === 'focus') for (const j of Object.keys(v as object)) sources[`focus.${j}`] = from;
      else if (k !== 'byOs' && k !== 'byDriver') sources[k] = from;
    }
  };
  for (const k of Object.keys(SETTINGS_DEFAULTS)) {
    if (k === 'focus') for (const j of ['normal', 'chained']) sources[`focus.${j}`] = 'default';
    else sources[k] = 'default';
  }
  let s = merge(structuredClone(SETTINGS_DEFAULTS), undefined);
  const project = projectSettings();
  s = merge(s, project);
  note(project, 'project');
  // A Workbench run's own pace (the person's preference): the pause between steps, in ms.
  const pace = Number(process.env.PLAYBLOCKS_PACE);
  if (pace > 0) {
    s = merge(s, { stepPause: pace });
    sources.stepPause = 'your Workbench preferences';
  }
  for (const sc of chain) {
    const p = marks.get(sc);
    s = merge(s, p);
    note(p, `${sc.kind} "${sc.name}"`);
  }
  // The operating system's and the driver's own rules, from wherever they were set.
  const os = s.byOs?.[osName()];
  const dr = s.byDriver?.[driver];
  s = merge(s, os);
  note(os, `for ${osName()}`);
  s = merge(s, dr);
  note(dr, `for the ${driver} driver`);
  return { settings: s, sources };
}

/** The settings in force here. */
export function currentSettings(scope?: Scope, driver?: 'browser' | 'windows'): Settings {
  return settingsWithSources(scope, driver).settings;
}

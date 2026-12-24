// The settings that change while a test runs, and what its log says of them: a line sets one from there on
// (`set the "waitTime" setting to 10 seconds`) or takes off what a line set (`clear …`), and a block sets
// its own as it starts. Where a line's change goes and what a pin holds is the settings module's.
import { basename } from 'node:path';
import {
  currentTestInfo,
  flowScopes,
  getTestScope,
  runInScope,
  runningStep,
  type Scope,
} from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError, toldShort } from '../registry/index.ts';
import {
  blockName,
  checkProfileFile,
  clearByLine,
  currentSettings,
  onBlockProfile,
  type SettingChange,
  type Settings,
  setByLine,
  settingsByBlocks,
  settingsWithSources,
  unreadOnSession,
} from '../settings/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import { apart, forUse, hasReference, maskText, takeHoles } from '../template/index.ts';
import { needModifier } from './adverbs.ts';
import type { DoKit } from './doers.ts';
import type { StepAction } from './grammar.ts';
import { asWritten } from './itvalue.ts';
import { profileSettings, ROOT_PROFILE } from './profilefiles.ts';
import { ensureProfile } from './profiles.ts';
import { needActing } from './users.ts';

/** A setting's value in the log: a word or a number as it is, a map or a list as it is written. */
const shown = (v: unknown): string =>
  v === undefined ? 'unset' : maskText(typeof v === 'string' ? v || '""' : toldShort(JSON.stringify(v), 80));

/** A block a line's change holds to the end of, in a word. */
const blockWords = (block: Scope): string =>
  // Two take their settings by a way of their own: a flow, and what runs in the background.
  block.settingsParent
    ? `the ${flowScopes.has(block) ? 'flow' : 'background run'} "${block.name}"`
    : block.kind === 'test'
      ? currentTestInfo()
        ? 'the test'
        : 'the session'
      : blockName(block);

/** One setting that changed. A value that came from a line, a block or outside says so; a default needs no word. */
const changeWords = ({ key, was, now, wasFrom }: SettingChange): string => {
  const old = shown(was);
  // A session's own block stands where a test's does.
  const from = !currentTestInfo() && wasFrom.startsWith('test "') ? 'the session' : wasFrom;
  const source = was !== undefined && from !== 'default' ? ` (from ${from})` : '';
  return `${key} ${old}${source} → ${shown(now)}`;
};

/** What a line did: until when the setting it set holds, or that the blocks' own holds again. */
const lineWords = (change: SettingChange, block: Scope, line: 'set' | 'clear'): string =>
  `${changeWords(change)}, ${line === 'set' ? `to the end of ${blockWords(block)}` : 'as the blocks have it'}`;

/** Refuse a composite recipe there is none of; `where`: what names it. */
function needRecipe(given: Settings['composite'] | undefined, where = ''): void {
  const name = typeof given === 'string' ? given : given?.recipe;
  if (name === undefined || Object.hasOwn(RECIPES, name)) return;
  const all = Object.keys(RECIPES);
  throw new PbError('E_INPUT', `${where}there is no composite recipe "${name}": ${all.join(', ')}`);
}

/** The settings that `needNamed` asks for what they name. */
const NAMES: string[] = ['comparison', 'composite'];

/** Refuse a profile, a comparison no adverb of it has and a recipe, that the settings in force here name. */
export function needNamed(): void {
  const { settings, sources } = settingsWithSources();
  const { profile, comparison, composite } = settings;
  const from = (key: string) => `setting "${key}" (${sources[key]}): `;
  ensureProfile(profile);
  if (comparison) needModifier(String(comparison), from('comparison'));
  needRecipe(composite, from('composite'));
}

/** What a profile's own settings say that no test under it takes: a key, a value, or a name there is none of. */
export function wrongSettings(cwd: string, profile: string): string[] {
  const { comparison, composite } = profileSettings(cwd, profile);
  return [
    () => checkProfileFile(cwd, profile === ROOT_PROFILE ? undefined : profile),
    () => {
      if (typeof comparison === 'string' && !hasReference(comparison)) needModifier(comparison);
    },
    () => {
      if (!hasReference(JSON.stringify(composite ?? ''))) needRecipe(composite as Settings['composite']);
    },
  ].flatMap((look) => {
    try {
      look();
      return [];
    } catch (e) {
      return [(e as Error).message];
    }
  });
}

// Each change is told once, where it is made: the run's record says which settings held at any step.
onBlockProfile((block, changes, line) => {
  if (!changes.length) return;
  if (!line && changes.some((c) => NAMES.includes(c.key.split('.')[0]!))) runInScope(block, needNamed);
  recordEvent({
    type: 'setting',
    msg: line
      ? lineWords(changes[0]!, block, line)
      : `${changes.map(changeWords).join(', ')}, in ${blockWords(block)}`,
    ...(line ? { line: true } : {}),
    keys: changes.map((c) => c.key),
  });
});

/** The line of the test's code that is running, as the log and a refusal name it. */
const lineHere = (): string => {
  const at = runningStep()?.at;
  return at ? `line ${at.line} of ${basename(at.file)}` : 'a line of the session';
};

/** What the line gives the setting; a reference that finds nothing stops it, whatever `unresolved` says. */
function given(a: StepAction, k: DoKit): unknown {
  const written = a.value ?? '';
  const [value, holes] = apart(() => [k.value(written), takeHoles()] as const);
  if (holes.length)
    throw new PbError('E_TEMPLATE', `setting "${a.setting}": ${holes.join(' and ')} finds nothing`, {
      possibleCause: 'nothing may have saved this value before this step',
    });
  // Who acts is a user there is, said by the line that names one; a comparison is one the grammar has, and a
  // recipe one there is.
  if (a.setting === 'user') needActing(String(value));
  if (a.setting === 'comparison') needModifier(String(value));
  if (a.setting === 'composite') needRecipe(String(value));
  return forUse(value);
}

const offIn = ({ signals }: Pick<Settings, 'signals'>): string[] =>
  Object.keys(signals).filter((name) => signals[name] === 'off');

/**
 * The signals switched off where a phrase runs, by a block around it or a line before it, for its entry in
 * the log: they are not looked for there. Those the test's own block switches off are off for all of it.
 */
export function signalsOff(): { off?: string[] } {
  const here = offIn(currentSettings());
  const test = here.length ? getTestScope() : undefined;
  const own = test ? offIn(settingsByBlocks(test)) : [];
  const off = here.filter((name) => !own.includes(name));
  return off.length ? { off } : {};
}

/** `set` and `clear` of a setting: it holds from here on, for the next phrase of the line too. Gives the value in force. */
export async function changeSetting(a: StepAction, k: DoKit): Promise<unknown> {
  const key = a.setting!;
  const change =
    a.word === 'clear'
      ? clearByLine(key)
      : setByLine(key, { given: given(a, k), written: asWritten(a, a.value ?? ''), from: lineHere() });
  const said = change.held
    ? `${key} stays ${shown(change.now)}: ${change.held}`
    : lineWords(change, change.block, a.word === 'clear' ? 'clear' : 'set');
  if (change.held) k.say('info', said);
  // On a session the reply is all that is seen of it, so one no line there reads says so.
  const unread = unreadOnSession(key);
  k.reply?.(unread && !change.held ? `${said}; no line of a session reads it: ${unread}` : said);
  return change.now;
}

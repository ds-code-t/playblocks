// Where a line's change of a setting goes, read off the steps as they are written, before anything runs:
// the block it holds to the end of, and what is in force at a step below it. The runner's own rule
// (`setByLine` in the settings module) decides when the line runs; this is the editor's view of it.
import type { Engine } from '../backbone/index.ts';
import {
  inForceAt,
  pieceOf,
  sets,
  settingFrom,
  type Settings,
  type SettingsPatch,
} from '../settings/index.ts';
import { hasReference } from '../template/index.ts';
import { allActions } from './bind.ts';
import { parseSentence, type StepAction } from './grammar.ts';

/** A step as it stands among the others: the one it is nested under, by its number, and what its block sets itself. */
export interface PlacedStep {
  sentence: string;
  in?: number;
  settings?: SettingsPatch;
  /** A block that is no line of the grammar, whose steps run only sometimes (an if, a repeat). */
  sometimes?: boolean;
}

/** One change of a setting by a line. */
export interface LineOfSetting {
  /** The setting, or the part of one, as the settings are set (`level.steps`), and as the line names it (`level`). */
  key: string;
  name: string;
  /** The step that changes it, by its number. */
  step: number;
  /** What it is set to, as written; none: the line clears it. */
  value?: string;
  /** The same as the setting holds it (10000 for `10 seconds`); none where only the run tells. */
  is?: unknown;
  /** The step whose block it holds to the end of; none: the test, or the flow. */
  block?: number;
  /** The line may not run: it stands in a condition, a loop or a whenever line. */
  sometimes?: true;
  /** Of one that may not run: the line above it that holds then; none: what the blocks set. */
  else?: LineOfSetting;
}

/** Whether what stands after an action, or under it, runs only sometimes: a condition, a loop, a whenever line. */
const decides = (a: StepAction): boolean => !!a.whenever || ['if', 'else', 'repeat'].includes(a.word);

/** What a value written out comes to in the setting. */
function held(key: string, a: StepAction): { is?: unknown } {
  const written = a.value ?? '';
  if (hasReference(written) || a.readAs) return {};
  try {
    return { is: inForceAt(settingFrom(key, written, written, 'this line') as Settings, key) };
  } catch {
    return {};
  }
}

function actionsOf(sentence: string, engine: Engine | undefined): StepAction[] {
  try {
    return allActions(parseSentence(sentence, engine).actions);
  } catch {
    return [];
  }
}

/** The steps around one, nearest first, by their numbers. */
function around(steps: readonly PlacedStep[], i: number): number[] {
  const out: number[] = [];
  for (let at = steps[i]?.in; at !== undefined && steps[at] && !out.includes(at); at = steps[at]!.in)
    out.push(at);
  return out;
}

/** Every line that changes a setting, in order, with the block it reaches. */
export function linesOfSettings(steps: readonly PlacedStep[], engine?: Engine): LineOfSetting[] {
  return steps.flatMap(({ sentence }, step) => {
    const found: LineOfSetting[] = [];
    const look = (actions: StepAction[], sometimes: boolean): void => {
      let maybe = sometimes;
      for (const a of actions) {
        if (a.setting !== undefined) {
          const key = pieceOf(a.setting);
          const block = [step, ...around(steps, step)].find((x) => sets(steps[x]!.settings, key));
          found.push({
            key,
            name: a.setting,
            step,
            ...(a.word === 'clear' ? {} : { value: a.value ?? '', ...held(key, a) }),
            ...(block === undefined ? {} : { block }),
            ...(maybe ? { sometimes: true } : {}),
          });
        }
        if (a.whenever) look(actionsOf(a.whenever.step, engine), true);
        maybe ||= decides(a);
      }
    };
    look(actionsOf(sentence, engine), false);
    return found;
  });
}

/** What lines above a step have set there: each setting's last change that reaches it. */
export function settingsBefore(
  steps: readonly PlacedStep[],
  at: number,
  engine?: Engine,
): Record<string, LineOfSetting> {
  const outer = around(steps, at);
  const out: Record<string, LineOfSetting> = {};
  const branches = new Map<number, boolean>();
  const runsSometimes = (i: number): boolean => {
    if (!branches.has(i))
      branches.set(i, !!steps[i]!.sometimes || actionsOf(steps[i]!.sentence, engine).some(decides));
    return branches.get(i)!;
  };
  for (const line of linesOfSettings(steps.slice(0, at), engine)) {
    const { key, block, step } = line;
    // A block of its own nearer to the step hides a change made further out.
    const own = outer.find((i) => sets(steps[i]!.settings, key));
    if (own !== block) continue;
    const sometimes =
      line.sometimes || around(steps, step).some((i) => !outer.includes(i) && runsSometimes(i));
    if (sometimes) out[key] = { ...line, sometimes: true, ...(out[key] ? { else: out[key] } : {}) };
    else if (line.value === undefined) delete out[key];
    else out[key] = line;
  }
  return out;
}

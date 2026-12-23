// Where a line's change of a setting goes, read off the steps as they are written, before anything runs:
// the block it holds to the end of, and what is in force at a step below it. The runner's own rules
// (`setByLine` and the joining of layers in the settings module) decide when the line runs; this is the
// editor's view of them.
import type { Engine } from '../backbone/index.ts';
import {
  blockLayers,
  inForceAt,
  joinSettings,
  pieceOf,
  piecesOf,
  type RunLayers,
  runLayers,
  sets,
  settingFrom,
  type Settings,
  type SettingsPatch,
} from '../settings/index.ts';
import { hasReference } from '../template/index.ts';
import { allActions } from './bind.ts';
import { stepEngine } from './core.ts';
import { parseSentence, type StepAction } from './grammar.ts';

/** A step as it stands among the others: the one it is nested under, by its number, and what its block sets itself. */
export interface PlacedStep {
  sentence: string;
  in?: number;
  /** What its block sets, or the named profile it switches on (`{ profile: 'Slow' }`). */
  settings?: SettingsPatch;
  /** A block that is no line of the grammar, whose steps run only sometimes (an if, a repeat). */
  sometimes?: boolean;
  /** Such a block whose steps run again and again (a repeat). */
  again?: boolean;
  /** Which of the branches of the block it is nested under it stands in (an if and its else). */
  branch?: string;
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
  /** It changes nothing: a block around it pins the setting, by its number, or what is above every block (`run`). */
  pinned?: number | 'run';
}

/** What a setting is at a step, and what gave it: a line, or a block around it. */
interface SettingThere {
  is: unknown;
  /** The step whose block sets it, by its number. */
  step?: number;
  /** The line that set it; none, and no block: what the project and the run set. */
  line?: LineOfSetting;
  /** The lines since that may have changed it, in order. */
  may?: LineOfSetting[];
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

/** What a sentence says of settings: what it changes, and whether what stands under it runs only sometimes, or again and again. */
interface Said {
  changes: Pick<LineOfSetting, 'key' | 'name' | 'value' | 'is' | 'sometimes'>[];
  sometimes: boolean;
  again: boolean;
}

function readSaid(sentence: string, engine: Engine): Said {
  let actions: StepAction[];
  try {
    actions = allActions(parseSentence(sentence, engine).actions);
  } catch {
    return { changes: [], sometimes: false, again: false };
  }
  let maybe = false;
  const changes = actions.flatMap((a): Said['changes'] => {
    const sometimes = maybe ? { sometimes: true as const } : {};
    maybe ||= decides(a);
    if (a.whenever)
      return said(a.whenever.step, engine).changes.map((c) => ({ ...c, sometimes: true as const }));
    if (a.setting === undefined) return [];
    const key = pieceOf(a.setting);
    const value = a.word === 'clear' ? {} : { value: a.value ?? '', ...held(key, a) };
    return [{ key, name: a.setting, ...value, ...sometimes }];
  });
  return { changes, sometimes: actions.some(decides), again: actions.some((a) => a.word === 'repeat') };
}

/** The same steps are asked about at each edit, and reading one takes some milliseconds. */
const saids = new WeakMap<Engine, Map<string, Said>>();
const MOST = 5000;
function said(sentence: string, engine: Engine): Said {
  let known = saids.get(engine);
  if (!known || known.size > MOST) saids.set(engine, (known = new Map()));
  let out = known.get(sentence);
  if (!out) known.set(sentence, (out = readSaid(sentence, engine)));
  return out;
}

/** The steps of one test or flow, with what stands above every block of it. */
class Places {
  readonly #steps: readonly PlacedStep[];
  readonly #engine: Engine;
  readonly #root: string;
  readonly #layers = new Map<number, SettingsPatch[]>();
  #above?: RunLayers;

  constructor(steps: readonly PlacedStep[], engine = stepEngine(), root = process.cwd()) {
    this.#steps = steps;
    this.#engine = engine;
    this.#root = root;
  }

  /** What the project and the run set. */
  get above(): RunLayers {
    return (this.#above ??= runLayers(this.#root));
  }

  /** The steps around one, nearest first, by their numbers. */
  around(i: number): number[] {
    const out: number[] = [];
    for (let at = this.#steps[i]?.in; at !== undefined && !out.includes(at); at = this.#steps[at]?.in)
      if (this.#steps[at]) out.push(at);
    return out;
  }

  /** What the block of a step sets, layer by layer. */
  layers(i: number): SettingsPatch[] {
    let out = this.#layers.get(i);
    if (!out) {
      const { settings } = this.#steps[i]!;
      const on = [...this.above.profiles, ...this.around(i).map((x) => this.#steps[x]!.settings?.profile)];
      this.#layers.set(i, (out = blockLayers(settings, this.#root, on)));
    }
    return out;
  }

  #said(i: number): Said {
    return said(this.#steps[i]!.sentence, this.#engine);
  }

  /** The nearest of some blocks, the outermost first, that sets a setting, and the first that pins it. */
  setter(blocks: readonly number[], key: string): { block?: number; pinned?: number | 'run' } {
    const top = key.split('.')[0]!;
    let block: number | undefined;
    let pinned: number | 'run' | undefined = this.above.settings.pin.includes(top) ? 'run' : undefined;
    for (const i of blocks)
      for (const layer of this.layers(i)) {
        if (pinned === undefined && sets(layer, key)) block = i;
        if ([layer.pin ?? []].flat().includes(top)) pinned ??= i;
      }
    return { block, pinned };
  }

  /** Whether the steps under one run only sometimes, and whether they run again and again. */
  sometimes(i: number): boolean {
    return !!this.#steps[i]!.sometimes || this.#said(i).sometimes;
  }
  again(i: number): boolean {
    return !!this.#steps[i]!.again || this.#said(i).again;
  }

  /** The last step nested under one, at any depth: itself where there is none. */
  last(i: number): number {
    let end = i;
    while (this.#steps[end + 1] && this.around(end + 1).includes(i)) end++;
    return end;
  }

  /** Whether two steps stand in different branches of one block: of the two, a pass runs one. */
  apart(a: number, b: number): boolean {
    const [up, over] = [
      [a, ...this.around(a)],
      [b, ...this.around(b)],
    ];
    const at = up.findIndex((x) => over.includes(x));
    if (at < 1) return false;
    const other = over[over.indexOf(up[at]!) - 1];
    return other !== undefined && this.#steps[up[at - 1]!]!.branch !== this.#steps[other]!.branch;
  }

  /** The lines of a step that change a setting. */
  linesOf(step: number): LineOfSetting[] {
    return this.#said(step).changes.map((c) => {
      const { block, pinned } = this.setter([...this.around(step).reverse(), step], c.key);
      return {
        ...c,
        step,
        ...(block === undefined ? {} : { block }),
        ...(pinned === undefined ? {} : { pinned }),
      };
    });
  }

  /**
   * The lines a step has behind it, in the order they last ran: before those of a loop's pass stand those
   * of the passes before it, which may not have been.
   */
  behind(lines: readonly LineOfSetting[], at: number): LineOfSetting[] {
    const outer = this.around(at);
    const maybe = (l: LineOfSetting): LineOfSetting =>
      this.around(l.step).some((i) => !outer.includes(i) && this.sometimes(i))
        ? { ...l, sometimes: true }
        : l;
    const out: LineOfSetting[] = [];
    let from = 0;
    for (const loop of outer.filter((i) => this.again(i)).reverse()) {
      out.push(
        ...lines.filter((l) => l.step >= from && l.step <= loop && !this.apart(l.step, at)).map(maybe),
      );
      // What a pass changed on a block inside the loop ended with it.
      const stays = [undefined, loop, ...this.around(loop)];
      const end = this.last(loop);
      for (const l of lines)
        if (l.step > loop && l.step <= end && stays.includes(l.block)) out.push({ ...l, sometimes: true });
      from = loop + 1;
    }
    out.push(...lines.filter((l) => l.step >= from && l.step < at && !this.apart(l.step, at)).map(maybe));
    return out;
  }
}

/** Every line that changes a setting, in order, with the block it reaches. */
export function linesOfSettings(
  steps: readonly PlacedStep[],
  engine?: Engine,
  root?: string,
): LineOfSetting[] {
  const places = new Places(steps, engine, root);
  return steps.flatMap((_, step) => places.linesOf(step));
}

/**
 * What the blocks around a step and the lines before it have set there, by the piece: a setting nothing of
 * the test sets is not named. What the step's own block sets is not in it.
 */
export function settingsAt(
  steps: readonly PlacedStep[],
  at: number,
  engine?: Engine,
  root?: string,
): Record<string, SettingThere> {
  const places = new Places(steps, engine, root);
  const outer = places.around(at).reverse();
  const out: Record<string, SettingThere> = {};
  let now = places.above.settings;
  for (const step of outer)
    for (const layer of places.layers(step)) {
      const own = Object.fromEntries(Object.entries(layer).filter(([k]) => !now.pin.includes(k)));
      now = joinSettings(now, own);
      for (const [key, value] of Object.entries(own))
        for (const piece of new Set([key, ...piecesOf(key, value).map(([path]) => path)]))
          out[piece] = { is: undefined, step };
    }
  // A row's name may hold a dot, so what a setting comes to is told by its pieces.
  const values = new Map(Object.entries(now).flatMap(([k, v]) => [[k, v], ...piecesOf(k, v)] as const));
  for (const [piece, there] of Object.entries(out)) there.is = values.get(piece) ?? inForceAt(now, piece);
  const lines = steps.flatMap((_, step) => places.linesOf(step));
  for (const line of places.behind(lines, at)) {
    const { key, block, sometimes, value, pinned } = line;
    // A block of its own nearer to the step hides a change made further out.
    if (pinned !== undefined || places.setter(outer, key).block !== block) continue;
    const blocks = (): SettingThere => ({
      is: inForceAt(now, key),
      ...(block === undefined ? {} : { step: block }),
    });
    const had = out[key] ?? blocks();
    if (sometimes) out[key] = { ...had, may: [...(had.may ?? []).filter((l) => l.step !== line.step), line] };
    else out[key] = value === undefined ? blocks() : { is: line.is, line };
  }
  return out;
}

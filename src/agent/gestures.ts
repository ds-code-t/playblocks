// The `act` operation's own names (its parameter, for agents and the Workbench's walkthroughs),
// each with the gesture it gives the driver. A driver knows only gestures.
import type { Gesture } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';

/** What `act` can do, in its own words; `fill` sets a value straight and is control tier. */
export const ACT_NAMES = [
  'click',
  'dblclick',
  'rightclick',
  'hover',
  'focus',
  'type',
  'paste',
  'clear',
  'press',
  'select',
  'check',
  'uncheck',
  'scroll',
  'upload',
  'fill',
] as const;

export type ActName = (typeof ACT_NAMES)[number];

export interface ActFields {
  text?: string;
  key?: string;
  values?: string[];
  dx?: number;
  dy?: number;
  at?: [number, number];
  files?: string[];
  signal?: AbortSignal;
  path?: string;
}

/** The names that leave a box ticked or not, which press it only where it is not so already. */
export const TICKS: ReadonlySet<ActName> = new Set(['check', 'uncheck']);

/**
 * The gesture for one of `act`'s names. A box that is ticked or not as asked needs none (undefined):
 * `is` says whether it is ticked now, and nothing where it is so only in part.
 */
export function gestureOf(name: ActName, f: ActFields, is?: boolean): Gesture | undefined {
  const at = f.at ? { at: f.at } : {};
  const text = (how: 'type' | 'paste' | 'replace' | 'set'): Gesture => {
    if (f.text === undefined && how !== 'replace')
      throw new PbError('E_INPUT', `${name} needs the text to enter`, {
        possibleCause: 'the text may be missing from the call (--text "...")',
      });
    return { text: f.text ?? '', how, ...(f.signal ? { signal: f.signal } : {}) };
  };
  switch (name) {
    case 'click':
      return { pointer: 'press', ...at };
    case 'dblclick':
      return { pointer: 'press', count: 2, ...at };
    case 'rightclick':
      return { pointer: 'press', button: 'right', ...at };
    case 'hover':
      return { pointer: 'move', ...(f.path ? { path: f.path } : {}), ...at };
    case 'focus':
      return { focus: true };
    case 'type':
      return text('type');
    case 'paste':
      return text('paste');
    case 'fill':
      return text('set');
    case 'clear':
      return { text: '', how: 'replace' };
    case 'press':
      return { keys: f.key ?? 'Enter' };
    case 'select':
      return { choose: f.values ?? [f.text ?? ''] };
    case 'check':
    case 'uncheck':
      return is === (name === 'check') ? undefined : { pointer: 'press' };
    case 'scroll':
      return { scroll: { dx: f.dx ?? 0, dy: f.dy ?? 300 } };
    case 'upload':
      return { files: f.files ?? [] };
  }
}

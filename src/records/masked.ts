// A run's files without its secrets, and with what PlayBlocks itself names things by as it was: the
// element a step acted on, a page, a picture, a run, a moment. A secret of a few digits is in many of
// them, and one that lost a part leads nowhere.
import { withPointers, withWords } from '../snapshot/index.ts';
import { askedOnce, mapTold, MASK, maskText } from '../template/index.ts';

const HEX = /^[0-9a-f]{8,40}$/;
/** What stands in a record under its own key alone, in a form the text around it does not tell. */
const NAMES: Record<string, RegExp> = { frame: HEX, img: HEX, fp: HEX, hash: HEX, sig: HEX, commit: HEX };

/** One text of a record with its secrets masked; the markup of a page keeps its refs and boxes. */
function textOf(text: string, key: string | undefined, mask: (text: string) => string): string {
  // An app may call a secret of its own so: a text that is one as a whole goes.
  if (key && NAMES[key]?.test(text)) return mask(text) === MASK ? MASK : text;
  return key === 'html' ? withWords(text, mask) : withPointers(text, mask);
}

/** What holds a value of the test's or the app's, whose names are theirs: any of them may be a secret. */
const HELD = /^(?:value|before|after|original|record|attrs|params|query|headers|body|rows)$/;
const CAME = /^(?:passed|failed|flaky|timedOut|skipped|interrupted)$/;
/** The words of PlayBlocks' own and the runner's that a record is told apart by: what came of a test, what an event or a step is. */
const TOLD_BY: Record<string, RegExp> = {
  status: CAME,
  expected: CAME,
  type: /^[a-z]+(?:-[a-z]+)*$/,
  cat: /^[a-z]+(?:[.:][a-z]+)?$/,
};
/** A name as PlayBlocks writes one; any other is the test's, wherever it stands. */
const OWN_NAME = /^[a-z]\w*$/i;

/**
 * A record, or a part of one, with each of its texts masked, and its numbers as they are. Its own names
 * stay, since it is read by them, whatever a secret is (`steps`), and so do the words it is told apart by
 * (`passed`); those of a value it holds are masked.
 */
export function maskedRecord<T>(value: T, mask: (text: string) => string): T {
  const theirs = askedOnce((name) => textOf(name, undefined, mask));
  const walk = (v: unknown, key?: string, held = false): unknown => {
    if (typeof v === 'string') return key && !held && TOLD_BY[key]?.test(v) ? v : textOf(v, key, mask);
    if (Array.isArray(v)) return v.map((x) => walk(x, key, held));
    if (!v || typeof v !== 'object') return v;
    return mapTold(
      v,
      (k) => (held || !OWN_NAME.test(k) ? theirs(k) : k),
      (x, k) => walk(x, k, held || HELD.test(k)),
    );
  };
  return walk(value) as T;
}

/** What this process writes of a run beside its record (where it stands paused), without the secrets it knows. */
export const toldRecord = <T>(value: T): T => maskedRecord(value, maskText);

/** A JSON text with each text in it masked by itself: the rest of it, its numbers too, stays as it is written. */
export function maskedJson(json: string, mask: (text: string) => string): string {
  let key: string | undefined;
  return json.replace(/("(?:[^"\\]|\\.)*")(\s*:)?/g, (token, written: string, colon: string | undefined) => {
    let text: string;
    try {
      text = JSON.parse(written) as string;
    } catch {
      return token;
    }
    const out = textOf(text, colon ? undefined : key, mask);
    if (colon) key = text;
    return out === text ? token : `${JSON.stringify(out)}${colon ?? ''}`;
  });
}

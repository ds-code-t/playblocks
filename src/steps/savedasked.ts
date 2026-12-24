// Whether something was saved under a name: `ensure "{{ledger: account service}}" was not saved in the last
// 1 hour`, `if "{{run: token}}" is saved, …`. Every save is kept with its time, so the ledger, what is saved to
// the run and the test's own values answer alike. It is asked of the name, never of what that holds: an empty
// text that was saved counts, and a default or a data file does not.
import { currentTestInfo, ValueMap, whenSaved } from '../data/index.ts';
import { PbError, valueShort } from '../registry/index.ts';
import {
  keepsSaved,
  namesFilled,
  onlyReference,
  reference,
  references,
  whyNeverSaved,
} from '../template/index.ts';
import { lastBlockStart } from './blockstart.ts';
import type { StepAction } from './grammar.ts';
import { nameAsked, NOT_IN_LEDGER, text } from './slots.ts';

/** A moment as a failure says it: the ledger's may be weeks ago. */
const moment = (t: number): string => `${new Date(t).toISOString().slice(0, 19).replace('T', ' ')} UTC`;

/** The moment a check of the past looks back to: what its line says, else the start of the step before. */
function backTo(a: StepAction): number {
  if (a.within !== undefined) return Date.now() - a.within;
  const test = currentTestInfo();
  if (test) return lastBlockStart(test);
  throw new PbError('E_UNSUPPORTED', '`was saved` asks since the step before, and no test runs here', {
    possibleCause: 'this may be because a time is meant: … was saved in the last 10 minutes',
  });
}

/** Check that something is, or was, saved under the name a check asks about. */
export function nameWasSaved(a: StepAction): void {
  const raw = onlyReference(a.subject)!;
  const said = `{{${raw.trim()}}}`;
  // A name among its names that holds nothing makes another name of it.
  for (const r of references(raw)) text(`{{${r.raw}}}`);
  const ref = namesFilled(raw);
  const wrong = whyNeverSaved(ref);
  if (wrong)
    throw new PbError('E_INPUT', `${said} is no name that something is saved under`, {
      possibleCause: `this may be because ${wrong}`,
    });
  nameAsked(raw, a.asked, true);
  const { source, layers, rest } = reference.readHead(ref);
  const was = whenSaved(rest, { layers, ledger: keepsSaved(source) });
  const value = was?.holds?.value;
  if (value instanceof ValueMap)
    throw new PbError('E_INPUT', `${said} is the name of what ran, and no value is saved under it`, {
      possibleCause: `this may be because how it went is meant: ensure the "${rest}" Step is passed`,
    });
  const since = a.tense ? backTo(a) : undefined;
  const at = was && Date.parse(was.at);
  const held = since === undefined ? !!was?.holds : at !== undefined && at >= since;
  if (since !== undefined && held && was?.part)
    throw new PbError('E_STATE', `cannot tell when ${said} was saved: it is a part of a value`, {
      possibleCause: `this may be because the value is saved whole, and its time is its own: ask it of the name it stands under`,
    });
  if (held !== !!a.not) return;
  const looked = since === undefined ? '' : ` (looked back to ${moment(since)})`;
  if (held) {
    const as = was?.holds ? `, as ${valueShort(value)}` : '';
    throw new PbError('E_ASSERT', `${said} was saved at ${moment(at!)}${as}${looked}`);
  }
  if (at !== undefined && since !== undefined)
    throw new PbError('E_ASSERT', `${said} was saved last at ${moment(at)}${looked}`);
  throw new PbError(
    'E_ASSERT',
    at === undefined
      ? `nothing is saved as ${said}${looked}`
      : `${said} was let go, and nothing is saved under it`,
    keepsSaved(source) && at === undefined ? { possibleCause: NOT_IN_LEDGER } : {},
  );
}

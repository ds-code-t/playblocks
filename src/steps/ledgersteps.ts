// The ledger as steps and blocks (Dan, 2026-12-06 13:06, locked): write an entry, ask whether one
// is there, and "if this flow fails, record it" as a flow's option. Each is an ordinary sentence,
// so it is a phrase block in the Workbench and runs in plain Playwright tests.
import { onFlowFail } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { recordEvent } from '../records/index.ts';
import { ledgerQuery, ledgerWrite, recordIfFails, spanMs } from './ledger.ts';
import { defineStep } from './run.ts';

const marked = new WeakSet<object>();

// A flow with { ledger: 'account service' } records its failure once, where it happens.
onFlowFail((name, opts, error) => {
  if (!opts.ledger || !error || typeof error !== 'object' || marked.has(error)) return;
  marked.add(error);
  const key = typeof opts.ledger === 'string' ? opts.ledger : opts.ledger.key;
  const text =
    typeof opts.ledger === 'object' && opts.ledger.text
      ? opts.ledger.text
      : `${name} failed: ${(error as Error).message?.split('\n')[0] ?? String(error)}`;
  try {
    ledgerWrite(key, text, { flow: name });
    recordEvent({ type: 'log', level: 'warn', msg: `ledger: ${key}: ${text}` });
  } catch {}
});

defineStep(
  'record {text} in the ledger as {key}',
  {
    help: 'Write a text entry to the ledger under a key (the key joins the shared list).',
    slots: { text: { type: 'text' }, key: { type: 'key' } },
  },
  async (_ctx, text, key) => {
    const e = ledgerWrite(key, text);
    recordEvent({ type: 'log', level: 'info', msg: `ledger: ${e.key}: ${e.text}` });
  },
);

const ask = (key: string, span: string) => {
  if (spanMs(span) === undefined)
    throw new PbError('E_INPUT', `"${span}" is not a span of time`, {
      possibleCause: 'the span may be written in another form (a number and a unit: 30m, 1h, 2d)',
    });
  return ledgerQuery({ key, since: span });
};

defineStep(
  'ensure the ledger has {key} in the last {span}',
  {
    help: 'Passes when the ledger holds an entry under the key that recent ("has the account service failed in the last hour?").',
    slots: { key: { type: 'key' }, span: { type: 'text' } },
  },
  async (_ctx, key, span) => {
    const hits = ask(key, span);
    if (!hits.length) throw new PbError('E_ASSERT', `the ledger has no "${key}" in the last ${span}`);
  },
);

defineStep(
  'ensure the ledger has no {key} in the last {span}',
  {
    help: 'Passes when the ledger holds no entry under the key that recent.',
    slots: { key: { type: 'key' }, span: { type: 'text' } },
  },
  async (_ctx, key, span) => {
    const hits = ask(key, span);
    if (hits.length)
      throw new PbError(
        'E_ASSERT',
        `the ledger has ${hits.length} "${key}" in the last ${span}, latest at ${hits[0].at}: ${hits[0].text}`,
      );
  },
);

export { recordIfFails };

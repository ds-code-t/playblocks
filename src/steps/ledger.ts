// The ledger as a run uses it: "if this flow fails, record it", its file closed at the run's end, and what
// runs left cleaned up as it is used. What it holds, and how it is written and read, is the data module's
// (`src/data/ledger.ts`): a save writes it (`to the ledger`) and a reference reads it (`{{ledger: …}}`).
import { addToLedger, closeLedgerFile, currentTestInfo, onFlowFail, onLedgerUse } from '../data/index.ts';
import { cleanUp, localResults, recordEvent } from '../records/index.ts';

onLedgerUse((root) => {
  cleanUp(root, localResults(root), 'ledger');
});

/** At the run's end (global teardown): close this run's file. */
export async function closeRunLedger(root: string, _launchDir: string): Promise<void> {
  const launch = process.env.PLAYBLOCKS_LAUNCH_ID;
  if (launch) closeLedgerFile(root, launch);
}

const recorded = new WeakSet<object>();

/** Record a failure once; what cannot be recorded is said in the log, and the failure is told as it is. */
function record(error: unknown, key: string, text: string, where: Parameters<typeof addToLedger>[2]): void {
  if (!error || typeof error !== 'object' || recorded.has(error)) return;
  recorded.add(error);
  let msg: string;
  try {
    const e = addToLedger(key, text, { test: currentTestInfo()?.title, ...where });
    msg = `ledger: ${e.key}: ${e.text}`;
  } catch (why) {
    msg = `ledger: nothing is recorded as ${JSON.stringify(key)}: ${(why as Error).message}`;
  }
  recordEvent({ type: 'log', level: 'warn', msg });
}

/** The first line of what an error says. */
const saidBy = (error: unknown): string => (error as Error)?.message?.split('\n')[0] ?? String(error);

/**
 * "If this flow fails, record it": run the flow, and when it fails record one entry, where the
 * failure happens. An error that already made an entry (a flow inside failed first) passes
 * through the outer levels without another.
 */
export async function recordIfFails<T>(
  key: string,
  run: () => Promise<T>,
  where: { flow?: string; test?: string; text?: string } = {},
): Promise<T> {
  try {
    return await run();
  } catch (e) {
    record(e, key, where.text ?? `${where.flow ? `${where.flow} failed: ` : ''}${saidBy(e)}`, where);
    throw e;
  }
}

// A flow with { ledger: 'account service' } records its failure once, where it happens.
onFlowFail((name, opts, error) => {
  if (!opts.ledger) return;
  const { key, text } = typeof opts.ledger === 'string' ? { key: opts.ledger, text: undefined } : opts.ledger;
  record(error, key, text || `${name} failed: ${saidBy(error)}`, { flow: name });
});

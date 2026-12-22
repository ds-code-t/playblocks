// PlayBlocks' own cost in a run's log: on each phrase, what came after its entry included, and on
// the test for the rest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEntries, Templates } from './entries.ts';

const cost = (ms: number, parts: Record<string, number>, calls: number) => ({ ms, parts, calls });

test('each phrase says what PlayBlocks itself cost it, and the test what was left', () => {
  const at = { step: 'click the "Pay" Button' };
  const { entries } = buildEntries(
    {
      title: 'pays',
      status: 'passed',
      startedAt: 1000,
      ms: 900,
      steps: [{ title: at.step, path: at.step, start: 1010, ms: 500, ok: true }],
      errors: [],
      events: [
        {
          type: 'phrase',
          phrase: 'click the "Pay" Button',
          ms: 300,
          at: 1400,
          own: { n: 1, ...cost(90, { read: 60 }, 40) },
          ...at,
        },
        { type: 'phrase', phrase: 'then log "x"', ms: 5, at: 1450, own: { n: 2, ...cost(1, {}, 0) }, ...at },
        {
          type: 'own',
          at: 1890,
          step: '',
          test: cost(120, { watch: 100 }, 24),
          late: [{ n: 1, ...cost(150, { read: 60, bell: 60 }, 55) }],
          heap: 70_000_000,
        },
      ],
    },
    new Templates(),
  );
  const phrases = entries.filter((e) => e.k === 'phrase').map((e) => (e.d as { own: unknown }).own);
  // The bell went on after the click: its entry says so, and gives no number of its own away.
  assert.deepEqual(phrases, [cost(150, { read: 60, bell: 60 }, 55), cost(1, {}, 0)]);
  const whole = entries.find((e) => e.k === 'test')!;
  assert.deepEqual(whole.d, { own: cost(120, { watch: 100 }, 24), heap: 70_000_000 });
  assert.equal(entries.filter((e) => e.k === 'note').length, 0, 'the event itself is no entry');
});

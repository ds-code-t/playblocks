import assert from 'node:assert/strict';
import { test } from 'node:test';
import { taskLines } from './trace.ts';

test('the longest task names its script and five is the cap', () => {
  const events = [
    { name: 'RunTask', dur: 20_000, args: { data: { url: 'http://x/short.js' } } },
    { name: 'EvaluateScript', dur: 320_000, args: { data: { url: 'http://127.0.0.1/block.js' } } },
    { name: 'FunctionCall', dur: 80_000, args: { url: 'http://127.0.0.1/other.js' } },
    ...Array.from({ length: 6 }, (_, i) => ({
      name: 'RunTask',
      dur: 60_000 + i,
      args: { url: `http://x/${i}.js` },
    })),
  ];
  const lines = taskLines(events);
  assert.ok(lines.length <= 5);
  assert.match(lines[0] ?? '', /320 ms/);
  assert.match(lines[0] ?? '', /block\.js/);
  assert.equal(
    lines.some((l) => l.includes('short.js')),
    false,
  );
});

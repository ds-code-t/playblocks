// A value a line masks is a secret wherever the grammar lets one stand: each quoted text of every
// example line is given `mask`, one at a time, and where the line still reads, the text is masked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../backbone/index.ts';
import { data } from '../data/index.ts';
import { dropMasks, maskText } from '../template/index.ts';
import { parseSentence } from './grammar.ts';
import { maskLine } from './readas.ts';

test('a value a line masks is a secret before the line runs, wherever it stands', () => {
  const lines = [
    ...EXAMPLES.map((e) => e.text),
    'in the Row containing "Ada", click the "Buy" Button',
    'for every Row containing "Ada", click the "Buy" Button in it',
    'if "Ada" is resolved then log "yes"',
    'if the "Buy" Button is visible, and "Ada" is false then log "yes"',
    'save every /R-[0-9]+/ Match in "R-1 and R-2" as "refs"',
    'whenever the page loads, log "loaded"',
  ];
  const left: string[] = [];
  const places = new Set<string>();
  for (const line of new Set(lines)) {
    for (const m of line.matchAll(/"([^"{}\\[~]{3,})"/g)) {
      const secret = `S3cret-${places.size}-${left.length}`;
      const masked = `${line.slice(0, m.index)}"${secret}" mask${line.slice(m.index + m[0].length)}`;
      let plan: ReturnType<typeof parseSentence>;
      try {
        plan = parseSentence(masked);
      } catch {
        continue; // No value read through a type stands here.
      }
      if (!JSON.stringify(plan.reading).includes('"mask"')) continue;
      maskLine(masked, plan);
      places.add(line);
      if (maskText(masked).includes(secret)) left.push(masked);
    }
  }
  assert.deepEqual(left, []);
  assert.ok(places.size > 40, `masked in ${places.size} lines`);
  const kept = 'save "K3pt-one" kept secret as "x"';
  maskLine(kept, parseSentence(kept));
  assert.equal(maskText('K3pt-one'), '******');
  dropMasks(data.scope);
});

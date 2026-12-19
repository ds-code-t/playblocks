import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sensorOf } from './devtools.ts';
import { asyncFrames } from './livepage.ts';

test('async frames behind an exception: nearest hop first, capped', () => {
  const trace = {
    description: 'setTimeout',
    callFrames: [{ functionName: 'save', url: 'http://x/app.js', lineNumber: 9 }],
    parent: {
      description: 'Promise.then',
      callFrames: [{ functionName: '', url: 'http://x/main.js', lineNumber: 0 }],
    },
  };
  assert.equal(asyncFrames(trace), 'setTimeout save app.js:10 < Promise.then (anonymous) main.js:1');
  assert.equal(asyncFrames(undefined), '');
  assert.equal(asyncFrames(trace, 1), 'setTimeout save app.js:10');
});

test('a sensor reading is an xyz sensor or ambient light; anything else is refused', () => {
  assert.deepEqual(sensorOf('accelerometer:0,9.8,0'), {
    type: 'accelerometer',
    reading: { xyz: { x: 0, y: 9.8, z: 0 } },
  });
  assert.deepEqual(sensorOf('ambient-light:300'), {
    type: 'ambient-light',
    reading: { single: { value: 300 } },
  });
  assert.throws(
    () => sensorOf('accelerometer:1,2'),
    (e: { code: string }) => e.code === 'E_INPUT',
  );
  assert.throws(
    () => sensorOf('compass:1,2,3'),
    (e: { code: string }) => e.code === 'E_INPUT',
  );
});

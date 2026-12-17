// Ending a test on purpose: the later steps are skipped and the test passes.
import { pb, test } from 'playblocks';

test('end the test here: the later steps are skipped and the test passes', async () => {
  await pb('save "1" as "before"');
  await pb('pass the test with "nothing more to check"');
  await pb('fail the test with "this never runs"');
  await pb('ensure "{{before}}" is "1"');
});

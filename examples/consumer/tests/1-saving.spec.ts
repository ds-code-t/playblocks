// Saving to the run: one store for every test and worker in the run, read in a later test.
import { pb, test } from 'playblocks';

test('saving to the run: one store for every test and worker in this run', async () => {
  await pb('save "R-1" to the run as "sharedOrder"');
  await pb('ensure "{{run:sharedOrder}}" is "R-1"');
});

test('the run store is read in a later test', async () => {
  // Saved by the test above; the store is cleared when the next run starts.
  await pb('ensure "{{run:sharedOrder}}" is "R-1"');
});

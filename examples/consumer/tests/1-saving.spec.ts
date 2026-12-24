// Where a save goes: the test, whatever it is nested in; under the name of a group that has one; the run, one
// map for every test and worker in it, read in a later test; and the ledger, which later runs read too.
import { pb, step, test } from 'playblocks';

test('a value saved in an if or a loop is there after it', async () => {
  await pb('if "gold" is "gold":', async () => {
    await pb('save "10%" as "discount"');
  });
  await pb('ensure "{{discount}}" is "10%"');
  await pb('3 times:', async () => {
    await pb('save "round {{$loop}}" as "round"');
  });
  await pb('ensure "{{round}}" is "round 3"');
  await pb('ensure "{{round[0]}}" is "round 1"');
});

test('a group with a name keeps what is saved in it under that name', async () => {
  await step(
    'Place the order',
    async () => {
      await pb('save "O-1" as "id"');
      await pb('ensure "{{id}}" is "O-1"');
    },
    { name: 'order' },
  );
  await pb('ensure "{{order.id}}" is "O-1"');
  // From outside it, a value is saved under the address it is read by.
  await pb('save "O-2" as "order.id"');
  await pb('ensure "{{order.id}}" is "O-2"');
  await pb('ensure "{{order.id[0]}}" is "O-1"');
});

test('saving to the run: one map for every test and worker in this run', async () => {
  await pb('save "R-1" to the run as "sharedOrder"');
  await pb('ensure "{{run:sharedOrder}}" is "R-1"');
});

test('what is saved to the run is read in a later test', async () => {
  // Saved by the test above; the map is cleared when the next run starts.
  await pb('ensure "{{run:sharedOrder}}" is "R-1"');
});

test('what goes to the ledger is there for later runs, and is read only by its name', async () => {
  await pb('save "slow at noon" to the ledger as "account service"');
  await pb('ensure "{{ledger: account service}}" is "slow at noon"');
  await pb('ensure "{{account service}}" is not saved');
  // Any run asks whether something was said there lately.
  await pb('if "{{ledger: account service}}" was saved in the last 1 hour, warn "{{ledger: account service}}"');
  await pb('ensure "{{ledger: payment service}}" was not saved in the last 1 hour');
});

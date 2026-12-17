// Whenever lines: a block's own rows, watched while its steps run; $HOOK tells a row where it is.
import { pb, test } from 'playblocks';

test('a whenever line runs its step after each step inside its block; $HOOK tells it where it is', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('whenever a step ends, save "{{$HOOK.sentence}}" to the test as "lastStep"', async () => {
    await pb('click the "More details" Button');
  });
  await pb(`ensure "{{lastStep}}" loosely equals "click the \\"More details\\" Button"`);
});

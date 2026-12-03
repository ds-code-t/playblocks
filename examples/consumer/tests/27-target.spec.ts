// A test another test runs by path (27-flows-by-name-and-path): run on its own, it uses its default.
import { pb, test } from 'playblocks';

test('saves what it was given', async () => {
  await pb(`save "{{$default(given, 'nothing')}}" as "echo"`);
});

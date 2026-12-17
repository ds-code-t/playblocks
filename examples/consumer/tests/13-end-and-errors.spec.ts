// A group of steps folded into a pill gives what its return phrase returns.
import { pb, test } from 'playblocks';

test('a group of steps folded into a pill gives what its return phrase returns', async () => {
  await pb('save "{{step: save \\"5\\" as \\"n\\", then return \\"{{n}}\\"}}" as "total"');
  await pb('ensure "{{total}}" is "5"');
  await pb('save {{step: save "7" as "m"}} as "last"');
  await pb('ensure "{{last}}" is "7"');
});

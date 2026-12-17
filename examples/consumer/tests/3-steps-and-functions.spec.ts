// Steps give back values: return, key: and step:.
import { pb, test } from 'playblocks';

test('return values, key: and step:', async () => {
  // A named step's return value is its $RETURN; key: runs it again and gives what it returned.
  await pb('return "{{(40 + 2)}}"', { name: 'answer' });
  await pb('ensure {{answer}} is 42');
  await pb('save "{{key:answer}}" as "a2"');
  await pb('ensure {{a2}} is 42');
  // step: runs one sentence inline and uses its return value.
  await pb('save "{{step:return \\"inline\\"}}" as "a3"');
  await pb('ensure "{{a3}}" is "inline"');
});

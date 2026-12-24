// What a save or a get collects out of text or data, and `it`, what the phrase just before gave.
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('what a pattern matches and the values of a kind, out of a text', async () => {
  data.set('email', 'Your cases: Case 12-34 and Case 56-78. Ref R-9.');
  // A typed pattern (one group gives that group) and the project's own value type (profiles/default/value-types/case-id.ts).
  await pb('save every /R-(\\d+)/ Match in "{{email}}" as "ref"');
  await pb('save every case-id in "{{email}}" as "caseId"');
  await pb('ensure the last 2 case-ids in "{{email}}" start with "Case"');
  expect(resolve('{{ref}}')).toBe('9');
  expect((resolve('{{$all(caseId)}}') as unknown[]).map(String)).toEqual(['Case 12-34', 'Case 56-78']);
});

test('what a query finds in data, wherever it is nested', async () => {
  data.set('inbox', { team: [{ email: 'a@x.io' }, { lead: { email: 'b@x.io' } }] });
  await pb('save every \'**.email\' Data in "{{inbox}}" as "mails"');
  expect(resolve('{{$all(mails)}}')).toEqual(['a@x.io', 'b@x.io']);
  await pb('save every \'team.lead.email\' Data in "{{inbox}}" as "lead"');
  expect(resolve('{{lead}}')).toBe('b@x.io');
});

test('it is what the phrase just before gave: save keeps it, and a get alone keeps nothing', async () => {
  data.set('order', { id: 'O-7', total: 12 });
  await pb('get every \'**.id\' Data in "{{order}}", then save it as "ids"');
  expect(resolve('{{ids}}')).toBe('O-7');
  await pb('get every /O-(\\d+)/ Match in "{{order.id}}", then set "number" to it');
  // A set keeps what it is given as one value: here a list, since `every` may find several.
  expect(resolve('{{number}}')).toEqual(['7']);
  await pb('get every \'**.total\' Data in "{{order}}" as "sum", then log "{{sum}}"');
  expect(resolve('{{$default(sum, "none")}}')).toBe('none');
  // A phrase that returned nothing has nothing to save.
  await expect(pb('log "hello", then save it as "x"')).rejects.toThrow(/returned nothing/);
});

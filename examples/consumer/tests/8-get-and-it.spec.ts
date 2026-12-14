// Get: collect matches, properties or query results from text, data or elements; and "it", the
// full result of the phrase just before.
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('get matches from text: each list is saved under its own name', async () => {
  data.set('email', 'Your cases: Case 12-34 and Case 56-78. Ref R-9.');
  // A typed pattern (one group gives that group) and one from the pattern library (data/patterns.yaml).
  // One kind of thing per step: each list is saved by a step of its own.
  await pb('save every /R-(\\d+)/ Match in "{{email}}" as "ref"');
  await pb('save every caseId Match in "{{email}}" as "caseId"');
  expect(resolve('{{ref}}')).toBe('9');
  expect(resolve('{{$all(caseId)}}')).toEqual(['Case 12-34', 'Case 56-78']);
});

test('get properties wherever they are nested, or a query, under one key', async () => {
  data.set('inbox', { team: [{ email: 'a@x.io' }, { lead: { email: 'b@x.io' } }] });
  await pb('save every \'**.email\' Data in "{{inbox}}" as "mails"');
  expect(resolve('{{$all(mails)}}')).toEqual(['a@x.io', 'b@x.io']);
  await pb('save every \'team.lead.email\' Data in "{{inbox}}" as "lead"');
  expect(resolve('{{lead}}')).toBe('b@x.io');
});

test('get elements: frozen copies with their text and attributes from that moment', async () => {
  await pb('navigate to the "Home" Page');
  await pb('get every Row in the "Orders" Table as "rows"');
  expect(resolve('{{$count(rows)}}')).toBe(3);
  expect(resolve('{{rows[1].text}}')).toMatch(/A-1/);
});

test('"it" is the phrase just before; a bare "save as" saves it', async () => {
  data.set('order', { id: 'O-7', total: 12 });
  await pb('get every \'**.id\' Data in "{{order}}", then save it as "ids"');
  expect(resolve('{{ids}}')).toBe('O-7');
  // A phrase that returned nothing has nothing to save.
  await expect(pb('log "hello", then save it as "x"')).rejects.toThrow(/returned nothing/);
});

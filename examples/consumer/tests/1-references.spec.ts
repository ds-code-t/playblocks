// References: everything inside {{ }} is a JSONata query over the data tree and the saved values.
import { expect } from '@playwright/test';
import { data, resolve, test } from 'playblocks';

test('the data tree: folders and file names make the path', async () => {
  // data/users/alice.yaml is users.alice; a plain path is a lookup.
  expect(resolve('{{users.alice.name}}')).toBe('Alice');
  // Filters and functions are plain JSONata: every admin's name, a count, a sum.
  expect(resolve('{{users.*[role="admin"].name}}')).toBe('Alice');
  expect(resolve('{{$count(catalog.products)}}')).toBe(4);
  expect(resolve('{{$sum(catalog.products.price)}}')).toBe(8.5);
  // Matches flatten; [] keeps a list even for one match.
  expect(resolve('{{catalog.products[price > 2].name}}')).toEqual(['Ink', 'Pad']);
  expect(resolve('{{catalog.products[price > 3].name[]}}')).toEqual(['Ink']);
  // TypeScript data files are data too (data/plans.ts).
  expect(resolve('{{plans[seats > 1].name}}')).toBe('Team');
  // A name JSONata can't take bare (a hyphen) is written in backticks; bare, it would subtract.
  expect(resolve('{{`order-items`.first.sku}}')).toBe('P2');
});

test('positions and reaching into a result', async () => {
  // Brackets inside a path apply to each step; parentheses take from the whole set of matches.
  // The Workbench's position block (#2, #1,3-4, counted from one) writes these forms.
  expect(resolve('{{(catalog.products["office" in tags].name)[1]}}')).toBe('Ink');
  expect(resolve('{{(catalog.products.name)[[0,2..3]]}}')).toEqual(['Pen', 'Pad', 'Pencil']);
  // Reach into the result: ( query ).path
  expect(resolve('{{(catalog.products[price < 1])[0].sku}}')).toBe('P4');
});

test('prefixes: a file path, a declared key, a pinned layer, the environment', async () => {
  // file: is a path from the data root, with # to reach in.
  expect(resolve('{{file:catalog/products.yaml#0.name}}')).toBe('Pen');
  // key: finds a key a file declares with $key (data/settings.json says "$key": "appSettings").
  expect(resolve('{{key:appSettings.currency}}')).toBe('USD');
  // A saved value hides the data tree's value of the same name; a layer pin reads one layer.
  data.set('users', { alice: { name: 'Saved Alice' } });
  expect(resolve('{{users.alice.name}}')).toBe('Saved Alice');
  expect(resolve('{{data:users.alice.name}}')).toBe('Alice');
  expect(resolve('{{env:PLAYBLOCKS_DEMO_PORT}}')).toBe(process.env.PLAYBLOCKS_DEMO_PORT);
});

test('nothing found, defaults and required', async () => {
  // Nothing found is null, never a guess.
  expect(resolve('{{users.carol.name}}')).toBe(null);
  // Two defaults: one for missing or null, one for empty.
  expect(resolve('{{key:$default(appSettings.nickname, "Guest")}}')).toBe('Guest');
  expect(resolve('{{key:$ifEmpty(appSettings.motto, "(none)")}}')).toBe('(none)');
  expect(() => resolve('{{$required(users.carol.name)}}')).toThrow();
  // First-of functions (prefixes like key: stand alone; inside a query, use the tree path).
  expect(resolve('{{$firstNonNull(users.carol.name, users.bob.name)}}')).toBe('Bob');
  expect(resolve('{{$firstNonBlank(settings.motto, "fallback")}}')).toBe('fallback');
  // Bad syntax is an error, not null.
  expect(() => resolve('{{catalog.products[}}')).toThrow();
});

test('ignore case, stored patterns, typed literals', async () => {
  // Keys match exactly; $key(...) ignores case (two keys differing only by case would be an error).
  expect(resolve('{{$key(users, "ALICE").role}}')).toBe('admin');
  // A pattern kept as text becomes a regular expression with $regex.
  data.set('note', 'See Case 12-34 for details');
  expect(resolve('{{$match(note, $regex(patterns.caseId)).groups}}')).toEqual(['12', '34']);
  // Literals: quotes are text, numbers and true/false/null keep their type.
  expect(resolve('{{42}}')).toBe(42);
  expect(resolve('{{"42"}}')).toBe('42');
  expect(resolve('{{[1, 2]}}')).toEqual([1, 2]);
  // Text around a template makes the whole value text.
  expect(resolve('Total: {{(1 + 1)}}')).toBe('Total: 2');
});

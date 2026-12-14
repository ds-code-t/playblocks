// The phrase vocabulary beyond the basics, and users and browsers (moved from PlayBlocks' own
// phrases.e2e.ts, Dan 2026-12-03), on the demo site's phrases page. Tests in this file run in
// order: the run store is written in one test and read in the next.
import { expect } from '@playwright/test';
import { actingAs, data, log, onPass, pb, registerCategory, resolve, test, walk } from 'playblocks';

const site = `http://127.0.0.1:${process.env.PLAYBLOCKS_DEMO_PORT}`;

test('history, tabs and dialogs', async ({ page }) => {
  await pb('navigate to the "Phrases" Page');
  await pb('click the "Open second" Link, then switch to the new Tab');
  await pb('ensure the title is "Second page"');
  await pb('switch to the previous Tab');
  await pb('ensure the title is "Main"');
  await pb('switch to the "Second" Tab');
  await pb('close the Tab');
  await pb('ensure the title is "Main"');
  await pb('click the "Alert me" Button');
  await pb('ensure the Dialog is "Saved!"');
  await pb('click the "Confirm me" Button and accept the Dialog');
  await pb('ensure the "yes" Text is visible');
  await pb('dismiss the next Dialog');
  await pb('click the "Confirm me" Button');
  await pb('ensure the "no" Text is visible');
  await pb('answer "Ava" to the next Dialog');
  await pb('click the "Prompt me" Button');
  await pb('ensure the "hi Ava" Text is visible');
  await pb('navigate to "' + site + '/phrases-second.html", then go back');
  await pb('ensure the title is "Main", then go forward, then reload the page');
  await pb('ensure the url ends with "/phrases-second.html"');
  void page;
});

test('frames, every, custom dropdowns, drag, keys, waits', async ({ page }) => {
  void page;
  await pb('navigate to the "Phrases" Page');
  await pb('wait for the Loading');
  await pb('in the "Payment" Frame, enter "4242" into the "Card" Textbox, then click the "Pay" Button');
  await pb('in the "Payment" Frame, ensure the "paid" Text is visible');
  await pb('ensure the Items count in the "Cart" List is 3');
  await pb('click every "Remove" Button');
  await pb('ensure no "Remove" Button exists');
  await pb('ensure the Items count in the "Cart" List is 0');
  await pb('select "Pear" from the "Fruit" Combobox');
  await pb('ensure the "Fruit" Combobox is "Pear"');
  await pb('click the "Details" Button, then ensure it is expanded');
  await pb('ensure the "Code" Textbox is required');
  await pb('click the "Code" Textbox, then enter "ab"');
  await pb('press "backspace" 1 times');
  await pb('ensure the "Code" Textbox is "a"');
  await pb('drag the "Card A" Text to the "Done" Region');
  await pb('ensure the "Done" Region is "dropped"');
  await pb('ensure the "Price" Text does not exist');
  await pb('ensure the Text starting with "$12" is visible');
  await pb('save the "$12.50" Text to the test as "price"');
  await pb('ensure "{{price}}" starts with "$"');
  await pb('save the Buttons count as "buttons"');
  await pb('ensure "{{buttons}}" is greater than 2');
  expect(await pb.test('the "Nope" Button is visible')).toBe(false);
  expect(await pb.test('the "Details" Button is visible')).toBe(true);
  expect(data.get('price')).toBe('$12.50');
  // A picture operand: found on a snapshot and screenshot, then clicked through an ordinary locator.
  // A query belongs in a type's definition (2026-12-13 01:01): the Red Button is defined by it.
  registerCategory('Red Button', { query: 'role=button AND paint~#d32f2f>60%' });
  await pb('click the Red Button');
  await pb('ensure the "red clicked" Text is visible');
});

test('users and browsers: separate entities, login names its app, user scope by level', async ({ page }) => {
  void page;
  await pb('navigate to "' + site + '/account.html"');
  await pb('ensure the "Signed out" Heading is visible');
  // A user is information; a browser is its own entity. Naming a user does not change the browser.
  await pb('User "Alice" opens a new Browser as "Shop A", then User "Alice" logs in to the "Shop" App');
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('User "Bob" opens a new Browser, then User "Bob" logs in to the "Shop" App');
  await pb('ensure the "Hello bob" Heading is visible');
  await pb('switch to the "Alice" Browser');
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('in the "Bob" Browser, ensure the "Hello bob" Heading is visible');
  await pb('switch to the 1st Browser, then ensure the "Signed out" Heading is visible');
  await pb('switch to the "Shop A" Browser, then ensure the title is "Account"');
  // The current user holds for its group, and the user of the level above comes back after it.
  await pb('User "Bob" ensures "{{user.name}}" is "Bob"');
  await actingAs('alice', async () => {
    await pb('ensure "{{user.name}}" is "Alice"');
  });
  await pb('ensure "{{user.name}}" is "Bob"');
});

test('a named step reused within the run restores what it left', async () => {
  await pb('User "Alice" opens a new Browser');
  await pb('User "Alice" logs in to the "Shop" App', {
    name: 'aliceLogin',
    reuse: 'run',
    check: 'navigate to "' + site + '/account.html", then ensure the "Hello alice" Heading is visible',
  });
  await pb('navigate to "' + site + '/account.html", then ensure the "Hello alice" Heading is visible');
});

test('the language: compare modes, lists, saving rules, return values, key: and step:, functions', async ({ page }) => {
  void page;
  await pb('navigate to the "Phrases" Page');
  // Compare modes from the quote style.
  data.set('hw', 'Hello   World');
  data.set('price', '12.50');
  data.set('near', 12.504);
  data.set('ab', 'a  b');
  await pb('ensure "{{hw}}" is "Hello World"');
  await pb('ensure "{{hw}}" loosely equals "hello world"');
  await pb('ensure "{{price}}" equals "12.5"');
  await pb('ensure "{{near}}" equals "12.5" within \'0.01\'');
  await expect(pb('ensure "{{ab}}" literally equals "a b"')).rejects.toThrow();
  // Explicit lists: all of (...) and any of (...).
  await pb('ensure all of (the "Alert me" Button and the "Confirm me" Button) are visible');
  await pb('ensure any of (the "Nope" Button and the "Alert me" Button) are visible');
  // Saving rules: flat history, one entry, single, constant, filter rules, insert, overwrite.
  data.set('two', [1, 2]);
  await pb('save "{{two}}" as "nums"');
  await pb('save "3" as "nums"');
  expect(resolve('{{nums}}')).toBe('3');
  expect(resolve('{{$all(nums)}}')).toEqual([1, 2, '3']);
  await pb('save "{{two}}" kept whole as "pair"');
  expect(resolve('{{pair}}')).toEqual([1, 2]);
  await pb('save "a" kept constant as "env"');
  await expect(pb('save "b" as "env"')).rejects.toThrow(/constant/);
  data.set('mixed', ['1', 'x', '2']);
  await pb('save "{{mixed}}" keeping numbers only as "digits"');
  expect(resolve('{{$all(digits)}}')).toEqual(['1', '2']);
  data.set('blank', { names: [] });
  await pb('save "{{blank}}" as "order"');
  await pb('insert "Ada" into "order.names"');
  expect(resolve('{{order.names}}')).toEqual(['Ada']);
  await pb('set "nums" to "9"');
  expect(resolve('{{$all(nums)}}')).toEqual(['9']);
  // Return values: a named step gives its $RETURN; key: runs it, step: runs a sentence inline.
  await pb('return "{{(40 + 2)}}"', { name: 'answer' });
  expect(resolve('{{answer}}')).toBe(42);
  await pb('save "{{key:answer}}" as "a2"');
  expect(resolve('{{a2}}')).toBe(42);
  await pb('save "{{step:return \\"inline\\"}}" as "a3"');
  expect(resolve('{{a3}}')).toBe('inline');
  // A project function from blocks/.
  data.set('hi', 'hi');
  expect(resolve('{{$shout(hi)}}')).toBe('HI!');
  // The page as data: a snapshot's elements, queried with JSONata.
  await pb('save {{page: $count(elements[role="button" and name="Remove"])}} as "removes"');
  expect(resolve('{{removes}}')).toBe(3);
  // A dynamic step: the template supplies the verb.
  data.set('verb', 'click');
  await pb('{{verb}} the "Alert me" Button', { dynamic: true });
  await pb('ensure the Dialog is "Saved!"');
  // The run store: shared by every test and worker in this run.
  await pb('save "shared-1" to the run as "sharedId"');
});

test('the run store is read in another test', async () => {
  expect(resolve('{{run:sharedId}}')).toBe('shared-1');
});

test('failures: soft checks, walk with run-condition groups, try', async ({ page }) => {
  void page;
  await pb('navigate to the "Phrases" Page');
  const seen: string[] = [];
  expect(await log('try Nope', () => pb('ensure the "Nope" Button is visible', { timeout: 300 }), { name: 'tryNope', ifItFails: 'ignore' })).toBe(false);
  expect(resolve('{{tryNope}}')).toBe(false);
  expect(resolve('{{tryNope.$status}}')).toBe('failed');
  await pb('ensure the "Alert me" Button is visible', { name: 'checkAlert' });
  expect(resolve('{{checkAlert.$status}}')).toBe('passed');
  await onPass(async () => {
    seen.push('pass');
  });
  await walk(async () => {
    await pb('ensure the "Gone" Button is visible', { timeout: 300 }).catch(() => {});
  }).catch(() => {});
  void seen;
});

test('a navigate step opens a browser when none is open; others say there is none', async () => {
  await pb('navigate to the "Account" Page');
  await pb('ensure the "Signed out" Heading is visible');
  await pb('log "the account page is open"');
  await expect(pb('fail the step with "this fails the step"')).rejects.toThrow(/this fails the step/);
});

// A named step reused within the run keeps its result in the public output folder.
test('the reused step left its saved result for later tests', async () => {
  const { existsSync } = await import('node:fs');
  expect(existsSync('playblocks-results/.reuse/aliceLogin.json')).toBe(true);
});

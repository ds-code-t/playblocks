// Reserved objects (Dan, 2026-12-03, locked): JSONata variables in capitals. $INITIATOR is the
// machine and the run, worked out once; $BROWSERS and $BROWSER are live (kept 250 ms, the
// liveCache setting). A project adds its own with defineConstant and defineLive.
import { expect } from '@playwright/test';
import { defineConstant, defineLive, pb, resolve, test } from 'playblocks';

defineConstant('BUILD', () => ({ version: '1.2', channel: 'beta' }));
let reads = 0;
defineLive('COUNTER', () => ++reads, { cache: 0 });

test('the system, the browsers and a project constant read like any other value', async () => {
  await pb('ensure "{{$INITIATOR.os.name}}" is not ""');
  await pb('ensure "{{$INITIATOR.run.startedAt}}" is not ""');
  await pb('navigate to the "Account" Page');
  await pb('ensure "{{$BROWSER.tab.title}}" is "Account"');
  await pb('User "Alice" opens a new Browser as "Alice main"');
  await pb('ensure "{{$count($BROWSERS)}}" is "2"');
  await pb('ensure "{{$BROWSERS[name = \'Alice main\'].owner}}" is "alice"');
  // $BROWSER is the browser in focus: the one just opened, until a switch.
  await pb('ensure "{{$BROWSER.name}}" is "Alice main"');
  await pb('switch to the 1st Browser, then ensure "{{$BROWSER.name}}" is "b1"');
  await pb('ensure "{{$BUILD.version}}" is "1.2"');
  await pb('save "{{$COUNTER}}" as "first"');
  await pb('save "{{$COUNTER}}" as "second"');
  expect(Number(resolve('{{second}}'))).toBeGreaterThan(Number(resolve('{{first}}')));
});

test('a reserved name is defined once, in capitals', () => {
  expect(() => defineConstant('INITIATOR', () => 1)).toThrow(/PlayBlocks' own/);
  expect(() => defineLive('cart', () => 1)).toThrow(/capitals/);
  expect(() => defineConstant('BUILD', () => 2)).toThrow(/already defined/);
});

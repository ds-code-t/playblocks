// Users are information; browsers are their own entities. Login and navigation name their target.
import { expect } from '@playwright/test';
import { log, pb, resolve, test } from 'playblocks';

test('users, their browsers, and logging in to an app', async () => {
  // A navigate step opens a browser when none is open.
  await pb('navigate to the "Account" Page');
  await pb('ensure the "Signed out" Heading is visible');
  // Each user gets their own browser; logging in runs the app's login steps (data/apps/shop.yaml)
  // with what is known of that user (profiles/default/users/alice.ts).
  await pb('User "Alice" opens a new Browser as "Alice main", then User "Alice" logs in to the "Shop" App');
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('User "Bob" opens a new Browser, then User "Bob" logs in to the "Shop" App');
  await pb('ensure the "Hello bob" Heading is visible');
  // Switch by owner, by name, or by order; or check in another browser without switching.
  await pb('switch to the "Alice" Browser, then ensure the "Hello alice" Heading is visible');
  await pb('in the "Bob" Browser, ensure the "Hello bob" Heading is visible');
  await pb('switch to the 1st Browser, then ensure the "Signed out" Heading is visible');
  await pb('switch to the "Alice main" Browser, then ensure the title is "Account"');
  // Who acts goes by the blocks: a line sets it for its group, a block for what is in it.
  await pb('User "Bob" ensures "{{$USER.name}}" is "Bob"');
  await log(
    'as Alice',
    async () => {
      await pb('ensure "{{$USER.name}}" is "Alice"');
    },
    { type: 'container', profile: { user: 'Alice' } },
  );
  await pb('ensure "{{$USER.name}}" is "Bob"');
});

test('what is known of a user: written in its file, kept in the data, or worked out by code', async () => {
  await pb('User "Guest" ensures "{{$USER.greeting}}" is "Hello Guest"');
  await pb('ensure "{{$USERS.Alice.role}}" is "admin", then ensure "{{$USERS.Bob.role}}" is "viewer"');
  await pb('User "New buyer" ensures "{{$USER.email}}" starts with "buyer-"');
  // Worked out once in a test, so it stays the same buyer.
  await pb('save "{{$USER.email}}" as "email", then ensure "{{email}}" is "{{$USER.email}}"');
  // `I` is the person running the test, who is no user.
  await pb('I ensure "{{email}}" is not ""');
  expect(resolve('{{$USER.email}}')).toBe(null);
});

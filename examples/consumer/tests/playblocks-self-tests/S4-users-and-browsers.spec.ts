// Users are information; browsers are their own entities. Login and navigation name their target.
import { actingAs, pb, test } from 'playblocks';

test('users, their browsers, and logging in to an app', async () => {
  // A navigate step opens a browser when none is open.
  await pb('navigate to the "Account" Page');
  await pb('ensure the "Signed out" Heading is visible');
  // Each user gets their own browser; logging in runs the app's login steps (data/apps/shop.yaml)
  // with that user's data (data/users/alice.yaml).
  await pb('User "Alice" opens a new Browser as "Alice main", then User "Alice" logs in to the "Shop" App');
  await pb('ensure the "Hello alice" Heading is visible');
  await pb('User "Bob" opens a new Browser, then User "Bob" logs in to the "Shop" App');
  await pb('ensure the "Hello bob" Heading is visible');
  // Switch by owner, by name, or by order; or check in another browser without switching.
  await pb('switch to the "Alice" Browser, then ensure the "Hello alice" Heading is visible');
  await pb('in the "Bob" Browser, ensure the "Hello bob" Heading is visible');
  await pb('switch to the 1st Browser, then ensure the "Signed out" Heading is visible');
  await pb('switch to the "Alice main" Browser, then ensure the title is "Account"');
  // The current user holds for its level; the level above gets its own back afterwards.
  await pb('User "Bob" ensures "{{user.name}}" is "Bob"');
  await actingAs('alice', async () => {
    await pb('ensure "{{user.name}}" is "Alice"');
  });
  await pb('ensure "{{user.name}}" is "Bob"');
});

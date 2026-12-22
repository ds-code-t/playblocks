// The Portal app's flows: "values" works values out when it runs (here: the user for
// the environment), and "log in" is what `log in to the "Portal" App` runs.
import { flow, pb } from 'playblocks';

export const values = flow('values', async () => ({
  environment: process.env.PLAYBLOCKS_DEMO_ENV ?? 'qa',
  account: process.env.PLAYBLOCKS_DEMO_ENV === 'dev' ? 'dev-user' : 'qa-user',
}));

export const logIn = flow('log in', { inputs: { account: { kind: 'text' } } }, async () => {
  await pb('enter "{{account}}" into the "User" Textbox, then click the "Sign in" Button');
});

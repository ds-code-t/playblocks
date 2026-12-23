// Or code works it out, when a step first reads it: each test has a new buyer of its own.
import { cache, define, generate } from 'playblocks';

export default define('user', 'New buyer', {
  about: 'Somebody who was never here before.',
  values: cache.oncePerTest(async (at) => {
    const id = generate.guid({ length: 8, dashes: false })(at);
    return { role: 'buyer', email: `buyer-${id}@example.com` };
  }),
});

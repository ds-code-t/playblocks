// What is known of a user may stand in the data: this one's is data/users/alice.yaml.
import { define } from 'playblocks';

export default define('user', 'Alice', {
  about: 'An admin of the shop.',
  example: 'User "Alice" logs in to the "Shop" App',
  values: '{{users.alice}}',
});

import { define } from 'playblocks';

export default define('user', 'Bob', {
  about: 'Somebody who may only look.',
  values: '{{users.bob}}',
});

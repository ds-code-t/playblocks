// Or it stands right here. A value may be a reference, or code, like any other.
import { define } from 'playblocks';

export default define('user', 'Guest', {
  about: 'Anybody with no account.',
  values: { role: 'guest', locale: 'en-GB', greeting: 'Hello {{$USER.name}}' },
});

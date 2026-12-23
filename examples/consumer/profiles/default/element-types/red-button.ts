// A type found by how it looks: a query is written here, never in a step.
import { define } from 'playblocks';

export default define('element type', 'Red Button', {
  about: 'A button that is mostly painted red.',
  query: 'role=button AND paint~#d32f2f>40%',
});

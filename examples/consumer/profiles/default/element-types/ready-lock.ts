import { define } from 'playblocks';

export default define('element type', 'Ready Lock', {
  about: 'The Locked button, once it is enabled.',
  query: 'role=button AND NOT css=[disabled] AND text=Locked',
  formsConfirmed: true,
});

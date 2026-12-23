import { define } from 'playblocks';

export default define('element type', 'Form Button', {
  about: 'The Save or the Locked button of the form.',
  query: 'role=button[name="Save"] OR role=button[name="Locked"]',
});

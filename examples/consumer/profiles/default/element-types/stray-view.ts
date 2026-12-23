import { define } from 'playblocks';

export default define('element type', 'Stray View', {
  about: 'A View button that stands outside the orders table.',
  query: 'role=button[name="View"] AND NOT the "Orders" Table >> role=button',
  formsConfirmed: true,
});

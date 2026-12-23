import { define } from 'playblocks';

export default define('element type', 'Row Action', {
  about: 'A button in the orders table, the ones that delete left out.',
  query: 'the "Orders" Table >> role=button AND NOT text=Delete',
  formsConfirmed: true,
});

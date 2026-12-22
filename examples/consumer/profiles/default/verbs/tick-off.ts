// A verb of the project's own: the steps it runs, `it` what it acts on. Steps write it as any verb
// (`tick off the "Bread" List Item`).
import { define } from 'playblocks';

export default define('verb', 'tick off', {
  about: 'Marks an item of a list as done.',
  example: 'tick off the "Bread" List Item',
  uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
  way: 'click the Checkbox in it, then ensure it is checked',
});

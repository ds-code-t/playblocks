// A step of the project's own, done by code. Steps write it with what fills each slot in parentheses:
// '(send (the Row containing "A-2") by (express))'.
import { define, pb } from 'playblocks';

export default define('custom step', 'send (order: Row) by (speed: standard/express)', {
  about: 'Opens an order, picks how fast it goes, and gives its number.',
  example: `'(send (the Row containing "A-2") by (express))'`,
  inputs: {
    order: { help: 'The order, a row of the orders table.' },
    speed: { help: 'How fast it goes.' },
  },
  gives: 'text',
  run: async ({ speed }) => {
    await pb('click the "View" Button in {{order}}');
    await pb(`click the "${speed === 'express' ? 'Express' : 'Standard'}" Radio`);
    return pb('get the 1st Cell in {{order}}');
  },
});

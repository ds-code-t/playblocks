import { define } from 'playblocks';

export default define('element type', 'Red Note', {
  about: 'A note written in red.',
  query: 'css=p >> css=span AND fg~#c62828<5',
  formsConfirmed: true,
});

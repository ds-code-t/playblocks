import { define } from 'playblocks';

export default define('element type', 'Blue Total', {
  about: 'The total, when it is written in blue.',
  query: 'css=#total AND fg~blue<5',
  formsConfirmed: true,
});

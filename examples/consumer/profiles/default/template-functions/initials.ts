// A function of the project's own for templates: {{$initials("Ada Lovelace")}} is AL.
import { define } from 'playblocks';

export default define('template function', 'initials', {
  about: 'The first letter of each word, in capitals.',
  example: '$initials("Ada Lovelace")',
  inputs: {
    text: { kind: 'text', help: 'A name' },
  },
  gives: 'text',
  run: ({ text }) =>
    String(text)
      .split(/\s+/)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join(''),
});

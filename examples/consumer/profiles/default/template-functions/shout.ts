import { define } from 'playblocks';

export default define('template function', 'shout', {
  about: 'The text in capitals, with an exclamation mark.',
  inputs: {
    text: { kind: 'text' },
  },
  run: ({ text }) => `${String(text).toUpperCase()}!`,
});

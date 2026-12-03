// A project function: used inside templates as $initials(...).
import { defineFunction } from 'playblocks';

defineFunction(
  'initials',
  {
    help: 'The first letter of each word, in capitals.',
    params: [{ name: 'text', type: 'text', help: 'A name' }],
    returns: 'text',
  },
  (text: string) =>
    String(text)
      .split(/\s+/)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join(''),
);

// A value type of the project's own: the ways it is written, and what it reads.
import { define } from 'playblocks';

export default define('value type', 'case-id', {
  about: "A case's number as the letters write it.",
  plural: 'case-ids',
  writings: ['Case (?<office>\\d+)-(?<number>\\d+)'],
  members: {
    office: 'number',
    number: 'number',
  },
  reads: {
    'Case 12-34': 'Case 12-34',
  },
  refuses: {
    '12-34': 'case-id',
  },
});

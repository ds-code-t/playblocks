// An adverb of the project's own whose meaning is code. The file is read without being run, so the
// Workbench and agents know the word; a run imports it the first time a step says it.
import { define } from 'playblocks';

const bare = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

export default define('adverb', 'accent-blindly', {
  about: 'Compares text with its accents left out: café is cafe.',
  example: 'ensure the "City" Textbox text accent-blindly equals "Zurich"',
  tags: ['comparing'],
  appliesTo: { comparison: '' },
  meaning: {
    compare: (have: string, want: string, _word: string, plain: (a: string, b: string) => boolean) =>
      plain(bare(have), bare(want)),
  },
});

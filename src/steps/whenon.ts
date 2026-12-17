/**
 * What a whenever line watches for (principle 25: the one table). Each moment: how it is written
 * (`words`, with … where its span, signal or passes go), the tag of the grammar's when template that
 * reads it, the hook it runs as when it is a moment of a step or a phrase, and what else it takes.
 * The line's reader, its writer, the runner and the editor's whenever block all read it.
 */
export const WHENEVER_ON = [
  { on: 'step starts', words: 'a step starts', when: 'stepstarts', hook: 'beforeStep' },
  { on: 'step ends', words: 'a step ends', when: 'stepends', hook: 'afterStep' },
  { on: 'phrase starts', words: 'a phrase starts', when: 'phrasestarts', hook: 'beforePhrase' },
  { on: 'phrase ends', words: 'a phrase ends', when: 'phraseends', hook: 'afterPhrase' },
  { on: 'page load', words: 'the page loads', when: 'pageloads' },
  { on: 'page change', words: 'the page changes', when: 'pagechanges' },
  { on: 'url change', words: 'the address changes', when: 'addresschanges' },
  { on: 'page blocked', words: 'the page is blocked', when: 'pageblocked' },
  { on: 'every', words: 'every …', takes: 'span' },
  { on: 'signal', words: 'a signal shows', takes: 'signal' },
  { on: 'step time', words: 'a step takes over …', when: 'steptime', takes: 'span' },
  { on: 'test time', words: 'the test takes over …', when: 'testtime', takes: 'span' },
  { on: 'loop', words: 'a loop runs over … passes', takes: 'passes' },
] as const;

/** What a whenever line watches for. */
export type WheneverOn = (typeof WHENEVER_ON)[number]['on'];

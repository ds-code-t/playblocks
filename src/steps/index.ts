// Reusable steps: sentences passed to pb(), parsed with PlayBlocks' own grammar and run
// on Playwright locators inside test.step.
export { expect, type StepFixtures, test } from './fixture.ts';
export {
  joinPhrases,
  PHRASES,
  phraseTable,
  type Phrase,
  type Plan,
  parseSentence,
  registerSentence,
  splitPhrases,
  type StepAction,
  type Target,
  type Verb,
} from './grammar.ts';
export { ops } from './ops.ts';
export { compileQuery, engineSource, registerEngine } from './pagequery.ts';
export {
  currentPage,
  defineStep,
  locate,
  locateQuery,
  type PbOptions,
  pb,
  revealLocator,
  runSentence,
  type StepContext,
  type StepMode,
  usePage,
} from './run.ts';

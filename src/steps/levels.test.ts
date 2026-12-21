// The level each way of doing a verb needs, and so each phrase: read from real plans.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';
import { browserNeeds } from './levels.ts';

const needs = (line: string) => parseSentence(line).actions.map(browserNeeds);

test('a phrase in a browser page needs its own way and what finding a thing needs', () => {
  // Finding a thing reads the frame from outside; Playwright holds it in its isolated world.
  assert.deepEqual(needs('click the "Go" Button'), ['isolated']);
  // The page's clock is a script in the page's own world.
  assert.deepEqual(needs('set the Clock to "2026-01-01T09:00:00Z"'), ['page']);
  assert.deepEqual(needs('ensure the title is "Home"'), ['outside']);
  assert.deepEqual(needs('navigate to "https://example.com"'), ['outside']);
  assert.deepEqual(needs('log "hi"'), ['outside']);
  // An answer made up changes what the app gets; going offline is what a person's network does.
  assert.deepEqual(needs('answer "/api/orders" with "{}"'), ['anything']);
  assert.deepEqual(needs('go offline'), ['outside']);
});

test("a check about the past needs the change feed's isolated observer, beyond finding its thing", () => {
  const [a] = parseSentence('ensure the "Saved" Toast was visible').actions;
  assert.equal(a.tense, 'past');
  assert.equal(browserNeeds({ ...a, target: undefined }), 'isolated');
});

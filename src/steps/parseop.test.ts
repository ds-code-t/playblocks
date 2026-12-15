// The parse reply an agent reads (field trial 2026-12-04; Dan, voice, 17:40): a quoted part is a
// `value` with its quote kind, its matching rule and its role, never the internal `exact`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';
import { readableActions } from './ops.ts';

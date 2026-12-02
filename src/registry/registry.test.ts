import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODULE } from './index.ts';

test('module loads', () => assert.equal(MODULE, 'registry'));

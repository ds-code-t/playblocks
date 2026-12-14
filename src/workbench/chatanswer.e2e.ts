// Grok GUI finding 7 (2026-12-14): an answer clicked in the Workbench's Chat must reach the agent
// as an event, also when the question arrived while Chat was collapsed (the question chip).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('an answer clicked in Chat after the question chip reaches events.wait', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  const page = await browser.newPage();
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.layout', '--chat', '{"collapsed":true}');
  const asked = await agent('ask', 'Which account?', '--choices', 'A,B');
  await page.locator('#question-chip').click();
  await page.locator(`[data-qid="${asked.id}"][data-answer="A"]`).click();
  const got = await agent('events.wait', '--after', '0', '--types', 'answer', '--timeout', '5000');
  const events = (got.events ?? []) as { type: string; id?: string; value?: unknown }[];
  assert.deepEqual(
    events.filter((e) => e.id === asked.id).map((e) => e.value),
    ['A'],
    JSON.stringify({ got, errors }),
  );
  assert.deepEqual(
    errors.filter((e) => /chat\.answer/.test(e)),
    [],
  );
});

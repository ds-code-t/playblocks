// The guide for the AI agents (and people) working in a project that uses PlayBlocks (Dan,
// 2026-12-03, locked: "focus on the instructions given to consumer projects, especially the AI
// agents"). `playblocks agents guide` prints it; `--write` puts it in the project's AGENTS.md,
// between markers, so it can be updated without touching the rest of that file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineOp } from '../registry/index.ts';

export const AGENT_GUIDE = `## PlayBlocks

This project tests its app with PlayBlocks: Playwright tests whose steps are plain sentences.
Specs stay ordinary Playwright files; \`npx playwright test\` runs them anywhere.

### How a test reads

\`\`\`ts
import { test, pb, flow } from 'playblocks';

test('checkout', async ({ page }) => {
  await pb('navigate to the "Shop" Page');
  await pb('enter "{{user.email}}" into the "Email" Textbox, then click the "Sign in" Button');
  await pb('ensure the "Terms" Checkbox is checked, the "Pay" Button is enabled');
  await pb('save the "Order ID" Text as "orderId" to the test');
});
\`\`\`

- An element is \`the "Name" Category\` (Button, Link, Textbox, Checkbox, Dropdown, Heading, Text, Row, ...), optionally \`the 2nd ...\`, \`in the "Orders" Table, ...\`, \`under the "Ads" Heading, ...\`.
- A comma ends a phrase; a phrase with no verb takes the one before. "and" between two checks without a comma is an error that shows the fix.
- Lists go in parentheses, the last item after "and" or "or": \`click (the "Save" Button, or the "OK" Button)\`, \`ensure 5 is greater than (6, 5, or 4)\`.
- Values are \`{{name}}\` (data files, saved values, named steps' records) or JSONata (\`{{orders[status="open"].id}}\`). Reserved objects are capitals: \`{{$SYSTEM.os.name}}\`, \`{{$BROWSER.tab.title}}\`, \`{{$BROWSERS}}\`.
- \`... if visible\` / \`... if non-blank\` skips an action quietly; \`if <condition>, ...\`, \`else ...\`, \`repeat for every {{rows}}: ...\`; \`softly ...\` and \`try to ...\` change what a failure does.
- \`end this flow\`, \`end "Block name" returning {{x}}\`, \`end the test as soft failed because "..."\`.
- Saving: \`save "{{x}}" as "k"\` (history), \`as a single value\`, \`as a constant\`, \`as a secret\` (masked everywhere), \`keeping the last 3\`, \`requiring non-blank\`.
- A named step (\`pb(sentence, { name: 'Pay' })\`) has a record: \`{{Pay.$status}}\`, \`$passed\`, \`$RETURN\`, \`$error.message\`, \`$error.kind\` (not-found, not-visible, not-enabled, covered, timed-out, check-failed, error).
- Hooks: \`settings({ hooks: { afterPhrase: { screenshot: { when: { position: 'last' } } }, afterStep: { onFail: { step: 'log "failed"', if: '{{$HOOK.failed}}' } } } })\`; by name, \`name: 'off'\` switches one off, \`inherit: false\` empties a moment; \`{{$HOOK}}\` says where a hook is. Workbench-only items (audit, pause) are skipped on plain runs; never put work a test depends on into a Workbench-only item.
- Flows (\`flows/\`, \`flow('Checkout', fn, { defaults, sets })\`) are called by name: \`run "Checkout" with "admin"\`.
- \`playblocks phrases\` (or the phrases tool) lists every phrase with an example; \`playblocks parse "<sentence>"\` checks one without running it.

### Working as an agent

- Tools: the MCP server lists the common tools; \`ops\` lists every operation and \`op\` runs any of them by name. Every reply is \`{ok, items, err}\`; on an error, read \`err.fix\` first.
- Look before acting: \`open\` a URL, \`snap\` for an outline with refs (n12), \`find\` to check what a description matches, then \`act\` or \`step\`.
- Speed or accessibility of part of a test: switch the audit on for that block (\`{ settings: { audit: 'on' } }\`, or "Audit this block" in the Workbench) and run it from the Workbench (\`test --workbench\`): Lighthouse audits that block, and the report is in the run record. Plain runs ignore it. For a one-off look at a page, use the \`audit\` tool.
- A test failed: \`records_diagnosis <record>\` gives its diagnosis.md and any failure recording (\`--perf\` adds Chrome's performance findings). For a failure that is hard to reproduce, run it again with \`PLAYBLOCKS_DIAGNOSIS=full\` (or \`settings({ diagnosis: 'full' })\` on the block): the last seconds of the screen, slow work and the accessibility view are saved when it fails. It is off by default; switch it on only for that.
- When something goes wrong, read before guessing: \`watch\` (console, errors, network with bodies, page issues such as CORS, dialogs, DOM changes, the person's input), \`diagnose\` for a failed step, \`runs_log\` for every step of the last run with the values it used, \`records_errors\` for failures across runs, \`vitals\` for load timings and Web Vitals, \`audit\` for a Lighthouse report (scores and what to fix first; 10 to 30 s).
- Run tests with \`test\` (\`rows\` for table rows, \`project\` for Playwright projects); a test of yours should leave the project as it found it.
- Change specs as text or with \`spec_open\` / \`spec_save\` (the same model the Workbench edits). Keep sentences in the grammar; put reusable steps in flows.

### Working with the person

The person may be watching in the Workbench (\`npx playblocks workbench\`). Talk to them there rather than guessing:

- \`chat_send\` / \`chat_wait\` / \`chat_read\` for messages; \`ask\` for a question with choices (it returns an id at once; the answer comes as an event).
- \`point\` asks them to click an element; \`guide_walkthrough\` takes them through steps on the page (a spotlight, a numbered card, a blinking caret where to type, and "Do it for me"); \`guide_place\` shows highlights, arrows, labels, a pretend cursor.
- \`events_wait\` gathers everything they did (steps done, answers, chat) in one call.

### The Workbench, panel by panel

- **Header**: Steps | Picture (blocks, or the saved page of each step), Save, Code, Query, Map (tests and flows as a graph), Profiles (the config's Playwright projects; your own headed, base URL and pace), Settings, Log (the last run on the blocks), Runs (one run, view only, saved page beside live), Split, the rows field, Run test.
- **Left**: specs, suites, data files, element categories.
- **Centre**: the blocks. A step is a block; values are pills (click to edit; drop steps on a pill to fold them into it). Right-click a step: Pause here (a breakpoint), disable, Make into a flow, test or service call.
- **Picture mode**: each page step's saved page with numbered markers; click an element to add a step; right-click for Mark as required or Check this page here; the flip-book plays the steps.
- **Right**: sessions, control, recording, the palette (elements picked on the page), references, and the chat.
`;

const START =
  '<!-- playblocks:start (written by `playblocks agents guide --write`; edit outside these markers) -->';
const END = '<!-- playblocks:end -->';

export const agentsGuide = defineOp({
  name: 'agents.guide',
  summary:
    "The guide for AI agents working in a project that uses PlayBlocks (how tests read, which tools to use, the Workbench's panels); --write puts it in AGENTS.md between markers",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { write: { type: 'boolean', desc: "write it into the project's AGENTS.md (its own section)" } },
  run(i: { write?: boolean }, ctx) {
    if (!i.write) return AGENT_GUIDE;
    const file = join(ctx.cwd, 'AGENTS.md');
    const block = `${START}\n${AGENT_GUIDE}${END}\n`;
    const was = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const at = was.indexOf(START);
    const end = was.indexOf(END);
    const next =
      at >= 0 && end > at
        ? `${was.slice(0, at)}${block}${was.slice(end + END.length).replace(/^\n/, '')}`
        : `${was}${was && !was.endsWith('\n\n') ? (was.endsWith('\n') ? '\n' : '\n\n') : ''}${block}`;
    writeFileSync(file, next);
    return { file: 'AGENTS.md', updated: at >= 0 };
  },
});

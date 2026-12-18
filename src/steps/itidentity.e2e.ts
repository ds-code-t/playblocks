// `it` is the same element by the one identity check (Dan, 2026-12-17 night review): the same live
// element first, then a real id, then its row's text keys; a pick by position is never run again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

const PAGE = `
  <label>Name <input data-testid="name" value="Bob"
    onchange="setTimeout(() => { const fresh = this.cloneNode(true); fresh.value = this.value; fresh.dataset.redrawn = '1'; this.replaceWith(fresh); }, 0)"></label>
  <label>Note <input id="note"></label>`;

test('"it" is the same element: kept while in the page, found again by its id when redrawn', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    // Typed into, then redrawn by the page (a new element with the same test id): "it" is found again
    // by its id.
    await runSentence(
      page,
      'enter "Robert" into the "Name" Textbox, then press "Tab", then enter "Ada" into it',
      {
        timeout: 3000,
      },
    );
    // Typed into the redrawn element (the one in the page now), not the one it replaced.
    assert.equal(await page.locator('[data-testid=name][data-redrawn]').inputValue(), 'BobRobertAda');
    assert.equal(await page.locator('#note').inputValue(), '');
  } finally {
    await browser.close();
  }
});

const ROWS = (onPick: string) => `
  <table><tbody id="b"></tbody></table>
  <script>
    let rows = ['Alice', 'Bob', 'Cara'];
    window.clicks = [];
    function draw() {
      document.getElementById('b').innerHTML = rows
        .map((r) => '<tr><td>' + r + '</td><td><button onclick="pick(\\'' + r + '\\')">Select</button></td></tr>')
        .join('');
    }
    function pick(r) { clicks.push(r); ${onPick}; draw(); }
    draw();
  </script>`;

test('"it" after a pick by position: the redrawn row is found by its text keys, never by position', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    // Each pick redraws the rows, the last one first: Bob moves from second to third, and "it" is
    // still Bob's button.
    const moved = await browser.newPage();
    await moved.setContent(ROWS('rows = [rows[2], rows[0], rows[1]]'));
    await runSentence(moved, 'click the 2nd "Select" Button, then click it', { timeout: 3000 });
    assert.deepEqual(await moved.evaluate(() => (window as any).clicks), ['Bob', 'Bob']);
    // A pick removes its row: "it" was removed, and the row now second is not clicked instead.
    const removed = await browser.newPage();
    await removed.setContent(ROWS('rows = rows.filter((x) => x !== r)'));
    await assert.rejects(
      runSentence(removed, 'click the 2nd "Select" Button, then click it', { timeout: 1500 }),
      /removed/,
    );
    assert.deepEqual(await removed.evaluate(() => (window as any).clicks), ['Bob']);
  } finally {
    await browser.close();
  }
});

test('a loop over rows the page redraws: each row once, found again by its text keys', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    // Every pick redraws every row (new elements), the last one first.
    const page = await browser.newPage();
    await page.setContent(ROWS('rows = [rows[2], rows[0], rows[1]]'));
    await runSentence(page, 'for every "Select" Button, click it', { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => (window as any).clicks), ['Alice', 'Bob', 'Cara']);
    // A row the pass before removed is skipped, not swapped for another.
    const removed = await browser.newPage();
    await removed.setContent(ROWS("rows = rows.filter((x) => x !== r && !(r === 'Alice' && x === 'Bob'))"));
    await runSentence(removed, 'for every "Select" Button, click it', { timeout: 3000 });
    assert.deepEqual(await removed.evaluate(() => (window as any).clicks), ['Alice', 'Cara']);
  } finally {
    await browser.close();
  }
});

const LISTS = `
  <section><h2>To do</h2><ul id="todo"></ul></section>
  <section><h2>Done</h2><ul id="done"></ul></section>
  <script>
    const lists = { todo: ['Ada', 'Bo'], done: ['Cy'] };
    window.moves = [];
    function draw() {
      for (const k of ['todo', 'done'])
        document.getElementById(k).innerHTML = lists[k]
          .map((n) => '<li data-testid="card-' + n + '"><span>' + n + '</span><button onclick="move(\\'' + n + '\\')">Move</button></li>')
          .join('');
    }
    function move(n) {
      const from = lists.todo.includes(n) ? 'todo' : 'done';
      const to = from === 'todo' ? 'done' : 'todo';
      lists[from] = lists[from].filter((x) => x !== n);
      lists[to] = [...lists[to], n];
      moves.push(n + ':' + to);
      draw();
    }
    draw();
  </script>`;

test('after a step on it, it is found where it is now: moved to another list and redrawn, by its test id', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(LISTS);
    await runSentence(page, 'click the 1st "Move" Button, then click it', { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => (window as any).moves), ['Ada:done', 'Ada:todo']);
  } finally {
    await browser.close();
  }
});

const PLAYER = (second: string) => `
  <section aria-label="Player" id="p"></section>
  <section aria-label="Other"><button>Play</button><button>Stop</button></section>
  <script>
    window.clicks = [];
    let playing = false;
    function draw() {
      document.getElementById('p').innerHTML =
        '<button onclick="clicks.push(this.textContent); playing = !playing; draw()">' + (playing ? 'Pause' : 'Play') + '</button>${second}';
    }
    draw();
  </script>`;

test('"it" is the only button of its section: Play redrawn as Pause is found again; with a second button it is not', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(PLAYER(''));
    await runSentence(page, 'in the "Player" Section, click the "Play" Button, then click it', {
      timeout: 3000,
    });
    assert.deepEqual(await page.evaluate(() => (window as any).clicks), ['Play', 'Pause']);
    const two = await browser.newPage();
    await two.setContent(PLAYER('<button>Next</button>'));
    await assert.rejects(
      runSentence(two, 'in the "Player" Section, click the "Play" Button, then click it', { timeout: 1500 }),
    );
    assert.deepEqual(await two.evaluate(() => (window as any).clicks), ['Play']);
  } finally {
    await browser.close();
  }
});

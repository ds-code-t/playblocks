import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret } from '../template/index.ts';
import type { WatchInput } from '../watch/index.ts';
import { subscribeCdp } from './cdpsession.ts';
import type { Session } from './sessions.ts';

test('a row of a DevTools event is masked while the secret in its address is whole, and cut between two words', async () => {
  addSecret('Zebru qvilt 48 mqrbza');
  const heard = new Map<string, (params: unknown) => void>();
  const client = { send: async () => undefined, on: heard.set.bind(heard) };
  const rows: WatchInput[] = [];
  const session = { page: {}, context: {}, cdp: client } as unknown as Session;
  await subscribeCdp(session, ['Network.requestWillBeSent'], (row) => rows.push(row));
  const tell = (url: string) => {
    heard.get('Network.requestWillBeSent')!({ request: { url } });
    return rows.at(-1)!.url;
  };
  const front = `https://shop.test/find?in=${'a'.repeat(145)}&q=`;
  assert.equal(tell(`${front}Zebru+qvilt+48+mqrbza`), `${front}******`);
  assert.equal(tell(`${front}one+more&page=${'b'.repeat(40)}`), `${front}one+more&page=…`);
  assert.equal(tell('https://shop.test/'), 'https://shop.test/');
});

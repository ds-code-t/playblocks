/* A run's flip book on a page of its own: `flip.html?run=<launch>/<folder>`, at the start, at the
 * failure (`&at=failure`), at a time (`&at=1840`, ms), at a step (`&step=3`) or at an entry of its log
 * (`&e=212`); `&show=entities` lists that kind of its log alone (several: `&show=saves,entities`). */
import './lib/views/flipbook.js';
import { recordSource } from './lib/views/source.js';

const $ = (s) => document.querySelector(s);
const ask = new URLSearchParams(location.search);
const site = await fetch('site.json')
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}));
if (site.label) {
  $('#strip').textContent = site.label;
  $('#strip').className = `strip strip-${site.mode}`;
  $('#strip').hidden = false;
}
const book = $('pb-flip-book');
book.source = recordSource();
const at =
  ask.get('at') === 'failure'
    ? 'failure'
    : ask.has('at')
      ? Number(ask.get('at'))
      : ask.has('step')
        ? { st: Number(ask.get('step')) }
        : ask.has('e')
          ? { e: Number(ask.get('e')) }
          : undefined;
const show = ask.get('show')?.split(',');
if (await book.open(ask.get('run') ?? '', { at, show })) $('#which').textContent = book.run.test?.msg ?? '';
document.body.dataset.ready = '1';

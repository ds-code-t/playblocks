// The doers of a browser's own controls: going to an address (or a named App or Page), back,
// forward, and reloading. A surface with no browser page refuses them, naming what they need.
import { defineDoer, testSide } from './doers.ts';
import { pageControls } from './surface.ts';

// Each gives back nothing: what the browser answers (a response) is no value of the step's.
defineDoer('navigate to', async (a, k) => {
  const controls = pageControls(k.surface, a.word);
  if (!a.place) {
    await controls.goto(k.text(a.value, 'navigated to'));
    return;
  }
  const where = await testSide(k, a.word, `to a named ${a.place === 'app' ? 'App' : 'Page'}`).place(
    a.place,
    k.text(a.value),
  );
  await controls.goto(where.url);
  await where.arrived();
});
defineDoer('go back', async (a, k) => {
  await pageControls(k.surface, a.word).back();
});
defineDoer('go forward', async (a, k) => {
  await pageControls(k.surface, a.word).forward();
});
defineDoer('reload the page', async (a, k) => {
  await pageControls(k.surface, a.word).reload();
});

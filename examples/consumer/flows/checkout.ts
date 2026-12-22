// Flows that call other flows. A flow declares its inputs, each with the kind of value it is and a
// default where it has one, and a call fills them by name. Its steps read those, and what the test
// saved; what they save goes to the test too, unless the call gives the run a key. A sentence runs one
// the same way: run "Fill the name" passing "name" set to "Grace".
import { data, flow, pb, selector, settingsWithSources } from 'playblocks';

/** Fill the form: the innermost flow. */
export const fillName = flow('Fill the name', { inputs: { name: { kind: 'text' } } }, async ({ name }) => {
  await pb('enter "{{name}}" into the "Full name" Textbox');
  data.set('filled', name);
  return String(name).length;
});

/** Pick a size, then fill the name (a flow inside a flow). Size defaults to Small. */
export const chooseAndFill = flow(
  'Choose and fill',
  { inputs: { size: { kind: 'text', default: 'Small' }, name: { kind: 'text' } } },
  async ({ size, name }) => {
    await pb('select "{{size}}" from the "Size" Dropdown');
    const n = await fillName({ name });
    return { size, letters: n };
  },
);

/** The whole checkout: two levels of flows, then a submit. */
export const checkout = flow('Checkout', { inputs: { name: { kind: 'text' } } }, async ({ name }) => {
  await pb('navigate to the "Kitchen" Page');
  const chosen = await chooseAndFill({ size: 'Medium', name });
  await pb('click the "Submit" Button');
  return { ...chosen, submitted: true };
});

/**
 * Named sets of values: a call picks one by name, and what it passes goes over the set's. With
 * `test: true` the flow also runs as a top-level test, once per set (tests/flows.spec.ts registers them).
 */
export const greet = flow(
  'Greet',
  {
    inputs: { who: { kind: 'text' }, punctuation: { kind: 'text', default: '!' } },
    sets: { admin: { who: 'Alice' }, guest: { who: 'Guest' } },
    test: true,
  },
  async ({ who, punctuation }) => {
    await pb('navigate to the "Kitchen" Page');
    await pb('enter "Hello {{who}}{{punctuation}}" into the "Full name" Textbox');
    return `Hello ${who}${punctuation}`;
  },
);

/** A save made "to the test" inside a flow reaches the test that ran it, past the key its run has. */
export const noteOrder = flow('Note the order', { inputs: { order: { kind: 'text' } } }, async () => {
  await pb('save "{{order}}" as "own"');
  await pb('save "{{order}}" to the test as "noted"');
});

/** Views the order of the row it is given: a thing passed to a flow is the element itself. */
export const viewRow = flow('View the row', { inputs: { row: { kind: 'Row' } } }, async () => {
  await pb('click the "View" Button in {{row}}');
  return pb('return "{{row.text}}"');
});

/**
 * What a flow takes from its caller: its settings, unless it runs with its own; what the groups around
 * the call hold, only when the current context is passed; what the test saved, unless it is in isolation.
 */
export const readPause = flow('Read my pause', async () => ({
  pause: settingsWithSources().settings.stepPause,
  groupValue: data.get('onlyTheGroup') ?? null,
  testValue: data.get('ofTheTest') ?? null,
}));

/**
 * A named selector as a small flow: it returns a query, chosen afresh each time it is used (by app,
 * browser or environment). Used as @kitchen.viewButton.
 */
export const viewButton = selector('kitchen.viewButton', () =>
  process.env.PLAYBLOCKS_DEMO_WIDE === '1' ? 'role=button[name="View all"]' : 'role=button[name="View"]',
);

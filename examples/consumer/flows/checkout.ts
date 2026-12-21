// Flows that call other flows. A flow is a sealed container step: it
// declares its defaults, takes one map of named values from its caller, and sees nothing else
// of the caller's except through `parent`. Each is a named step in the report, holds its own
// values, and gives back a value its caller uses. A sentence runs one the same way:
// run "Fill the name" with {{({"name": "Grace"})}}.
import { data, flow, pb, selector, settingsWithSources } from 'playblocks';

/** Fill the form: the innermost flow. */
export const fillName = flow('Fill the name', async ({ name }) => {
  await pb('enter "{{name}}" into the "Full name" Textbox');
  data.set('filled', name);
  return String(name).length;
});

/** Pick a size, then fill the name (a flow inside a flow). Size defaults to Small. */
export const chooseAndFill = flow(
  'Choose and fill',
  async ({ size, name }) => {
    await pb('select "{{size}}" from the "Size" Dropdown');
    const n = await fillName({ name });
    return { size, letters: n };
  },
  { defaults: { size: 'Small' } },
);

/** The whole checkout: two levels of flows, then a submit. */
export const checkout = flow('Checkout', async ({ name }) => {
  await pb('navigate to the "Kitchen" Page');
  const chosen = await chooseAndFill({ size: 'Medium', name });
  await pb('click the "Submit" Button');
  return { ...chosen, submitted: true };
});

/**
 * Named sets of defaults: a call picks one by name; its own map still
 * overrides single values. With `test: true` the flow also runs as a top-level test, once per set
 * (tests/flows.spec.ts registers them).
 */
export const greet = flow(
  'Greet',
  async ({ who, punctuation }) => {
    await pb('navigate to the "Kitchen" Page');
    await pb('enter "Hello {{who}}{{punctuation}}" into the "Full name" Textbox');
    return `Hello ${who}${punctuation}`;
  },
  {
    defaults: { punctuation: '!' },
    sets: { admin: { who: 'Alice' }, guest: { who: 'Guest' } },
    test: true,
  },
);

/** A save made "to the test" inside a flow reaches the test that ran it; the flow's own values stay sealed. */
export const noteOrder = flow('Note the order', async () => {
  await pb('save "{{order}}" to the test as "noted"');
});

/**
 * The run block's toggles: a flow brings its caller's settings by
 * default ("without my settings" leaves them out); "as if nested" passes saved values too.
 */
export const readPause = flow('Read my pause', async () => ({
  pause: settingsWithSources().settings.stepPause,
  callerValue: data.get('onlyTheCaller') ?? null,
}));

/**
 * A named selector as a small flow: it returns a query, chosen afresh each time it is used (by app,
 * browser or environment). Used as @kitchen.viewButton.
 */
export const viewButton = selector('kitchen.viewButton', () =>
  process.env.PLAYBLOCKS_DEMO_WIDE === '1' ? 'role=button[name="View all"]' : 'role=button[name="View"]',
);

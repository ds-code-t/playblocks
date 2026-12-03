// Flows that call other flows. A flow is a sealed container step (Dan, 2026-12-03, locked): it
// declares its defaults, takes one map of named values from its caller, and sees nothing else
// of the caller's except through `parent`. Each is a named step in the report, holds its own
// values, and gives back a value its caller uses. A sentence runs one the same way:
// run "Fill the name" with {{ {"name": "Grace"} }}.
import { data, flow, pb } from 'playblocks';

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

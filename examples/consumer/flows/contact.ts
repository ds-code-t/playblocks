// Flows for the contact form on the Kitchen page: small, named sets of steps a test runs by name
// (run "Fill the contact" passing …) or calls from code. Each returns what its caller needs.
import { flow, pb } from 'playblocks';

/** Open the Kitchen page: every flow below starts from it. */
export const openKitchen = flow('Open the kitchen', async () => {
  await pb('navigate to the "Kitchen" Page');
});

/** Fill the name and the email; gives back the name entered. */
export const fillContact = flow(
  'Fill the contact',
  { inputs: { name: { kind: 'text' }, email: { kind: 'text', default: 'someone@example.com' } } },
  async ({ name, email }) => {
    await pb('enter "{{name}}" into the "Full name" Textbox');
    await pb('enter "{{email}}" into the "Email" Textbox');
    return name;
  },
);

/** Choose a size and how many; the size defaults to Medium. */
export const chooseOrder = flow(
  'Choose the order',
  { inputs: { size: { kind: 'text', default: 'Medium' }, quantity: { kind: 'number', default: 1 } } },
  async ({ size, quantity }) => {
    await pb('select "{{size}}" from the "Size" Dropdown');
    await pb('set the "Quantity" Spinbutton to "{{quantity}}"');
    return { size, quantity };
  },
);

/** Submit the form and check what it says back. */
export const submitContact = flow('Submit the contact', { inputs: { name: { kind: 'text' } } }, async () => {
  await pb('click the "Submit" Button');
  await pb('ensure the "submitted {{name}}" Text is visible');
  return true;
});

/** The whole form, built from the flows above (a flow made of flows). */
export const contactUs = flow(
  'Contact us',
  {
    inputs: {
      name: { kind: 'text' },
      email: { kind: 'text', default: 'someone@example.com' },
      size: { kind: 'text', default: 'Medium' },
    },
  },
  async ({ name, email, size }) => {
    await openKitchen();
    await fillContact({ name, email });
    const order = await chooseOrder({ size });
    await submitContact({ name });
    return { name, ...order };
  },
);

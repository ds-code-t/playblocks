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
  async ({ name, email }) => {
    await pb('enter "{{name}}" into the "Full name" Textbox');
    await pb('enter "{{email}}" into the "Email" Textbox');
    return name;
  },
  { defaults: { email: 'someone@example.com' } },
);

/** Choose a size and how many; the size defaults to Medium. */
export const chooseOrder = flow(
  'Choose the order',
  async ({ size, quantity }) => {
    await pb('select "{{size}}" from the "Size" Dropdown');
    await pb('set the "Quantity" Spinbutton to "{{quantity}}"');
    return { size, quantity };
  },
  { defaults: { size: 'Medium', quantity: '1' } },
);

/** Submit the form and check what it says back. */
export const submitContact = flow('Submit the contact', async ({ name }) => {
  await pb('click the "Submit" Button');
  await pb('ensure the "submitted {{name}}" Text is visible');
  return true;
});

/** The whole form, built from the flows above (a flow made of flows). */
export const contactUs = flow('Contact us', async ({ name, email, size }) => {
  await openKitchen({});
  await fillContact({ name, email });
  const order = await chooseOrder({ size });
  await submitContact({ name });
  return { name, ...order };
});

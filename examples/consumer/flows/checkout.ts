// Flows (components) that call other flows: each is a named step in the report, holds its own
// values, and gives back a value its caller uses. A flow takes the page first: that is how a
// sentence's `run "Fill the name" with "Grace"` calls it (the page, then the input).
import type { Page } from '@playwright/test';
import { component, data, pb } from 'playblocks';

/** Fill the form: the innermost flow. */
export const fillName = component('Fill the name', async (page: Page, name: string) => {
  await pb(`enter "${name}" into the "Full name" Textbox`, { page });
  data.set('filled', name);
  return name.length;
});

/** Pick a size, then fill the name (a flow inside a flow). */
export const chooseAndFill = component('Choose and fill', async (page: Page, size: string, name: string) => {
  await pb(`select "${size}" from the "Size" Dropdown`, { page });
  const n = await fillName(page, name);
  return { size, letters: n };
});

/** The whole checkout: two levels of flows, then a submit. */
export const checkout = component('Checkout', async (page: Page, name: string) => {
  await pb('navigate to the "Kitchen" Page', { page });
  const chosen = await chooseAndFill(page, 'Medium', name);
  await pb('click the "Submit" Button', { page });
  return { ...chosen, submitted: true };
});

// Flows for the Orders table and the details panel on the Kitchen page.
import { flow, pb } from 'playblocks';

/** View one order by its id (`A-1`, `A-2` …) and check the page says which. */
export const viewOrder = flow('View an order', { inputs: { order: { kind: 'text' } } }, async ({ order }) => {
  await pb('click the "View" Button near the "{{order}}" Element');
  await pb('ensure the "viewing {{order}}" Text is visible');
  return order;
});

/** Open the details panel unless it is open already. */
export const openDetails = flow('Open the details', async () => {
  await pb('if the "Extra details" Text is not visible then click the "More details" Button');
  await pb('ensure the "Extra details" Text is visible');
});

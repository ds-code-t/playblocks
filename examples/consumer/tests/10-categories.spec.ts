// Where an element type looks: a modal is found from inside a frame; with no Main Area, a button
// in a frame is found from outside it.
import { pb, test } from 'playblocks';

test('a modal is found from inside a frame; with no Main Area a button in the frame is found from outside', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Open modal" Button');
  // Inside the payment frame, the Settings modal on the main page is still found (anywhere).
  await pb('in the "Payment" Frame, ensure the "Settings" Modal is visible');
  await pb('click the "Close settings" Button');
  // No Main Area is defined: from the main page, the frame's "Pay" Button is found.
  await pb('click the "Pay" Button', { timeout: 2000 });
  await pb('in the "Payment" Frame, click the "Pay" Button');
});

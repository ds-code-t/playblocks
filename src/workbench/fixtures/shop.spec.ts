import { test, expect, pb, step, flow, data } from 'playblocks';

// Reusable login flow.
const login = flow('Log in', { inputs: { user: { kind: 'text' } }, box: true }, async () => {
  await pb('enter "{{user}}" into the "Email" Textbox');
  await pb('click the "Sign in" Button');
});

const customer = {
  "name": "Ava",
  "tags": ["vip"]
};

const envelope = `<GetCustomer><id>{{id}}</id></GetCustomer>`;

test.describe('shop', () => {
  test('checkout', async ({ page }) => {
    await page.goto('/');
    await login({ user: 'ava@example.com' });
    await pb("click the \"Add\" Button");
    for (const item of ['pen', 'ink']) {
      await pb('enter "{{item}}" into the "Search" Textbox');
    }
    if (data.get('vip')) {
      await pb('click the "Coupon" Link');
    } else {
      await pb('verify the "No coupon" Text');
    }
    await step('Pay', async () => {
      const total = await pb('save the "Total" Text as "total"');
      expect(total).toBeTruthy();
    });
    // custom code is kept as is
    const weird = [1, 2, 3]
      .map((x) => x * 2)
      .filter(Boolean);
    expect(weird.length).toBe(3);
  });
});

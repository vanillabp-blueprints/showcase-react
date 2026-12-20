import { expect, test } from './fixtures/login.ts';

const loginPathOfTheBackend = '/oauth2/authorization/keycloak';

test('AUTH-002 without a body of current-user the browser goes to the login', async ({ page }) => {
  const currentUser = page.waitForResponse((response) => response.url().endsWith('/gui/api/v1/app/current-user'));

  await page.goto('/');

  // Nobody is logged in: 200 without a body. The page leaves at once, so the body cannot be read
  // afterwards; its length says the same.
  const answer = await currentUser;
  expect(answer.status()).toBe(200);
  expect(await answer.headerValue('content-length')).toBe('0');
  await expect(page).toHaveURL(loginPathOfTheBackend);
});

test('AUTH-003 after the login the user interface shows the user', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(loginPathOfTheBackend);

  await page.getByRole('button', { name: 'jane' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner')).toContainText('ACME Business Cockpit');
  await expect(page.getByLabel('User logged in')).toHaveText('Jane');
});

test('AUTH-004 a later 401 sends the browser to the login', async ({ page, loginAs }) => {
  await loginAs('jane');
  // The login ends while the page loads: the backend answers the next request with 401.
  await page.route('**/gui/api/v1/app/info', (route) => route.fulfill({ status: 401 }), { times: 1 });

  await page.goto('/');

  await expect(page).toHaveURL(loginPathOfTheBackend);
  await expect(page.getByRole('heading', { name: 'Simulated login' })).toBeVisible();
  await expect(page.getByText(/error/i)).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

test('PKG-054 the end-to-end tests run against the one TypeScript simulator', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && consoleErrors.push(message.text()));
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  const appInformation = page.waitForResponse((response) => response.url().endsWith('/gui/api/v1/app/info'));

  // The browser opens the simulator, which passes the user interface through from the dev server.
  await page.goto('/');

  expect((await appInformation).status()).toBe(200);
  await expect(page.getByRole('banner')).toContainText('ACME Business Cockpit');
  await expect(page).toHaveTitle('Cockpit');
  expect(consoleErrors).toEqual([]);
});

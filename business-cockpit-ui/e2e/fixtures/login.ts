// A Playwright fixture that signs a test page in as one of the shared test users.
// The simulator sets its login cookie on `POST /dev-shell/user/{userId}`. The request goes
// through the page's own context, so the browser sends the cookie with every later request.
// A running cockpit backend has the same users in its Keycloak, each with its name as password.

import { expect, test as base, type Page } from '@playwright/test';
import { againstARunningCockpit, runningCockpitUrl } from './target.ts';

export type TestUserId = 'visitor' | 'officer' | 'jane' | 'mary' | 'john';

export interface LoginFixtures {
  loginAs: (userId: TestUserId) => Promise<void>;
  logout: () => Promise<void>;
}

// The login of the backend goes through the form of Keycloak and ends on the page asked for.
// Without its cookies the context has neither the login of the cockpit nor the one of Keycloak.
async function logInAtKeycloak(page: Page, userId: string) {
  await page.context().clearCookies();
  if (userId === '---') {
    return;
  }
  await page.goto('/');
  await page.locator('#username').fill(userId);
  await page.locator('#password').fill(userId);
  await page.locator('#kc-login').click();
  // The language an earlier test chose stays with the user until the settings are forgotten, so
  // the check names no text.
  await page.waitForURL((address) => address.origin === new URL(runningCockpitUrl!).origin);
  await expect(page.locator('header')).toBeVisible();
  // The start page loads the parts of the header. A test counts the files of the modules its page
  // asks for, so the start page must not go on loading them while the test runs.
  await page.goto('about:blank');
}

async function chooseUser(page: Page, userId: string) {
  if (againstARunningCockpit) {
    await logInAtKeycloak(page, userId);
    return;
  }
  const answer = await page.request.post(`/dev-shell/user/${encodeURIComponent(userId)}`);
  expect(answer.status(), `the simulator signs in ${userId}`).toBe(200);
}

// The simulator keeps the settings of a user while it runs, also between tests. A test that
// switches the language or the primary filter of a list would leave it for the next test. So every
// test starts with the defaults.
const settingsATestMayChange = [
  'bc:language',
  // The look CUST-002 chooses in the menu.
  'bc:theme',
  'bc:all-tasks:primaryFilter',
  'bc:my-tasks:primaryFilter',
  'bc:cases:primaryFilter',
  // The widths of the columns COL-022 resizes.
  'bc:columns:all-tasks:width:details:amount',
  'bc:columns:all-tasks:width:businessId',
];

async function forgetTheSettings(page: Page) {
  for (const key of settingsATestMayChange) {
    const answer = await page.request.delete(`/gui/api/v1/app/current-user/settings/${key}`);
    // The backend answers 404 for a setting the user never wrote; the simulator always 204.
    const answersOfForgetting = againstARunningCockpit ? [204, 404] : [204];
    expect(answersOfForgetting, `the cockpit forgets the setting ${key}`).toContain(answer.status());
  }
}

export const test = base.extend<LoginFixtures>({
  loginAs: async ({ page }, use) => {
    await use(async (userId) => {
      await chooseUser(page, userId);
      await forgetTheSettings(page);
    });
  },
  logout: async ({ page }, use) => {
    // The id '---' signs the current user out and removes the cookie.
    await use(() => chooseUser(page, '---'));
  },
});

export { expect };

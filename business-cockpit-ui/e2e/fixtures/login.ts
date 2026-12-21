// A Playwright fixture that signs a test page in as one of the shared test users.
// The simulator sets its login cookie on `POST /dev-shell/user/{userId}`. The request goes
// through the page's own context, so the browser sends the cookie with every later request.

import { expect, test as base, type Page } from '@playwright/test';

export type TestUserId = 'visitor' | 'officer' | 'jane' | 'mary' | 'john';

export interface LoginFixtures {
  loginAs: (userId: TestUserId) => Promise<void>;
  logout: () => Promise<void>;
}

async function chooseUser(page: Page, userId: string) {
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
    expect(answer.status(), `the simulator forgets the setting ${key}`).toBe(204);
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

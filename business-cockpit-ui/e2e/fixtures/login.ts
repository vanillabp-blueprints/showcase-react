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

export const test = base.extend<LoginFixtures>({
  loginAs: async ({ page }, use) => {
    await use((userId) => chooseUser(page, userId));
  },
  logout: async ({ page }, use) => {
    // The id '---' signs the current user out and removes the cookie.
    await use(() => chooseUser(page, '---'));
  },
});

export { expect };

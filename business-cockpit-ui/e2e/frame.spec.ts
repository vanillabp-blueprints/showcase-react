import { readFileSync } from 'node:fs';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import { reportUserTask, reportWorkflow } from './fixtures/reports.ts';

test('PKG-054 the end-to-end tests run against the one TypeScript simulator', async ({ page, loginAs }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && consoleErrors.push(message.text()));
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  const appInformation = page.waitForResponse((response) => response.url().endsWith('/gui/api/v1/app/info'));

  // The browser opens the simulator, which passes the user interface through from the dev server.
  // The frame waits for the user, so the test logs in first.
  await loginAs('officer');
  await page.goto('/');

  expect((await appInformation).status()).toBe(200);
  await expect(page.getByRole('banner')).toContainText('ACME Business Cockpit');
  await expect(page).toHaveTitle('Cockpit');
  expect(consoleErrors).toEqual([]);
});

test('PKG-071 the simulator offers the shared test users', async ({ page, request, loginAs, logout }) => {
  const userIds = await (await request.get('/dev-shell/user/all/id')).json();
  expect(userIds).toEqual(['visitor', 'officer', 'jane', 'mary', 'john']);

  // A module of the header blueprint: loan officers stand for its access group.
  const registration = await request.post('/bpms/api/v1_1/workflow-module/loan-approval', {
    data: {
      id: 'loan-approval',
      uri: 'http://localhost:9000/loan-approval',
      accessibleToGroups: ['LOAN_APPROVAL_USERS'],
      groupHierarchy: [{ group: 'LOAN_OFFICERS', targets: ['LOAN_APPROVAL_USERS'] }],
    },
  });
  expect(registration.status()).toBe(200);

  const groupsOf = async () => {
    const currentUser = await (await page.request.get('/gui/api/v1/app/current-user')).json();
    return (currentUser.groups as Array<{ id: string }>).map((group) => group.id);
  };
  const visibleModules = async () => {
    const answer = await (await page.request.get('/gui/api/v1/workflow-module')).json();
    return (answer.modules as Array<{ id: string }>).map((module) => module.id);
  };

  await loginAs('visitor');
  expect(await groupsOf()).toEqual([]);
  expect(await visibleModules()).toEqual([]);

  await loginAs('jane');
  expect(await groupsOf()).toEqual(
    expect.arrayContaining(['LOAN_OFFICERS', 'LOAN_APPROVAL_USERS', 'RISK_ASSESSMENT', 'LOAN_APPROVAL']));
  expect(await visibleModules()).toEqual(['loan-approval']);

  await loginAs('mary');
  expect(await groupsOf()).toEqual(['LOAN_APPROVAL_USERS']);
  expect(await visibleModules()).toEqual(['loan-approval']);

  await loginAs('john');
  expect(await groupsOf()).toEqual(['CUSTOMER_SERVICE']);
  expect(await visibleModules()).toEqual([]);

  await loginAs('officer');
  expect(await groupsOf()).toEqual(['LOAN_OFFICERS', 'LOAN_APPROVAL_USERS']);

  await logout();
  const nobody = await page.request.get('/gui/api/v1/app/current-user');
  expect(nobody.status()).toBe(200);
  expect(await nobody.text()).toBe('');
  expect((await page.request.get('/gui/api/v1/workflow-module')).status()).toBe(401);
});

// The counts the header toggle should show, asked straight from the simulator with the same
// conditions: the base path of each list and the default primary filter of the interview.
async function countsOfTheSimulator(request: APIRequestContext) {
  const count = async (path: string, mode: string) => {
    const answer = await request.post(path, { data: { filters: [{ key: 'expected', mode }] } });
    expect(answer.status()).toBe(200);
    return (await answer.json()).counts[0].count as number;
  };
  return {
    myTasks: await count('/gui/api/v1/current-user/usertask/count', 'OpenTasksWithoutFollowUp'),
    allTasks: await count('/gui/api/v1/usertask/count', 'OpenTasksWithoutFollowUp'),
    cases: await count('/gui/api/v1/workflow/count', 'InProgress'),
  };
}

function countRequestsOf(page: Page) {
  const requests: Array<{ path: string; body: unknown }> = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/count')) {
      requests.push({ path, body: request.postDataJSON() });
    }
  });
  return requests;
}

test('NAV-006 the header toggle shows the three lists with counts', async ({ page, loginAs }) => {
  await loginAs('mary');
  await reportUserTask(page.request, { candidateGroups: ['LOAN_APPROVAL_USERS'] });
  await reportUserTask(page.request, { assignee: 'mary' });
  await reportWorkflow(page.request, { accessibleToUsers: ['mary'] });
  const expected = await countsOfTheSimulator(page.request);
  expect(expected.allTasks).toBeGreaterThan(expected.myTasks);

  await page.goto('/');

  const toggle = page.getByRole('group', { name: 'Lists' });
  await expect(toggle.getByRole('button')).toHaveText([
    `My tasks (${expected.myTasks})`,
    `All tasks (${expected.allTasks})`,
    `Cases (${expected.cases})`,
  ]);
  // Each part opens its list without any narrowing.
  await toggle.getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveURL('/tasks');
  await toggle.getByRole('button', { name: /^Cases/ }).click();
  await expect(page).toHaveURL('/workflows');
  await toggle.getByRole('button', { name: /^My tasks/ }).click();
  await expect(page).toHaveURL('/my-tasks');
});

test('NAV-037 My tasks counts with the base path current-user', async ({ page, loginAs }) => {
  await loginAs('john');
  const countRequests = countRequestsOf(page);
  const before = await countsOfTheSimulator(page.request);
  // A task that names john as a candidate is his own, although nobody is assigned to it.
  await reportUserTask(page.request, { candidateUsers: ['john'] });

  await page.goto('/');

  await expect(page.getByRole('button', { name: /^My tasks/ })).toHaveText(`My tasks (${before.myTasks + 1})`);
  const myTasksRequests = countRequests.filter(({ path }) => path === '/gui/api/v1/current-user/usertask/count');
  expect(myTasksRequests.length).toBeGreaterThan(0);
  expect(JSON.stringify(countRequests.map(({ body }) => body))).not.toContain('assignee');
});

test('NAV-010 counts are asked again on open, on list open and on return to the tab', async ({ page, loginAs }) => {
  await loginAs('mary');
  const countRequests = countRequestsOf(page);
  const countPaths = ['/gui/api/v1/current-user/usertask/count', '/gui/api/v1/usertask/count', '/gui/api/v1/workflow/count'];
  const expectAllCountsAskedAgain = async () => {
    await expect.poll(() => countPaths.every((path) => countRequests.some((request) => request.path === path))).toBe(true);
    countRequests.length = 0;
  };

  // When the application opens.
  await page.goto('/');
  await expectAllCountsAskedAgain();

  // When the user opens a list.
  await page.getByRole('button', { name: /^All tasks/ }).click();
  await expectAllCountsAskedAgain();

  // When the user comes back to the tab.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expectAllCountsAskedAgain();

  // A new task shows after the return to the tab.
  const before = await countsOfTheSimulator(page.request);
  await reportUserTask(page.request, { assignee: 'mary' });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('button', { name: /^My tasks/ })).toHaveText(`My tasks (${before.myTasks + 1})`);
});

test('NAV-010 a count in the header toggle uses the default primary filter', async ({ page, loginAs }) => {
  await loginAs('mary');
  const countRequests = countRequestsOf(page);
  await page.goto('/');
  await expect.poll(() => countRequests.length).toBeGreaterThanOrEqual(3);

  const modesOf = (path: string) => countRequests
    .filter((request) => request.path === path)
    .flatMap(({ body }) => (body as { filters: Array<{ mode: string }> }).filters.map(({ mode }) => mode));
  expect(new Set(modesOf('/gui/api/v1/current-user/usertask/count'))).toEqual(new Set(['OpenTasksWithoutFollowUp']));
  expect(new Set(modesOf('/gui/api/v1/usertask/count'))).toEqual(new Set(['OpenTasksWithoutFollowUp']));
  expect(new Set(modesOf('/gui/api/v1/workflow/count'))).toEqual(new Set(['InProgress']));
});

test('NAV-009 every text uses the word Case and never mixes it', async ({ page, loginAs }) => {
  await loginAs('mary');
  await page.goto('/workflows');

  await expect(page.getByRole('button', { name: /^Cases \(\d+\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
  const allTexts = await page.locator('body').innerText();
  expect(allTexts).not.toMatch(/workflow|process|instance/i);

  // The English language file names a case with that word only.
  const englishTexts = Object.values(JSON.parse(readFileSync('packages/ui/src/i18n/en.json', 'utf8'))).join('\n');
  expect(englishTexts).not.toMatch(/workflow|process|instance/i);
});

test('NAV-011 the menu shows the user badge with initials and details on mouse-over', async ({ page, loginAs }) => {
  await loginAs('mary');
  await page.goto('/');

  await page.getByRole('button', { name: 'Open the menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });
  const badge = menu.getByLabel('MD');
  await expect(badge).toHaveText('MD');
  await expect(badge).toHaveCSS('border-radius', '50%');
  await expect(menu).toContainText('Mary');

  await badge.hover();
  const details = page.getByRole('tooltip');
  await expect(details).toContainText('Mary Doe');
  await expect(details).toContainText('User id: mary');
  await expect(details).toContainText('Email: mary@doe.com');
});

test('NAV-011 without a long form of the name the initials come from the user id', async ({ page, loginAs }) => {
  await loginAs('john');
  await page.route('**/gui/api/v1/app/current-user', async (route) => {
    const answer = await route.fetch();
    const { display: _longForm, ...user } = await answer.json();
    await route.fulfill({ response: answer, json: user });
  });
  await page.goto('/');

  await page.getByRole('button', { name: 'Open the menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu' }).getByLabel('J', { exact: true })).toHaveText('J');
});

test('NAV-013 the header shows title, toggle, user and menu', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');

  const header = page.getByRole('banner');
  const title = header.getByRole('link', { name: 'ACME Business Cockpit' });
  const toggle = header.getByRole('group', { name: 'Lists' });
  const user = header.getByLabel('User logged in');
  const menu = header.getByRole('button', { name: 'Open the menu' });
  await expect(title).toBeVisible();
  await expect(toggle).toBeVisible();
  await expect(user).toHaveText('Jane');
  await expect(menu).toBeVisible();

  // From left to right in this order, the title at the very left.
  const leftOf = async (locator: Locator) => (await locator.boundingBox())!.x;
  const headerLeft = await leftOf(header);
  expect(await leftOf(title) - headerLeft).toBeLessThan(40);
  expect(await leftOf(title)).toBeLessThan(await leftOf(toggle));
  expect(await leftOf(toggle)).toBeLessThan(await leftOf(user));
  expect(await leftOf(user)).toBeLessThan(await leftOf(menu));
  // Nothing else in the header: no second bar and no other button.
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(header.getByRole('button')).toHaveCount(4);
});

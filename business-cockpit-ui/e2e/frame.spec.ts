import { expect, test } from './fixtures/login.ts';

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

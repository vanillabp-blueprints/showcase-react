// A clerk sees their roles and rights: on mouse-over of their name in the menu an overview opens,
// with one table for each workflow module that has a group hierarchy.
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import { isANormal404 } from './fixtures/console.ts';
import { forgetModule } from './fixtures/modules.ts';

const pathOfTheRights = '**/gui/api/v1/app/current-user/group-hierarchy';

// The modules a test registers, so they are taken back after it.
const registeredModules: string[] = [];

async function registerModuleWithAHierarchy(request: APIRequestContext, moduleId: string, groupHierarchy?: Array<{ group: string; targets: string[] }>) {
  const answer = await request.post(`/bpms/api/v1_1/workflow-module/${encodeURIComponent(moduleId)}`, {
    data: { id: moduleId, uri: `http://${moduleId}.test`, accessibleToGroups: ['NOBODY'], groupHierarchy },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  registeredModules.push(moduleId);
}

// Errors in the console are faults. Only the answer 500 a test sends on purpose is left out.
let consoleErrors: string[] = [];

test.beforeEach(({ page }) => {
  consoleErrors = [];
  page.on('console', (message) => {
    const isTheFailureOfTheTest = message.text().includes('500') && message.location().url.includes('/group-hierarchy');
    if (message.type() === 'error' && !isANormal404(message) && !isTheFailureOfTheTest) {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
});

test.afterEach(async ({ request }) => {
  for (const moduleId of registeredModules.splice(0)) {
    await forgetModule(request, moduleId);
  }
  expect(consoleErrors).toEqual([]);
});

async function nameInTheMenu(page: Page, shortName: string) {
  await page.getByRole('button', { name: /^(Open the menu|Menü öffnen)$/ }).click();
  const menu = page.getByRole('navigation');
  await expect(menu).toBeVisible();
  return menu.getByText(shortName, { exact: true });
}

function overviewOf(page: Page, title = 'Roles and rights') {
  return page.getByRole('dialog', { name: title });
}

/** The rows of one table as name, kind and "Given by". */
async function rowsOf(table: Locator) {
  const rows = table.locator('tbody tr');
  const result: string[][] = [];
  for (const row of await rows.all()) {
    result.push(await row.getByRole('cell').allTextContents());
  }
  return result;
}

test('NAV-019 the overview opens on mouse-over and asks once', async ({ page, loginAs }) => {
  await loginAs('mary');
  // Many rights, so the overview is longer than the window and has to scroll inside.
  const manyRights = Array.from({ length: 60 }, (_, index) => `Orders.Right${String(index).padStart(2, '0')}`);
  let requests = 0;
  let answerTheRequest: () => void = () => {};
  const answerMayGo = new Promise<void>((resolve) => {
    answerTheRequest = resolve;
  });
  await page.route(pathOfTheRights, async (route) => {
    requests += 1;
    await answerMayGo;
    await route.fulfill({
      json: {
        givenByOrganisation: ['LOAN_APPROVAL_USERS'],
        modules: [{ workflowModuleId: 'orders', entries: [{ group: 'LOAN_APPROVAL_USERS', givenByOrganisation: true, targets: manyRights }] }],
      },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('banner')).toBeVisible();
  // Not asked when the application starts.
  expect(requests).toBe(0);

  const name = await nameInTheMenu(page, 'Mary');
  await name.hover();
  const overview = overviewOf(page);
  await expect(overview).toContainText('Loading …');
  answerTheRequest();
  await expect(overview.getByRole('table', { name: 'orders' })).toBeVisible();

  // Below the name, aligned to its right edge.
  const nameBox = (await name.boundingBox())!;
  const overviewBox = (await overview.boundingBox())!;
  expect(overviewBox.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
  expect(Math.abs(overviewBox.x + overviewBox.width - (nameBox.x + nameBox.width))).toBeLessThan(2);
  // At most about two thirds of the window high, and it scrolls inside.
  const windowHeight = page.viewportSize()!.height;
  expect(overviewBox.height).toBeLessThanOrEqual(windowHeight * 0.67 + 1);
  expect(await overview.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

  // The mouse can move into the overview, and it stays open there.
  await overview.hover();
  await overview.getByText('Orders.Right59').scrollIntoViewIfNeeded();
  await expect(overview.getByText('Orders.Right59')).toBeVisible();

  // It closes when the mouse leaves both the name and the overview.
  await page.mouse.move(5, windowHeight - 5);
  await expect(overview).toBeHidden();

  // The answer is kept: a second mouse-over shows it at once and asks no more.
  await name.hover();
  await expect(overview.getByRole('table', { name: 'orders' })).toBeVisible();
  expect(requests).toBe(1);
});

test('NAV-020 each module with a hierarchy has its table', async ({ page, request, loginAs }) => {
  await registerModuleWithAHierarchy(request, 'rights-orders', [
    { group: 'LOAN_APPROVAL_USERS', targets: ['Orders.Cancel', 'Clerk'] },
    { group: 'Clerk', targets: ['Orders.View'] },
  ]);
  await registerModuleWithAHierarchy(request, 'rights-payments', [{ group: 'LOAN_APPROVAL_USERS', targets: ['Payments.Approve'] }]);
  await loginAs('mary');
  await page.goto('/');

  await (await nameInTheMenu(page, 'Mary')).hover();
  const overview = overviewOf(page);
  await expect(overview.getByRole('heading', { level: 3 })).toHaveText(['rights-orders', 'rights-payments']);

  const orders = overview.getByRole('table', { name: 'rights-orders' });
  await expect(orders.getByRole('columnheader')).toHaveText(['Name', 'Kind', 'Given by']);
  expect(await rowsOf(orders)).toEqual([
    ['Clerk', 'Role', 'LOAN_APPROVAL_USERS'],
    ['LOAN_APPROVAL_USERS', 'Role', 'Organisation'],
    ['Orders.Cancel', 'Right', 'LOAN_APPROVAL_USERS'],
    ['Orders.View', 'Right', 'Clerk'],
  ]);
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-payments' }))).toEqual([
    ['LOAN_APPROVAL_USERS', 'Role', 'Organisation'],
    ['Payments.Approve', 'Right', 'LOAN_APPROVAL_USERS'],
  ]);
});

test('NAV-021 roles before rights, each in order', async ({ page, request, loginAs }) => {
  // Jane gets LOAN_APPROVAL, LOAN_OFFICERS and RISK_ASSESSMENT from the organisation.
  await registerModuleWithAHierarchy(request, 'rights-loans', [
    { group: 'LOAN_OFFICERS', targets: ['Loans.View', 'RISK_ASSESSMENT', 'Auditor', 'Loans.Approve'] },
    { group: 'RISK_ASSESSMENT', targets: ['Risks.Rate'] },
    { group: 'Auditor', targets: ['Loans.Audit'] },
  ]);
  await loginAs('jane');
  await page.goto('/');

  await (await nameInTheMenu(page, 'Jane')).hover();
  // RISK_ASSESSMENT is a target and given by the organisation, so it shows once, as a role of the
  // organisation. Auditor has an entry of its own, so it is a role. The rest are rights.
  expect(await rowsOf(overviewOf(page).getByRole('table', { name: 'rights-loans' }))).toEqual([
    ['Auditor', 'Role', 'LOAN_OFFICERS'],
    ['LOAN_OFFICERS', 'Role', 'Organisation'],
    ['RISK_ASSESSMENT', 'Role', 'Organisation'],
    ['Loans.Approve', 'Right', 'LOAN_OFFICERS'],
    ['Loans.Audit', 'Right', 'Auditor'],
    ['Loans.View', 'Right', 'LOAN_OFFICERS'],
    ['Risks.Rate', 'Right', 'RISK_ASSESSMENT'],
  ]);
});

test('NAV-022 only the user\'s own rights', async ({ page, request, loginAs }) => {
  await registerModuleWithAHierarchy(request, 'rights-orders', [
    { group: 'LOAN_APPROVAL_USERS', targets: ['Orders.View'] },
    { group: 'MANAGERS', targets: ['Orders.Delete'] },
  ]);
  await registerModuleWithAHierarchy(request, 'rights-without-hierarchy');
  await loginAs('mary');
  await page.goto('/');

  await (await nameInTheMenu(page, 'Mary')).hover();
  const overview = overviewOf(page);
  // Entries of groups Mary does not have are left out, and so is the module without a hierarchy.
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-orders' }))).toEqual([
    ['LOAN_APPROVAL_USERS', 'Role', 'Organisation'],
    ['Orders.View', 'Right', 'LOAN_APPROVAL_USERS'],
  ]);
  await expect(overview).not.toContainText('MANAGERS');
  await expect(overview).not.toContainText('Orders.Delete');
  await expect(overview).not.toContainText('rights-without-hierarchy');
});

async function overviewWithTheAnswer(page: Page, answer: { status: number; json?: unknown }) {
  await page.route(pathOfTheRights, (route) => route.fulfill(answer));
  await page.goto('/');
  await (await nameInTheMenu(page, 'Mary')).hover();
  return overviewOf(page);
}

test('NAV-022 with no module left the roles of the organisation still show', async ({ page, loginAs }) => {
  await loginAs('mary');
  const overview = await overviewWithTheAnswer(page, { status: 200, json: { givenByOrganisation: ['LOAN_APPROVAL_USERS', 'AUDITORS'], modules: [] } });

  await expect(overview.getByRole('table')).toHaveCount(1);
  await expect(overview.getByRole('heading', { level: 3 })).toHaveCount(0);
  expect(await rowsOf(overview.getByRole('table'))).toEqual([
    ['AUDITORS', 'Role', 'Organisation'],
    ['LOAN_APPROVAL_USERS', 'Role', 'Organisation'],
  ]);
  await expect(overview).not.toContainText('No roles or rights are known.');
});

test('NAV-022 without any role the overview says so', async ({ page, loginAs }) => {
  await loginAs('mary');
  const overview = await overviewWithTheAnswer(page, { status: 200, json: { givenByOrganisation: [], modules: [] } });

  await expect(overview).toContainText('No roles or rights are known.');
  await expect(overview.getByRole('table')).toHaveCount(0);
});

test('NAV-022 a failed request says that no roles or rights are known', async ({ page, loginAs }) => {
  await loginAs('mary');
  const overview = await overviewWithTheAnswer(page, { status: 500 });

  await expect(overview).toContainText('No roles or rights are known.');
  await expect(overview.getByRole('table')).toHaveCount(0);
});

test('NAV-027 the head shows the badge of the user', async ({ page, loginAs }) => {
  await loginAs('mary');
  const overview = await overviewWithTheAnswer(page, { status: 200, json: { givenByOrganisation: ['LOAN_APPROVAL_USERS'], modules: [] } });

  const badge = overview.getByLabel('MD', { exact: true });
  await expect(badge).toHaveText('MD');
  await expect(badge).toHaveCSS('border-radius', '50%');
  // At the head: above the title.
  const topOf = async (locator: Locator) => (await locator.boundingBox())!.y;
  expect(await topOf(badge)).toBeLessThan(await topOf(overview.getByRole('heading', { name: 'Roles and rights' })));
});

test('NAV-030 a target from two groups has a row each', async ({ page, request, loginAs }) => {
  // Jane gets LOAN_OFFICERS and RISK_ASSESSMENT from the organisation, and both give Loans.View.
  await registerModuleWithAHierarchy(request, 'rights-loans', [
    { group: 'LOAN_OFFICERS', targets: ['Loans.View', 'Reviewer'] },
    { group: 'RISK_ASSESSMENT', targets: ['Loans.View'] },
  ]);
  // A group that the hierarchy of the first module gives counts here, but has no row of its own.
  await registerModuleWithAHierarchy(request, 'rights-reviews', [{ group: 'Reviewer', targets: ['Reviews.Read'] }]);
  await loginAs('jane');
  await page.goto('/');

  const name = await nameInTheMenu(page, 'Jane');
  await name.hover();
  const overview = overviewOf(page);
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-loans' }))).toEqual([
    // The alphabetical order of the language, so upper and lower case do not split the names.
    ['LOAN_OFFICERS', 'Role', 'Organisation'],
    ['Reviewer', 'Role', 'LOAN_OFFICERS'],
    ['RISK_ASSESSMENT', 'Role', 'Organisation'],
    ['Loans.View', 'Right', 'LOAN_OFFICERS'],
    ['Loans.View', 'Right', 'RISK_ASSESSMENT'],
  ]);
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-reviews' }))).toEqual([['Reviews.Read', 'Right', 'Reviewer']]);

  // The names stay as they are; the title, the sentence, the column titles and the kinds are translated.
  await page.mouse.move(5, 5);
  await expect(overview).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Deutsch' }).click();
  await page.getByRole('navigation').getByText('Jane', { exact: true }).hover();
  const germanOverview = overviewOf(page, 'Rollen und Rechte');
  await expect(germanOverview.getByRole('heading', { level: 2 })).toHaveText('Rollen und Rechte');
  await expect(germanOverview).toContainText('Die Organisation gibt Ihnen Rollen.');
  const germanLoans = germanOverview.getByRole('table', { name: 'rights-loans' });
  await expect(germanLoans.getByRole('columnheader')).toHaveText(['Name', 'Art', 'Vergeben durch']);
  expect((await rowsOf(germanLoans))[0]).toEqual(['LOAN_OFFICERS', 'Rolle', 'Organisation']);
  expect((await rowsOf(germanLoans))[3]).toEqual(['Loans.View', 'Recht', 'LOAN_OFFICERS']);
});

test('NAV-035 the overview opens on focus and closes with Escape', async ({ page, browser, loginAs }) => {
  await loginAs('mary');
  const overview = await overviewWithTheAnswer(page, { status: 200, json: { givenByOrganisation: ['LOAN_APPROVAL_USERS'], modules: [] } });
  const name = page.getByRole('navigation').getByText('Mary', { exact: true });
  await page.mouse.move(5, 5);
  await expect(overview).toBeHidden();

  // The name takes the focus, and the overview opens.
  await name.focus();
  await expect(overview.getByRole('table')).toBeVisible();
  // The focus moves into the overview, and Escape closes it and puts the focus back on the name.
  await page.keyboard.press('Tab');
  await expect(overview).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(overview).toBeHidden();
  await expect(name).toBeFocused();
  // Escape closes the overview only, not the menu around it.
  await expect(page.getByRole('navigation')).toBeVisible();

  // It closes when the focus leaves both the name and the overview.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await expect(overview).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(overview).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(overview).toBeHidden();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'My tasks' })).toBeFocused();

  // On a touch screen a tap on the name opens it, a second tap closes it, and so does a tap outside.
  const touchContext = await browser.newContext({ hasTouch: true, baseURL: test.info().project.use.baseURL });
  const touchPage = await touchContext.newPage();
  touchPage.on('console', (message) => message.type() === 'error' && !isANormal404(message) && consoleErrors.push(message.text()));
  touchPage.on('pageerror', (error) => consoleErrors.push(error.message));
  const login = await touchPage.request.post('/dev-shell/user/mary');
  expect(login.status()).toBe(200);
  await touchPage.route(pathOfTheRights, (route) => route.fulfill({ json: { givenByOrganisation: ['LOAN_APPROVAL_USERS'], modules: [] } }));
  await touchPage.goto('/');
  await touchPage.getByRole('button', { name: 'Open the menu' }).tap();
  const touchName = touchPage.getByRole('navigation').getByText('Mary', { exact: true });
  const touchOverview = overviewOf(touchPage);
  await touchName.tap();
  await expect(touchOverview.getByRole('table')).toBeVisible();
  await touchName.tap();
  await expect(touchOverview).toBeHidden();
  await touchName.tap();
  await expect(touchOverview).toBeVisible();
  await touchPage.getByRole('navigation').getByRole('group', { name: 'Language' }).tap();
  await expect(touchOverview).toBeHidden();
  await touchContext.close();
});

test('NAV-036 an organisation group shows in every module that holds it', async ({ page, request, loginAs }) => {
  // Jane gets LOAN_APPROVAL, LOAN_OFFICERS and RISK_ASSESSMENT from the organisation.
  await registerModuleWithAHierarchy(request, 'rights-loans', [{ group: 'LOAN_OFFICERS', targets: ['Loans.View'] }]);
  await registerModuleWithAHierarchy(request, 'rights-risks', [{ group: 'LOAN_OFFICERS', targets: ['Risks.View'] }, { group: 'RISK_ASSESSMENT', targets: ['Risks.Rate'] }]);
  await loginAs('jane');
  await page.goto('/');

  await (await nameInTheMenu(page, 'Jane')).hover();
  const overview = overviewOf(page);
  // LOAN_OFFICERS has its row with "Organisation" in both modules.
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-loans' }))).toEqual([
    ['LOAN_OFFICERS', 'Role', 'Organisation'],
    ['Loans.View', 'Right', 'LOAN_OFFICERS'],
  ]);
  expect(await rowsOf(overview.getByRole('table', { name: 'rights-risks' }))).toEqual([
    ['LOAN_OFFICERS', 'Role', 'Organisation'],
    ['RISK_ASSESSMENT', 'Role', 'Organisation'],
    ['Risks.Rate', 'Right', 'RISK_ASSESSMENT'],
    ['Risks.View', 'Right', 'LOAN_OFFICERS'],
  ]);
  // LOAN_APPROVAL has no entry in any module, so it stands in a first table without a heading.
  const tables = overview.getByRole('table');
  await expect(tables).toHaveCount(3);
  expect(await rowsOf(tables.first())).toEqual([['LOAN_APPROVAL', 'Role', 'Organisation']]);
  await expect(tables.first()).toHaveAccessibleName('Organisation');
  const topOf = async (locator: Locator) => (await locator.boundingBox())!.y;
  expect(await topOf(tables.first())).toBeLessThan(await topOf(overview.getByRole('heading', { name: 'rights-loans' })));
});

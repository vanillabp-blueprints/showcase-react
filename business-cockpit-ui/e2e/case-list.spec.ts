// The case list, `/workflows`. It is the list component of the task lists, given the kind case, so
// these tests look at what differs: the cases it shows, its primary filters, its fixed columns, the
// columns of the modules for cases, and what it does not have.
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { fileOfEntry, forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedWorkflow, reportWorkflow } from './fixtures/reports.ts';

// A business id no other row has, so a test finds its own rows by it.
function newBusinessId() {
  return `C-${randomUUID().slice(0, 8)}`;
}

const caseList = (page: Page) => page.getByRole('table', { name: 'Cases' });
const rowsOf = (page: Page) => caseList(page).locator('tbody tr[data-row-id]');
const primaryFilters = (page: Page) => page.getByRole('group', { name: 'Show cases' });

// An error in the console is a fault of the list, never noise.
let errorsInTheConsole: string[] = [];

test.beforeEach(async ({ page }) => {
  await forgetAllUserTasksAndCases(page.request);
  errorsInTheConsole = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) {
      errorsInTheConsole.push(message.text());
    }
  });
  page.on('pageerror', (error) => errorsInTheConsole.push(error.message));
});

test.afterEach(() => {
  expect(errorsInTheConsole).toEqual([]);
});

test('NAV-003 there is exactly one case list', async ({ page, loginAs }) => {
  await loginAs('jane');
  const namingHer = newBusinessId();
  const ofHerGroup = newBusinessId();
  const ofAnotherGroup = newBusinessId();
  await reportWorkflow(page.request, { businessId: namingHer, accessibleToUsers: ['jane'] });
  await reportWorkflow(page.request, { businessId: ofHerGroup, accessibleToGroups: ['LOAN_OFFICERS'] });
  await reportWorkflow(page.request, { businessId: ofAnotherGroup, accessibleToGroups: ['CUSTOMER_SERVICE'] });
  const listRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/workflow')) {
      listRequests.push(new URL(request.url()).pathname);
    }
  });

  await page.goto('/workflows');

  // One entry for cases in the header, one table on the screen, and every case the user may see in it.
  await expect(page.getByRole('group', { name: 'Lists' }).getByRole('button', { name: /^Cases/ })).toHaveCount(1);
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(rowsOf(page)).toHaveCount(2);
  await expect(rowsOf(page).filter({ hasText: namingHer })).toHaveCount(1);
  await expect(rowsOf(page).filter({ hasText: ofHerGroup })).toHaveCount(1);
  expect(listRequests.length).toBeGreaterThan(0);
  expect(new Set(listRequests)).toEqual(new Set(['/gui/api/v1/workflow']));
});

test('WL-001 the case list offers In progress and Done', async ({ page, loginAs }) => {
  await loginAs('jane');
  const running = newBusinessId();
  const ended = newBusinessId();
  await reportWorkflow(page.request, { businessId: running, accessibleToUsers: ['jane'] });
  await reportEndedWorkflow(page.request, { businessId: ended, accessibleToUsers: ['jane'] }, 'completed');

  await page.goto('/workflows');

  // `Q-WORKFLOW-FILTERS`: In progress and Done, each with its count, and no other.
  const buttons = primaryFilters(page).getByRole('button');
  await expect(buttons).toHaveText(['In progress (1)', 'Done (1)']);
  await expect(rowsOf(page)).toHaveText([new RegExp(running)]);
  await primaryFilters(page).getByRole('button', { name: /^Done/ }).click();
  await expect(rowsOf(page)).toHaveText([new RegExp(ended)]);
});

test('WL-002 the fixed columns follow the interview', async ({ page, loginAs }) => {
  await loginAs('jane');
  const businessId = newBusinessId();
  await reportEndedWorkflow(
    page.request,
    { businessId, accessibleToUsers: ['jane'], title: { en: 'Loan approval', de: 'Kreditfreigabe' } },
    'completed',
  );

  await page.goto('/workflows');
  await primaryFilters(page).getByRole('button', { name: /^Done/ }).click();

  // `Q-WORKFLOW-COLUMNS`: id, business id, title, notes, created, ended. The id is the selection.
  const headings = caseList(page).locator('thead th');
  await expect(headings).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created', 'Ended']);
  const cells = rowsOf(page).first().locator('td');
  await expect(cells.nth(0).getByRole('checkbox', { name: 'Select Loan approval' })).toBeVisible();
  await expect(cells.nth(1)).toHaveText(businessId);
  await expect(cells.nth(2)).toHaveText('Loan approval');
  await expect(cells.nth(4)).not.toBeEmpty();
  await expect(cells.nth(5)).not.toBeEmpty();
});

test.describe('with a module that brings columns', () => {
  test.beforeEach(async ({ request }) => {
    await registerModule(request, reactModule.id);
  });

  test.afterEach(async ({ request }) => {
    await forgetModule(request, reactModule.id);
  });

  test('WL-003 modules add case columns of their own', async ({ page, loginAs }) => {
    await loginAs(moduleTester);
    const caseColumn = { title: { en: 'Customer' }, path: 'details.customer', type: 'value', priority: 1, width: '', show: true, sortable: false, filterable: false, resizeable: false };
    const taskColumn = { ...caseColumn, title: { en: 'Task column' }, path: 'details.forTasksOnly' };
    // The list part of the module: one function for user tasks and another one for cases.
    await page.route(`**${fileOfEntry(reactModule, 'WorkflowList')}`, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: `export const workflowListColumns = () => (${JSON.stringify([caseColumn])});` }),
    );
    await page.route(`**${fileOfEntry(reactModule, 'UserTaskList')}`, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: `export const userTaskListColumns = () => (${JSON.stringify([taskColumn])});` }),
    );
    await reportWorkflow(page.request, {
      workflowModuleId: reactModule.id,
      bpmnProcessId: reactModule.process,
      businessId: newBusinessId(),
      accessibleToUsers: [moduleTester],
      details: { customer: 'Max Muster' },
    });

    await page.goto('/workflows');

    const headings = caseList(page).locator('thead th');
    await expect(headings).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created', 'Customer']);
    await expect(rowsOf(page).first().locator('td[data-column="module:details.customer"]')).toHaveText('Max Muster');
  });
});

test('WL-004 the case list has no read marker', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane'] });

  await page.goto('/workflows');

  // A new case is never drawn as unread, and the tools offer no read function.
  const row = rowsOf(page).first();
  await expect(row).toHaveAttribute('data-unread', 'false');
  expect(await row.locator('td').first().evaluate((cell) => getComputedStyle(cell).fontWeight)).not.toBe('700');
  await expect(page.getByRole('button', { name: 'Mark as read' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mark as unread' })).toHaveCount(0);
});

test('WL-005 access lists are no columns', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane', 'mary'], accessibleToGroups: ['LOAN_OFFICERS'] });

  await page.goto('/workflows');

  // The server sends who may see the case, but the list shows neither the persons nor the groups.
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(caseList(page)).not.toContainText('Mary');
  await expect(caseList(page)).not.toContainText('LOAN_OFFICERS');
  await expect(caseList(page).locator('thead th')).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created']);
});

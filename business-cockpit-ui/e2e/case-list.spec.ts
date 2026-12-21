// The case list, `/workflows`. It is the list component of the task lists, given the kind case, so
// these tests look at what differs: the cases it shows, its primary filters, its fixed columns, the
// columns of the modules for cases, and what it does not have.
import type { Locator, Page, Request } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { fileOfEntry, forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import {
  indexesOfTheDrawnRows,
  listGrid,
  pageSize,
  pagesInTheWindow,
  pathOfTheCaseList,
  recordListRequests,
  scrollToTheRow,
  waitUntilEveryRowHasItsData,
} from './fixtures/lists.ts';
import { forgetAllUserTasksAndCases, reportBulkData, reportEndedWorkflow, reportWorkflow, suspendWorkflow } from './fixtures/reports.ts';

// A business id no other row has, so a test finds its own rows by it.
function newBusinessId() {
  return `C-${randomUUID().slice(0, 8)}`;
}

const caseList = (page: Page) => page.getByRole('table', { name: 'Cases' });
const rowsOf = (page: Page) => caseList(page).locator('tbody tr[data-row-id]');
const primaryFilters = (page: Page) => page.getByRole('group', { name: 'Show cases' });
const rowOf = (page: Page, businessId: string) => rowsOf(page).filter({ hasText: businessId });

const transparent = 'rgba(0, 0, 0, 0)';
// The values of `@acme/bc-theme/rows.css` in the light look.
const greyOfAnEndedRow = 'rgb(238, 238, 238)';
const lighterText = 'rgba(0, 0, 0, 0.6)';

async function lookOf(row: Locator) {
  return row.evaluate((element) => {
    const businessId = element.querySelector('td[data-column="businessId"]')!;
    const title = element.querySelector('td[data-column="title"] a')!;
    return {
      background: getComputedStyle(element).backgroundColor,
      text: getComputedStyle(businessId).color,
      titleStruckThrough: getComputedStyle(title).textDecorationLine.includes('line-through'),
      cellStruckThrough: getComputedStyle(businessId).textDecorationLine.includes('line-through'),
    };
  });
}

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

test('WL-006 the title opens the case page', async ({ page, loginAs }) => {
  await loginAs('jane');
  const workflowId = await reportWorkflow(page.request, { accessibleToUsers: ['jane'], title: { en: 'Loan for Max' } });

  await page.goto('/workflows');

  // A real link, so "open in new tab" from the right mouse button works.
  const title = caseList(page).getByRole('link', { name: 'Loan for Max' });
  await expect(title).toHaveAttribute('href', `/workflows/${workflowId}`);
  await title.click();
  await expect(page).toHaveURL(`/workflows/${workflowId}`);
});

test('WL-007 a case row looks as its state says', async ({ page, loginAs }) => {
  await loginAs('jane');
  const running = newBusinessId();
  const suspended = newBusinessId();
  const completed = newBusinessId();
  const cancelled = newBusinessId();
  await reportWorkflow(page.request, { businessId: running, accessibleToUsers: ['jane'] });
  await suspendWorkflow(page.request, await reportWorkflow(page.request, { businessId: suspended, accessibleToUsers: ['jane'] }));
  await reportEndedWorkflow(page.request, { businessId: completed, accessibleToUsers: ['jane'] }, 'completed');
  await reportEndedWorkflow(page.request, { businessId: cancelled, accessibleToUsers: ['jane'] }, 'cancelled');

  // In progress: a running case has the normal look, a suspended one lighter text.
  await page.goto('/workflows');
  await expect(rowsOf(page)).toHaveCount(2);
  const runningLook = await lookOf(rowOf(page, running));
  expect(runningLook.background).toBe(transparent);
  expect(runningLook.text).not.toBe(lighterText);
  expect(runningLook.titleStruckThrough).toBe(false);
  const suspendedLook = await lookOf(rowOf(page, suspended));
  expect(suspendedLook.background).toBe(transparent);
  expect(suspendedLook.text).toBe(lighterText);
  expect(suspendedLook.titleStruckThrough).toBe(false);

  // Done: every row is grey, and only the title of a cancelled case is struck through.
  await primaryFilters(page).getByRole('button', { name: /^Done/ }).click();
  await expect(rowsOf(page)).toHaveCount(2);
  const completedLook = await lookOf(rowOf(page, completed));
  expect(completedLook.background).toBe(greyOfAnEndedRow);
  expect(completedLook.titleStruckThrough).toBe(false);
  const cancelledLook = await lookOf(rowOf(page, cancelled));
  expect(cancelledLook.background).toBe(greyOfAnEndedRow);
  expect(cancelledLook.titleStruckThrough).toBe(true);
  expect(cancelledLook.cellStruckThrough).toBe(false);
});

test('WL-008 notes per row and for the selection', async ({ page, loginAs }) => {
  await loginAs('jane');
  const first = newBusinessId();
  const second = newBusinessId();
  const third = newBusinessId();
  await reportWorkflow(page.request, { businessId: first, accessibleToUsers: ['jane'], title: { en: 'First case' } });
  await reportWorkflow(page.request, { businessId: second, accessibleToUsers: ['jane'], title: { en: 'Second case' } });
  await reportWorkflow(page.request, { businessId: third, accessibleToUsers: ['jane'], title: { en: 'Third case' } });

  await page.goto('/workflows');

  // Per row, in the notes column.
  await rowOf(page, first).getByRole('button', { name: 'Write a note for First case' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Call the customer');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(rowOf(page, first).locator('td[data-column="notes"]')).toHaveText('Call the customer');

  // For all selected rows at once, with the tool of the toolbar.
  await rowOf(page, second).getByRole('checkbox', { name: 'Select Second case' }).check();
  await rowOf(page, third).getByRole('checkbox', { name: 'Select Third case' }).check();
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Note', exact: true }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Waiting for documents');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(rowOf(page, second).locator('td[data-column="notes"]')).toHaveText('Waiting for documents');
  await expect(rowOf(page, third).locator('td[data-column="notes"]')).toHaveText('Waiting for documents');

  // The server keeps the notes: a reload shows them again.
  await page.reload();
  await expect(rowOf(page, first).locator('td[data-column="notes"]')).toHaveText('Call the customer');
  await expect(rowOf(page, third).locator('td[data-column="notes"]')).toHaveText('Waiting for documents');
});

test('WL-009 In progress is the default', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane'] });
  const modes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/gui/api/v1/workflow') {
      modes.push((request.postDataJSON() as { mode: string }).mode);
    }
  });

  await page.goto('/workflows');

  await expect(primaryFilters(page).getByRole('button', { name: /^In progress/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(rowsOf(page)).toHaveCount(1);
  // The first request already asks for the default, not for another filter first.
  expect(modes).toEqual(['InProgress']);
});

test('WL-010 the selection column is there only for case actions', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane'], title: { en: 'Loan for Max' } });

  await page.goto('/workflows');

  // `Q-BULK-ACTIONS` offers notes for cases, so the list has a selection column. The tools are the
  // note and the tools of the search; there is no read function and no action of a task.
  await expect(rowsOf(page).first().getByRole('checkbox', { name: 'Select Loan for Max' })).toBeVisible();
  const tools = page.getByRole('toolbar', { name: 'Tools' });
  await expect(tools.getByRole('button', { name: 'Note', exact: true })).toBeVisible();
  for (const name of ['Mark as read', 'Mark as unread', 'Claim', 'Propose to', 'Follow-up']) {
    await expect(tools.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
});

test('WL-012 the status line of the case list shows the legend', async ({ page, loginAs }) => {
  await loginAs('jane');

  await page.goto('/workflows');

  // The same status line as a task list, below the rows: the primary filters on the left and the
  // legend on the right, with the looks of a completed, a cancelled and a suspended case.
  const statusLine = page.locator('footer[data-status-line]');
  await expect(statusLine).toHaveCount(1);
  const legend = statusLine.getByRole('list', { name: 'Legend' });
  await expect(legend.getByRole('listitem')).toHaveText([/New$/, /Changed$/, /Removed$/, /Completed$/, /Cancelled$/, /Suspended$/]);
  const filtersBox = await primaryFilters(page).boundingBox();
  const legendBox = await legend.boundingBox();
  expect(legendBox!.x).toBeGreaterThan(filtersBox!.x + filtersBox!.width);
});

test('WL-013 the ended column shows only for Done', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane'] });
  await reportEndedWorkflow(page.request, { businessId: newBusinessId(), accessibleToUsers: ['jane'] }, 'completed');

  await page.goto('/workflows');

  const headings = caseList(page).locator('thead th');
  await expect(headings).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created']);
  await primaryFilters(page).getByRole('button', { name: /^Done/ }).click();
  await expect(headings).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created', 'Ended']);
  await primaryFilters(page).getByRole('button', { name: /^In progress/ }).click();
  await expect(headings).toHaveText(['Select', 'Business id', 'Title', 'Notes', 'Created']);
});

test('WL-014 the case list is the list component with the kind case', () => {
  const sourceOf = (file: string) => readFileSync(join('packages', 'ui', 'src', file), 'utf8');
  const caseList = sourceOf('workflows/WorkflowList.tsx');
  const taskList = sourceOf('tasks/TaskList.tsx');

  // Both lists draw the one list component, each with the kind of its rows.
  expect(caseList).toMatch(/<RowList kind=\{caseKind\} \/>/);
  expect(taskList).toMatch(/<RowList kind=\{userTaskKinds\[list\]\} \/>/);
  // The case list brings no paging, window of rows, search, filter, sorting, selection, status line
  // or updates of its own. It names only what differs.
  const imports = [...caseList.matchAll(/from '([^']+)'/g)].map(([, path]) => path);
  const partsOfTheListComponent =
    /^\.\.\/(lists\/(window\/|search\/|selection|StatusLine|PrimaryFilter|ListGrid|useListPage|useChosenPrimaryFilter|usePrimaryFilterCounts|useRowsKeptUpToDate)|updates\/)/;
  expect(imports.filter((path) => partsOfTheListComponent.test(path))).toEqual([]);
  expect(imports).toContain('../lists/RowList');
});

test('TF-024 a case opens in the same tab', async ({ page, context, loginAs }) => {
  await loginAs('jane');
  const workflowId = await reportWorkflow(page.request, { accessibleToUsers: ['jane'], title: { en: 'Loan for Max' } });
  await page.goto('/workflows');
  const tabsBefore = context.pages().length;
  // A value of this page that a reload would lose.
  await page.evaluate(() => Object.assign(window, { stillTheSamePage: true }));
  let opensATab = false;
  context.on('page', () => {
    opensATab = true;
  });

  await caseList(page).getByRole('link', { name: 'Loan for Max' }).click();

  await expect(page).toHaveURL(`/workflows/${workflowId}`);
  // Inside the application: no reload, and no tab of its own.
  expect(await page.evaluate(() => (window as unknown as { stillTheSamePage?: boolean }).stillTheSamePage)).toBe(true);
  expect(opensATab).toBe(false);
  expect(context.pages()).toHaveLength(tabsBefore);
});

test.describe('WL-014 the tests of search and paging also run on the case list', () => {
  const isAPageOfCases = (request: Request) => request.method() === 'POST' && pathOfTheCaseList.test(new URL(request.url()).pathname);
  const searchQueriesOf = (request: Request) => (request.postDataJSON() as { searchQueries?: unknown[] }).searchQueries ?? [];
  const searchField = (page: Page) => page.getByRole('toolbar', { name: 'Tools' }).getByRole('combobox', { name: 'Search' });

  test('WL-014 SRCH-001 SRCH-005 SRCH-007 full-text search, filter and sort of the case list', async ({ page, loginAs }) => {
    await loginAs('jane');
    const anna = `C-b-${randomUUID().slice(0, 6)}`;
    const bert = `C-c-${randomUUID().slice(0, 6)}`;
    const carl = `C-a-${randomUUID().slice(0, 6)}`;
    await reportWorkflow(page.request, { businessId: anna, accessibleToUsers: ['jane'], detailsFulltextSearch: 'Anna Meier loan' });
    await reportWorkflow(page.request, { businessId: bert, accessibleToUsers: ['jane'], detailsFulltextSearch: 'Bert Huber loan' });
    await reportWorkflow(page.request, { businessId: carl, accessibleToUsers: ['jane'], detailsFulltextSearch: 'Carl Huber lease' });
    await page.goto('/workflows');
    await expect(rowsOf(page)).toHaveCount(3);

    // SRCH-001: the full-text search, and its x button.
    await searchField(page).fill('Meier');
    await searchField(page).press('Enter');
    await expect(rowsOf(page)).toHaveText([new RegExp(anna)]);
    await page.getByRole('button', { name: 'Clear the search' }).click();
    await expect(rowsOf(page)).toHaveCount(3);

    // SRCH-005: a filter on the column of the business id.
    const filtered = page.waitForRequest(isAPageOfCases);
    await page.getByRole('button', { name: 'Filter Business id' }).click();
    const filterField = page.getByRole('dialog', { name: 'Filter Business id' }).getByRole('textbox');
    await filterField.fill(bert);
    await filterField.press('Enter');
    expect(searchQueriesOf(await filtered)).toEqual([{ path: 'businessId', query: bert, caseInsensitive: true }]);
    await expect(rowsOf(page)).toHaveText([new RegExp(bert)]);
    await page.getByRole('button', { name: 'Reset searches and filters' }).click();
    await expect(rowsOf(page)).toHaveCount(3);

    // SRCH-007: a header sorts and turns.
    const businessIds = rowsOf(page).locator('td[data-column="businessId"]');
    const sortButton = caseList(page).locator('th[data-column="businessId"]').getByRole('button', { name: 'Business id', exact: true });
    await sortButton.click();
    await expect(businessIds).toHaveText([carl, anna, bert]);
    await sortButton.click();
    await expect(businessIds).toHaveText([bert, anna, carl]);
  });

  test.describe('with 30,000 cases in progress and 30,000 done', () => {
    test.beforeEach(async ({ page }) => {
      await reportBulkData(page.request, 0, 0, { open: 30_000, closed: 30_000 });
    });

    test.afterAll(async ({ request }) => {
      // The next tests read short lists.
      await forgetAllUserTasksAndCases(request);
    });

    test('WL-014 SRCH-010 SRCH-011 SRCH-012 the case list pages through a window with one timestamp', async ({ page, loginAs }) => {
      await loginAs('jane');
      const requests = recordListRequests(page, pathOfTheCaseList);
      await page.goto('/workflows');
      await waitUntilEveryRowHasItsData(page);
      await expect(primaryFilters(page).getByRole('button', { name: /^In progress/ })).toHaveText('In progress (30,000)');

      // SRCH-010: only the rows near the visible area exist, and the first pages are dropped.
      await scrollToTheRow(page, 15_000);
      await waitUntilEveryRowHasItsData(page);
      const drawn = await indexesOfTheDrawnRows(page);
      expect(drawn.length).toBeLessThan(60);
      expect(drawn[0]).toBeGreaterThan(14_900);
      expect(await pagesInTheWindow(page)).not.toContain(0);
      await expect(listGrid(page)).toHaveCount(1);

      // SRCH-011 and SRCH-012: every later request sends the start timestamp, every request asks
      // for 20 rows and for the primary filter.
      expect(requests.length).toBeGreaterThan(2);
      const [first, ...further] = requests;
      expect(first.initialTimestamp).toBeNull();
      const startedAt = await first.serverTimestamp;
      for (const request of further) {
        expect(request.initialTimestamp, `page ${request.pageNumber}`).toBe(startedAt);
      }
      const requestsInProgress = requests.length;
      await primaryFilters(page).getByRole('button', { name: /^Done/ }).click();
      await waitUntilEveryRowHasItsData(page);
      requests.forEach((request, index) => {
        expect(request.pageSize).toBe(pageSize);
        expect(request.mode).toBe(index < requestsInProgress ? 'InProgress' : 'Done');
      });
      expect(requests.length).toBeGreaterThan(requestsInProgress);
    });
  });
});

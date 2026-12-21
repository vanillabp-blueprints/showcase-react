// The task list shows the columns the workflow modules bring for their rows, after the fixed
// columns of the cockpit. Each test serves the list part of the test modules with columns of its
// own, so it knows exactly which columns a row brings.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import { drawnRows, listGrid, scrollToTheRow, waitUntilEveryRowHasItsData } from './fixtures/lists.ts';
import { angularModule, fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from './fixtures/reports.ts';

test.beforeEach(async ({ request, loginAs }) => {
  await forgetAllUserTasksAndCases(request);
  for (const module of testModules) {
    await registerModule(request, module.id);
  }
  await loginAs(moduleTester);
});

test.afterEach(async ({ request }) => {
  for (const module of testModules) {
    await forgetModule(request, module.id);
  }
});

interface TestColumn {
  title: Record<string, string>;
  path: string;
  priority: number;
  type?: string;
  show?: boolean;
  width?: string;
  resizeable?: boolean;
}

const column = (path: string, title: string, priority: number, more: Partial<TestColumn> = {}): TestColumn => ({
  title: { en: title, de: `${title} (de)` },
  path,
  priority,
  type: 'value',
  ...more,
});

const withDefaults = (columns: TestColumn[]) =>
  columns.map((each) => ({ width: '', show: true, sortable: false, filterable: false, resizeable: false, ...each }));

/** Serves this code in place of the build of the list part of the module. */
async function serveListPart(page: Page, module: TestModule, code: string) {
  await page.route(`**${fileOfEntry(module, 'UserTaskList')}`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
}

/** Serves the list part of the module in place of its build: every row of the module gets these columns. */
async function serveColumns(page: Page, module: TestModule, columns: TestColumn[]) {
  await serveListPart(page, module, `export const userTaskListColumns = () => (${JSON.stringify(withDefaults(columns))});`);
}

let tasksSoFar = 0;

/**
 * Reports user tasks of the module. Their due dates come one minute after the other, from `firstDue`,
 * and the list sorts by the due date, so the rows of one call stand together in the list.
 */
async function reportTasksOf(page: Page, module: TestModule, count: number, firstDue: string, details: (number: number) => Record<string, unknown> = () => ({})) {
  const ids: string[] = [];
  for (let start = 0; start < count; start += 20) {
    const numbers = Array.from({ length: Math.min(20, count - start) }, (_, offset) => start + offset);
    ids.push(
      ...(await Promise.all(
        numbers.map((number) =>
          reportUserTask(page.request, {
            workflowModuleId: module.id,
            candidateGroups: ['CUSTOMER_SERVICE'],
            title: { en: `${module.process} ${number}` },
            bpmnProcessId: module.process,
            taskDefinition: module.task,
            businessId: `B-${(tasksSoFar += 1)}`,
            dueDate: new Date(Date.parse(firstDue) + number * 60_000).toISOString(),
            details: details(number),
          }),
        ),
      )),
    );
  }
  return ids;
}

async function chooseLanguage(page: Page, nameOfTheLanguage: string) {
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage }).click();
  await page.keyboard.press('Escape');
}

/** The titles of the columns of the modules, in the order of the header. */
const moduleHeadings = (page: Page) => listGrid(page).locator('thead [data-column^="module:"]').allTextContents();

/** The cell of a column of a module in the row of a user task. */
const cellOf = (page: Page, userTaskId: string, path: string) => listGrid(page).locator(`tr[data-row-id="${userTaskId}"] [data-column="module:${path}"]`);

/** Writes down the columns of the module in the header when the first row appears. */
async function noteTheHeaderAtTheFirstRow(page: Page) {
  await page.addInitScript(() => {
    const watch = () => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('[data-list-grid] tbody tr[data-row-id]')) {
          (window as unknown as { headerAtTheFirstRow: string[] }).headerAtTheFirstRow = [
            ...document.querySelectorAll('[data-list-grid] thead [data-column^="module:"]'),
          ].map((cell) => cell.textContent ?? '');
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) watch();
    else document.addEventListener('DOMContentLoaded', watch);
  });
  return () => page.evaluate(() => (window as unknown as { headerAtTheFirstRow?: string[] }).headerAtTheFirstRow);
}

test('COL-001 the first 20 rows give the columns, then the window', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.amount', 'Amount', 10)]);
  await serveColumns(page, vueModule, [column('details.car', 'Car', 20)]);
  await serveColumns(page, angularModule, [column('details.fare', 'Fare', 30)]);
  await reportTasksOf(page, reactModule, 20, '2027-01-01T08:00:00Z');
  await reportTasksOf(page, vueModule, 20, '2027-02-01T08:00:00Z');
  await reportTasksOf(page, angularModule, 140, '2027-03-01T08:00:00Z');
  const headerAtTheFirstRow = await noteTheHeaderAtTheFirstRow(page);

  // The first page holds only rows of the React module. The list shows its column from the start.
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  expect(await headerAtTheFirstRow()).toEqual(expect.arrayContaining(['Amount']));
  // The next page comes into the window, and its column is added at the place of its priority.
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Car']);

  // Far down, the first pages leave the window, and their columns go with them.
  await scrollToTheRow(page, 170);
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Fare']);
  // Back at the top they come again.
  await scrollToTheRow(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Car']);
});

test('COL-003 a column with the same path shows once', async ({ page }) => {
  // Two modules bring the same path with titles of their own. The first row in the window decides.
  await serveColumns(page, reactModule, [column('details.amount', 'Loan amount', 10)]);
  await serveColumns(page, vueModule, [column('details.amount', 'Deposit', 10), column('details.car', 'Car', 20)]);
  const [firstRow] = await reportTasksOf(page, reactModule, 3, '2027-01-01T08:00:00Z', (number) => ({ amount: 1000 + number }));
  const [rental] = await reportTasksOf(page, vueModule, 3, '2027-02-01T08:00:00Z', (number) => ({ amount: 50 + number, car: 'Golf' }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  expect(await moduleHeadings(page)).toEqual(['Loan amount', 'Car']);
  await expect(cellOf(page, firstRow, 'details.amount')).toHaveText('1,000');
  await expect(cellOf(page, rental, 'details.amount')).toHaveText('50');

  // Sorted by the due date the other way, the rentals come first, and their title wins.
  const sortByTheDueDate = listGrid(page).locator('thead [data-column="due"]').getByRole('button');
  await sortByTheDueDate.click();
  await sortByTheDueDate.click();
  await expect(drawnRows(page).first()).toHaveAttribute('data-row-id', /^task-/);
  await expect.poll(() => drawnRows(page).first().getAttribute('data-row-id')).not.toBe(firstRow);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Deposit', 'Car']);
});

test('COL-004 module columns follow the fixed ones by priority', async ({ page }) => {
  await serveColumns(page, reactModule, [
    column('details.second', 'Second', 20),
    column('details.hidden', 'Hidden', 1, { show: false }),
    column('details.first', 'First', 5),
    // A module column with the path of a fixed column does not replace it.
    column('title', 'Not the title', 0),
  ]);
  await serveColumns(page, vueModule, [column('details.third', 'Third', 30)]);
  await reportTasksOf(page, reactModule, 2, '2027-01-01T08:00:00Z');
  await reportTasksOf(page, vueModule, 2, '2027-01-02T08:00:00Z');

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const allColumns = await listGrid(page).locator('thead th').evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-column')));
  const firstModuleColumn = allColumns.findIndex((name) => name?.startsWith('module:'));
  // The fixed columns come first, without a module column between them.
  expect(allColumns.slice(firstModuleColumn).every((name) => name?.startsWith('module:'))).toBe(true);
  expect(allColumns.slice(0, firstModuleColumn)).toContain('title');
  expect(await moduleHeadings(page)).toEqual(['First', 'Second', 'Third']);
});

test('COL-005 a failed module keeps its rows with a note', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await serveColumns(page, reactModule, [column('details.amount', 'Amount', 10)]);
  // The list part of the Vue module does not load.
  await page.route(`**${fileOfEntry(vueModule, 'UserTaskList')}`, (route) => route.abort());
  const [loan] = await reportTasksOf(page, reactModule, 2, '2027-01-01T08:00:00Z', () => ({ amount: 1200 }));
  const [rental] = await reportTasksOf(page, vueModule, 2, '2027-01-02T08:00:00Z', () => ({ amount: 70 }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect(drawnRows(page)).toHaveCount(4);
  // The rows of the Vue module show their fixed columns, and a note where the module would have filled cells.
  await expect(listGrid(page).locator(`tr[data-row-id="${rental}"] [data-column="businessId"]`)).not.toBeEmpty();
  await expect(cellOf(page, rental, 'details.amount')).toHaveText('Not loaded');
  await cellOf(page, rental, 'details.amount').locator('[data-module-not-loaded]').hover();
  await expect(page.getByRole('tooltip')).toHaveText(`The columns of the module ${vueModule.id} could not be loaded.`);
  await expect(cellOf(page, loan, 'details.amount')).toHaveText('1,200');
  expect(errors).toEqual([]);
});

test('COL-006 a value cell is localised and aligned', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.amount', 'Amount', 10), column('details.customer', 'Customer', 20)]);
  const amounts = [1234567, 1234.5, 7.25];
  const ids = await reportTasksOf(page, reactModule, 3, '2027-01-01T08:00:00Z', (number) => ({ amount: amounts[number], customer: `Customer ${number}` }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect(cellOf(page, ids[0], 'details.amount')).toHaveText('1,234,567');
  await expect(cellOf(page, ids[1], 'details.amount')).toHaveText('1,234.5');
  await expect(cellOf(page, ids[2], 'details.amount')).toHaveText('7.25');

  // Numbers stand right, with their decimal marks one below the other; text stands left.
  const rightEdgeOf = async (id: string, path: string) => {
    const cell = (await cellOf(page, id, path).boundingBox())!;
    const value = (await cellOf(page, id, path).locator('[data-value-kind]').boundingBox())!;
    return { cellRight: cell.x + cell.width, valueRight: value.x + value.width, cellLeft: cell.x, valueLeft: value.x };
  };
  const number = await rightEdgeOf(ids[0], 'details.amount');
  expect(number.cellRight - number.valueRight).toBeLessThan(20);
  const text = await rightEdgeOf(ids[0], 'details.customer');
  expect(text.valueLeft - text.cellLeft).toBeLessThan(20);
  const marks = await Promise.all([ids[1], ids[2]].map(async (id) => (await cellOf(page, id, 'details.amount').locator('[data-decimal-mark]').boundingBox())!.x));
  expect(Math.abs(marks[0] - marks[1])).toBeLessThan(1);

  // In German the separators change.
  await chooseLanguage(page, 'Deutsch');
  await expect(cellOf(page, ids[0], 'details.amount')).toHaveText('1.234.567');
  await expect(cellOf(page, ids[1], 'details.amount')).toHaveText('1.234,5');
});

test('COL-007 a boolean shows Yes or No in the language', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.urgent', 'Urgent', 10)]);
  const [urgent, notUrgent] = await reportTasksOf(page, reactModule, 2, '2027-01-01T08:00:00Z', (number) => ({ urgent: number === 0 }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect(cellOf(page, urgent, 'details.urgent')).toHaveText('Yes');
  await expect(cellOf(page, notUrgent, 'details.urgent')).toHaveText('No');
  await chooseLanguage(page, 'Deutsch');
  await expect(cellOf(page, urgent, 'details.urgent')).toHaveText('Ja');
  await expect(cellOf(page, notUrgent, 'details.urgent')).toHaveText('Nein');
});

test('COL-008 an i18n cell shows the language of the user', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.product', 'Product', 10, { type: 'i18n' })]);
  const labels = [{ en: 'Car loan', de: 'Autokredit' }, { en: 'Only English' }];
  const [both, onlyEnglish] = await reportTasksOf(page, reactModule, 2, '2027-01-01T08:00:00Z', (number) => ({ product: labels[number] }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect(cellOf(page, both, 'details.product')).toHaveText('Car loan');
  await chooseLanguage(page, 'Deutsch');
  await expect(cellOf(page, both, 'details.product')).toHaveText('Autokredit');
  // Without a German text the cell falls back to the default language.
  await expect(cellOf(page, onlyEnglish, 'details.product')).toHaveText('Only English');
});

test('COL-009 a person cell shows displayShort and details on mouse-over', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.officer', 'Officer', 10, { type: 'person' })]);
  const officers = [
    { id: 'jdoe', display: 'Jane Doe', displayShort: 'J. Doe', email: 'jane@acme.com' },
    { id: 'mmax', email: 'max@acme.com' },
    { id: 'nobody' },
  ];
  const ids = await reportTasksOf(page, reactModule, 3, '2027-01-01T08:00:00Z', (number) => ({ officer: officers[number] }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect(cellOf(page, ids[0], 'details.officer')).toHaveText('J. Doe');
  await expect(cellOf(page, ids[1], 'details.officer')).toHaveText('max@acme.com');
  await expect(cellOf(page, ids[2], 'details.officer')).toHaveText('nobody');
  await cellOf(page, ids[0], 'details.officer').locator('[data-person]').hover();
  const details = page.getByRole('tooltip').locator('[data-person-details] > div');
  await expect(details).toHaveText(['Jane Doe', '', 'jdoe', 'jane@acme.com']);
});

test.describe('in the time zone of Los Angeles', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('COL-010 a date cell shows the localised date', async ({ page }) => {
    await serveColumns(page, reactModule, [column('details.decidedOn', 'Decided on', 10, { type: 'date' })]);
    const [userTaskId] = await reportTasksOf(page, reactModule, 1, '2027-01-01T08:00:00Z', () => ({ decidedOn: '2027-01-05' }));

    await page.goto('/tasks');
    await waitUntilEveryRowHasItsData(page);
    // The day stays the fifth, west of UTC as well.
    await expect(cellOf(page, userTaskId, 'details.decidedOn')).toHaveText('Jan 5, 2027');
    await chooseLanguage(page, 'Deutsch');
    await expect(cellOf(page, userTaskId, 'details.decidedOn')).toHaveText('05.01.2027');
  });
});

test.describe('in the time zone of Vienna', () => {
  test.use({ timezoneId: 'Europe/Vienna' });

  test('COL-011 a date-time cell shows date and time without T', async ({ page }) => {
    await serveColumns(page, reactModule, [column('details.receivedAt', 'Received', 10, { type: 'date-time' })]);
    const [userTaskId] = await reportTasksOf(page, reactModule, 1, '2027-01-01T08:00:00Z', () => ({ receivedAt: '2027-01-05T13:30:45Z' }));

    await page.goto('/tasks');
    await waitUntilEveryRowHasItsData(page);
    const cell = cellOf(page, userTaskId, 'details.receivedAt');
    await expect(cell).toHaveText(/^Jan 5, 2027 2:30\sPM$/);
    expect(await cell.textContent()).not.toContain('T');
    await cell.locator('[data-temporal]').hover();
    await expect(page.getByRole('tooltip')).toHaveText(/^Jan 5, 2027 2:30:45\sPM$/);
    await page.mouse.move(0, 0);
    await chooseLanguage(page, 'Deutsch');
    await expect(cell).toHaveText('05.01.2027 14:30');
  });

  test('COL-012 a time cell shows hour and minute', async ({ page }) => {
    await serveColumns(page, reactModule, [column('details.callAt', 'Call at', 10, { type: 'time' })]);
    const times = ['09:05:30', '17:45'];
    const [withSeconds, withoutSeconds] = await reportTasksOf(page, reactModule, 2, '2027-01-01T08:00:00Z', (number) => ({ callAt: times[number] }));

    await page.goto('/tasks');
    await waitUntilEveryRowHasItsData(page);
    await expect(cellOf(page, withSeconds, 'details.callAt')).toHaveText(/^9:05\sAM$/);
    await expect(cellOf(page, withoutSeconds, 'details.callAt')).toHaveText(/^5:45\sPM$/);
    await cellOf(page, withSeconds, 'details.callAt').locator('[data-temporal]').hover();
    await expect(page.getByRole('tooltip')).toHaveText(/^9:05:30\sAM$/);
    // A time without seconds has nothing more to show on mouse-over.
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await cellOf(page, withoutSeconds, 'details.callAt').locator('[data-temporal]').hover();
    await page.waitForTimeout(500);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });
});

test('COL-013 an object shows a short note', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.address', 'Address', 10), column('details.city', 'City', 20, { type: undefined })]);
  const [userTaskId] = await reportTasksOf(page, reactModule, 1, '2027-01-01T08:00:00Z', () => ({ address: { street: 'Main Street 1' }, city: { name: 'Vienna' } }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  for (const path of ['details.address', 'details.city']) {
    await expect(cellOf(page, userTaskId, path)).toHaveText('Needs a type');
    expect(await cellOf(page, userTaskId, path).textContent()).not.toContain('[object Object]');
  }
  await cellOf(page, userTaskId, 'details.address').locator('[data-needs-a-type]').hover();
  await expect(page.getByRole('tooltip')).toContainText('details.address');
});

test('COL-016 the column function is called for every loaded row', async ({ page }) => {
  // The function writes down each row it gets, and only a row with a remark brings the column of the remark.
  const amount = withDefaults([column('details.amount', 'Amount', 10)]);
  const remark = withDefaults([column('details.remark', 'Remark', 20)]);
  await serveListPart(
    page,
    reactModule,
    `export const userTaskListColumns = (userTask) => {
       (window.rowsGivenToTheColumns ??= []).push(userTask.id);
       return userTask.details.remark ? ${JSON.stringify([...amount, ...remark])} : ${JSON.stringify(amount)};
     };`,
  );
  // Only the last of 30 rows has a remark, after the first 20 rows that give the starting columns.
  const ids = await reportTasksOf(page, reactModule, 30, '2027-01-01T08:00:00Z', (number) => (number === 29 ? { remark: 'Call back' } : {}));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Remark']);
  const rowsGiven = await page.evaluate(() => (window as unknown as { rowsGivenToTheColumns: string[] }).rowsGivenToTheColumns);
  expect(new Set(rowsGiven)).toEqual(new Set(ids));
  await scrollToTheRow(page, 29);
  await expect(cellOf(page, ids[29], 'details.remark')).toHaveText('Call back');
});

test('COL-020 list parts load only for loaded rows and once per build', async ({ page }) => {
  await serveColumns(page, reactModule, [column('details.amount', 'Amount', 10)]);
  await serveColumns(page, vueModule, [column('details.car', 'Car', 20)]);
  await serveColumns(page, angularModule, [column('details.fare', 'Fare', 30)]);
  const loadsOfTheListPart = new Map<string, number>();
  page.on('request', (request) => {
    for (const module of testModules) {
      if (request.url().endsWith(fileOfEntry(module, 'UserTaskList'))) {
        loadsOfTheListPart.set(module.id, (loadsOfTheListPart.get(module.id) ?? 0) + 1);
      }
    }
  });
  // The rows of the Angular module stand far below the window of the first rows.
  await reportTasksOf(page, reactModule, 5, '2027-01-01T08:00:00Z');
  await reportTasksOf(page, vueModule, 160, '2027-02-01T08:00:00Z');
  await reportTasksOf(page, angularModule, 5, '2027-03-01T08:00:00Z');

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Car']);
  expect(loadsOfTheListPart.get(angularModule.id)).toBeUndefined();

  // At the end of the list the rows of the Angular module are loaded, and so is its list part.
  await scrollToTheRow(page, 169);
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Car', 'Fare']);

  // Back at the top, and in the other task list and back again, no part is loaded a second time.
  await scrollToTheRow(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Car']);
  const lists = page.getByRole('group', { name: 'Lists' });
  await lists.getByRole('button', { name: /^My tasks/ }).click();
  await expect(page).toHaveURL('/my-tasks');
  await lists.getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveURL('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => moduleHeadings(page)).toEqual(['Amount', 'Car']);
  expect(Object.fromEntries(loadsOfTheListPart)).toEqual({ [reactModule.id]: 1, [vueModule.id]: 1, [angularModule.id]: 1 });
});

/** The width of the header of a column, in pixels. */
async function widthOfTheColumn(page: Page, column: string) {
  return (await listGrid(page).locator(`thead [data-column="${column}"]`).boundingBox())!.width;
}

/** Drags the right edge of the header of a column by this many pixels. */
async function dragTheRightEdge(page: Page, column: string, pixels: number) {
  const edge = (await listGrid(page).locator(`thead [data-column="${column}"]`).getByRole('separator').boundingBox())!;
  const x = edge.x + edge.width / 2;
  const y = edge.y + edge.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + pixels / 2, y, { steps: 5 });
  await page.mouse.move(x + pixels, y, { steps: 5 });
  await page.mouse.up();
}

test('COL-022 a column can be resized and keeps its width', async ({ page }) => {
  await serveColumns(page, reactModule, [
    column('details.amount', 'Amount', 10, { width: '100px', resizeable: true }),
    column('details.car', 'Car', 20, { width: '100px' }),
  ]);
  await reportTasksOf(page, reactModule, 3, '2027-01-01T08:00:00Z', (number) => ({ amount: 1000 + number, car: 'Golf' }));
  // The pointer must stay inside the window while it drags the edges to the right.
  await page.setViewportSize({ width: 1800, height: 900 });

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const header = listGrid(page).locator('thead');
  // A module column without `resizeable`, the checkbox and the candidates have no edge to drag.
  for (const column of ['module:details.car', 'id', 'candidateUsers']) {
    await expect(header.locator(`[data-column="${column}"]`).getByRole('separator')).toHaveCount(0);
  }
  await expect(header.locator('[data-column="businessId"]').getByRole('separator')).toHaveCount(1);

  const amountBefore = await widthOfTheColumn(page, 'module:details.amount');
  await dragTheRightEdge(page, 'module:details.amount', 80);
  await expect.poll(() => widthOfTheColumn(page, 'module:details.amount')).toBeGreaterThan(amountBefore + 75);
  expect(await widthOfTheColumn(page, 'module:details.amount')).toBeLessThan(amountBefore + 85);
  // A fixed column without a width of its own shares the free room of the list. It starts from the
  // width it has when the drag starts.
  const businessIdBefore = await widthOfTheColumn(page, 'businessId');
  await dragTheRightEdge(page, 'businessId', 60);
  await expect.poll(() => widthOfTheColumn(page, 'businessId')).toBeGreaterThan(businessIdBefore + 55);
  const amountAfter = await widthOfTheColumn(page, 'module:details.amount');
  const businessIdAfter = await widthOfTheColumn(page, 'businessId');

  // The widths are settings of the user on the server, per list and path, so they hold after a reload.
  const settingOf = (key: string) =>
    page.evaluate(async (path) => (await fetch(`/gui/api/v1/app/current-user/settings/${path}`)).status, key);
  await expect.poll(() => settingOf('bc:columns:all-tasks:width:details:amount')).toBe(200);
  await expect.poll(() => settingOf('bc:columns:all-tasks:width:businessId')).toBe(200);
  await page.reload();
  await waitUntilEveryRowHasItsData(page);
  await expect.poll(() => widthOfTheColumn(page, 'module:details.amount')).toBeCloseTo(amountAfter, 0);
  expect(await widthOfTheColumn(page, 'businessId')).toBeCloseTo(businessIdAfter, 0);
});

test('COL-023 a long value is cut with an ellipsis', async ({ page }) => {
  const longRemark = 'The customer asked to be called back after the holidays, in the morning only';
  await serveColumns(page, reactModule, [column('details.remark', 'Remark', 10, { width: '120px' })]);
  const [userTaskId] = await reportTasksOf(page, reactModule, 1, '2027-01-01T08:00:00Z', () => ({ remark: longRemark }));

  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const cell = cellOf(page, userTaskId, 'details.remark');
  const text = cell.locator('[data-cell-text]');
  // The cell keeps the width of its column, and the text is cut with an ellipsis at that width.
  expect((await cell.boundingBox())!.width).toBeLessThan(170);
  const look = await text.evaluate((element) => ({
    isCut: element.scrollWidth > element.clientWidth,
    textOverflow: getComputedStyle(element).textOverflow,
  }));
  expect(look).toEqual({ isCut: true, textOverflow: 'ellipsis' });
  await text.hover();
  await expect(page.getByRole('tooltip')).toHaveText(longRemark);
});

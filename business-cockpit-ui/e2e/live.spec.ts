// The lists and the open task follow the changes of others without a reload (`Q-LIVE-MODE` is
// `live`). The simulator sends an event on its update stream for each change: for every report of
// the BPMS API, and for every change a user makes over the GUI API.
import { randomUUID } from 'node:crypto';
import { request as requestOfPlaywright, type Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { listGrid } from './fixtures/lists.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule, testModules } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, suspendUserTask, type UserTaskReport } from './fixtures/reports.ts';

const groupOfTheClerks = 'CUSTOMER_SERVICE';
const groupOfJane = 'LOAN_OFFICERS';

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

/** Collects every console error and every uncaught error of the page, except the normal 404 lines. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** The report of a task of the React test module that the clerks and Jane may work on. */
const taskReport = (title: string, more: UserTaskReport = {}): UserTaskReport => ({
  workflowModuleId: reactModule.id,
  candidateGroups: [groupOfTheClerks, groupOfJane],
  title: { en: title },
  bpmnProcessId: reactModule.process,
  taskDefinition: reactModule.task,
  ...more,
});

const reportTask = (page: Page, title: string, more: UserTaskReport = {}) => reportUserTask(page.request, taskReport(title, more));

const rowOf = (page: Page, userTaskId: string) => listGrid(page).locator(`tr[data-row-id="${userTaskId}"]`);

/** Opens the list of all tasks and waits until it shows the row. */
async function openTheListWith(page: Page, userTaskId: string) {
  await page.goto('/tasks');
  await expect(rowOf(page, userTaskId)).toBeVisible();
  // The stream is open once its first event came; a change before that would only reach the list
  // through the first `RELOAD`.
  await page.waitForTimeout(500);
}

/** Signs another user in on a request context of its own, as a second browser would be. */
async function anotherUser(userId: string) {
  const context = await requestOfPlaywright.newContext({ baseURL: test.info().project.use.baseURL });
  expect((await context.post(`/dev-shell/user/${userId}`)).status()).toBe(200);
  return context;
}

/** Writes the note of a task as the given request context, so as the user signed in there. */
async function writeTheNote(request: { patch: Page['request']['patch'] }, userTaskId: string, text: string) {
  const answer = await request.patch(`/gui/api/v1/usertask/${userTaskId}/note`, { data: { text } });
  expect(answer.status(), await answer.text()).toBe(200);
}

test('LIVE-001 a new task appears highlighted as new', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  await openTheListWith(page, known);
  await expect(rowOf(page, known)).toHaveAttribute('data-row-marker', 'INITIAL');

  // The workflow module reports a new task: it appears without a reload, highlighted as new.
  const created = await reportTask(page, 'Created meanwhile');
  await expect(rowOf(page, created)).toBeVisible();
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  await expect(rowOf(page, created)).toContainText('Created meanwhile');
  await expect(rowOf(page, known)).toHaveAttribute('data-row-marker', 'INITIAL');
  // The colour of a new row, from the theme, and not the colour of the row that was there before.
  const backgroundOf = (userTaskId: string) => rowOf(page, userTaskId).evaluate((row) => getComputedStyle(row).backgroundColor);
  expect(await backgroundOf(created)).not.toBe(await backgroundOf(known));
  expect(errors).toEqual([]);
});

test('LIVE-002 a changed task is updated in place and highlighted', async ({ page }) => {
  const errors = errorsOf(page);
  const changedByJane = await reportTask(page, 'Changed by Jane');
  const changedByMe = await reportTask(page, 'Changed by me');
  await openTheListWith(page, changedByJane);
  const placeOf = (userTaskId: string) => rowOf(page, userTaskId).getAttribute('aria-rowindex');
  const placeBefore = await placeOf(changedByJane);

  // Another user changes a task: the row shows the new data in place, highlighted as changed.
  const jane = await anotherUser('jane');
  await writeTheNote(jane, changedByJane, 'Jane called the customer');
  await expect(rowOf(page, changedByJane)).toContainText('Jane called the customer');
  await expect(rowOf(page, changedByJane)).toHaveAttribute('data-row-marker', 'UPDATED');
  expect(await placeOf(changedByJane)).toBe(placeBefore);
  await jane.dispose();

  // The user's own change only shows the new data.
  await writeTheNote(page.request, changedByMe, 'I called the customer');
  await expect(rowOf(page, changedByMe)).toContainText('I called the customer');
  await expect(rowOf(page, changedByMe)).toHaveAttribute('data-row-marker', 'INITIAL');
  expect(errors).toEqual([]);
});

test('LIVE-003 an ended task stays and takes the look of its end', async ({ page }) => {
  const errors = errorsOf(page);
  const toComplete = await reportTask(page, 'To complete');
  const toCancel = await reportTask(page, 'To cancel');
  const toSuspend = await reportTask(page, 'To suspend');
  await openTheListWith(page, toComplete);

  // The module ends two tasks while the user watches. They stay in the list of open tasks, with the
  // look of their end.
  const end = (userTaskId: string, title: string, how: 'completed' | 'cancelled') =>
    page.request.post(`/bpms/api/v1_1/usertask/${userTaskId}/${how}`, {
      data: { id: `event-${randomUUID()}`, userTaskId, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport(title) },
    });
  expect((await end(toComplete, 'To complete', 'completed')).status()).toBe(200);
  expect((await end(toCancel, 'To cancel', 'cancelled')).status()).toBe(200);
  await expect(rowOf(page, toComplete)).toHaveAttribute('data-row-state', 'completed');
  await expect(rowOf(page, toComplete)).toHaveAttribute('data-row-marker', 'ENDED');
  await expect(rowOf(page, toCancel)).toHaveAttribute('data-row-state', 'cancelled');
  await expect(rowOf(page, toCancel)).toHaveAttribute('data-row-marker', 'ENDED');
  await expect(rowOf(page, toCancel).getByRole('link', { name: 'To cancel' })).toHaveCSS('text-decoration-line', 'line-through');

  // A task suspended while the user watches gets the look of a suspended row, and its normal look
  // back when it is activated again.
  await suspendUserTask(page.request, toSuspend);
  await expect(rowOf(page, toSuspend)).toHaveAttribute('data-row-state', 'suspended');
  await suspendUserTask(page.request, toSuspend, false);
  await expect(rowOf(page, toSuspend)).toHaveAttribute('data-row-state', 'active');
  expect(errors).toEqual([]);
});

test('LIVE-004 a row the server no longer returns is marked removed', async ({ page }) => {
  const errors = errorsOf(page);
  const before = await reportTask(page, 'A before');
  const leaving = await reportTask(page, 'B leaving');
  const after = await reportTask(page, 'C after');
  await openTheListWith(page, leaving);
  const titlesInOrder = () => listGrid(page).locator('tr[data-row-id]').evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.rowId));
  const orderBefore = await titlesInOrder();

  // The module gives the task to another group: the user may no longer see it. The row stays where
  // it was, marked as removed, and the other rows keep their places.
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${leaving}/updated`, {
    data: { id: `event-${randomUUID()}`, userTaskId: leaving, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport('B leaving', { candidateGroups: ['BACK_OFFICE'] }) },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  await expect(rowOf(page, leaving)).toHaveAttribute('data-row-marker', 'REMOVED_FROM_LIST');
  expect(await titlesInOrder()).toEqual(orderBefore);
  await expect(rowOf(page, before)).toHaveAttribute('data-row-marker', 'INITIAL');
  await expect(rowOf(page, after)).toHaveAttribute('data-row-marker', 'INITIAL');

  // Opening the list again drops the row.
  await page.goto('/tasks');
  await expect(rowOf(page, before)).toBeVisible();
  await expect(rowOf(page, leaving)).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** Opens the page of the task and waits for its form. */
async function openTheTask(page: Page, userTaskId: string, title: string) {
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(title);
  await page.waitForTimeout(500);
}

test('TF-011 a change by somebody else on the open task shows a toast', async ({ page }) => {
  const errors = errorsOf(page);
  // Jane is a candidate user of the task, so the page knows her name.
  const userTaskId = await reportTask(page, 'Watched task', { candidateUsers: ['jane'] });
  const nameOfJane = ((await (await page.request.get(`/gui/api/v1/usertask/${userTaskId}`)).json()) as { candidateUsers: Array<{ displayShort: string }> }).candidateUsers[0].displayShort;
  await openTheTask(page, userTaskId, 'Watched task');
  const toast = page.locator('[data-change-by-others]');

  const jane = await anotherUser('jane');
  await writeTheNote(jane, userTaskId, 'Jane looks at it too');
  await expect(toast).toContainText(`${nameOfJane} has changed this task.`);
  await expect(page.getByRole('banner').getByRole('textbox', { name: 'Note' })).toHaveValue('Jane looks at it too');
  await jane.dispose();
  // The toast stays: neither the time nor a click elsewhere closes it, only its own button.
  await page.waitForTimeout(9_000);
  await page.getByRole('main').click({ position: { x: 5, y: 5 } });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Close' }).click();
  await expect(toast).toHaveCount(0);

  // A user who is neither the assignee nor a candidate is named by the user id.
  const officer = await anotherUser('officer');
  await writeTheNote(officer, userTaskId, 'The officer looks too');
  await expect(toast).toContainText('officer has changed this task.');
  await officer.dispose();
  expect(errors).toEqual([]);
});

test('TF-037 the toast comes only for an event of another user', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportTask(page, 'Quiet task', { assignee: moduleTester });
  await openTheTask(page, userTaskId, 'Quiet task');
  const toast = page.locator('[data-change-by-others]');
  const noteInTheHeader = page.getByRole('banner').getByRole('textbox', { name: 'Note' });

  // The user's own change: the page reads the task again, but no toast comes.
  await writeTheNote(page.request, userTaskId, 'My own note');
  await expect(noteInTheHeader).toHaveValue('My own note');
  // A change of the workflow module (`SYSTEM`): read again, no toast either.
  await suspendUserTask(page.request, userTaskId);
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'This task is suspended.' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(toast).toHaveCount(0);

  // The page decides from the event alone. The task as read again names nobody else, and still the
  // toast names the user of the event.
  await page.route(`**/gui/api/v1/usertask/${userTaskId}`, async (route) => {
    const response = await route.fetch();
    const userTask = await response.json();
    await route.fulfill({ response, json: { ...userTask, assignee: undefined, candidateUsers: [] } });
  });
  const jane = await anotherUser('jane');
  await writeTheNote(jane, userTaskId, 'Jane was here');
  await expect(toast).toContainText('jane has changed this task.');
  await jane.dispose();
  expect(errors).toEqual([]);
});

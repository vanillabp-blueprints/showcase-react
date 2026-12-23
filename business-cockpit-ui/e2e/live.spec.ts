// The lists and the open task follow the changes of others without a reload (`Q-LIVE-MODE` is
// `live`). The simulator sends an event on its update stream for each change: for every report of
// the BPMS API, and for every change a user makes over the GUI API.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { request as requestOfPlaywright, type Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { listGrid, pageSize, pagesInTheWindow, pathOfTheTaskLists, recordListRequests, rowHeight, scrollTo, scrollToTheRow, waitUntilEveryRowHasItsData } from './fixtures/lists.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule, testModules } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, reportWorkflow, suspendUserTask, type UserTaskReport } from './fixtures/reports.ts';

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

/** The workflow module gives the task to another group, so the users of the tests may no longer see it. */
async function giveToAnotherGroup(page: Page, userTaskId: string, title: string) {
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${userTaskId}/updated`, {
    data: { id: `event-${randomUUID()}`, userTaskId, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport(title, { candidateGroups: ['BACK_OFFICE'] }) },
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

/** The workflow module reports that the task was completed. */
async function complete(page: Page, userTaskId: string, title: string) {
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${userTaskId}/completed`, {
    data: { id: `event-${randomUUID()}`, userTaskId, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport(title) },
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

/** The ids of the rows the list draws now, in their order. */
const drawnIds = (page: Page) =>
  listGrid(page)
    .locator('tbody tr[data-row-id]')
    .evaluateAll((rows) =>
      rows
        .map((row) => ({ id: (row as HTMLElement).dataset.rowId!, index: Number(row.getAttribute('aria-rowindex')) }))
        .sort((first, second) => first.index - second.index)
        .map(({ id }) => id),
    );

test('LIVE-005 scrolling works with ended and removed rows', async ({ page }) => {
  const errors = errorsOf(page);
  const numberOfTasks = 90;
  const titles = Array.from({ length: numberOfTasks }, (_, index) => `Task ${String(index).padStart(2, '0')}`);
  const ids: string[] = [];
  for (const title of titles) {
    ids.push(await reportTask(page, title));
  }
  await openTheListWith(page, ids[0]);
  // Without a sort of the user, the simulator lists the tasks in the order they were reported.
  const orderOfTheServer = ids;
  expect((await drawnIds(page)).slice(0, 3)).toEqual(ids.slice(0, 3));

  // Two rows of the first page leave the list and one ends, while the user looks at the top. The
  // removed rows stay in their places, so the rows below them are drawn one place further down.
  const removed = [ids[2], ids[5]];
  await giveToAnotherGroup(page, ids[2], titles[2]);
  await giveToAnotherGroup(page, ids[5], titles[5]);
  await complete(page, ids[3], titles[3]);
  for (const userTaskId of removed) {
    await expect(rowOf(page, userTaskId)).toHaveAttribute('data-row-marker', 'REMOVED_FROM_LIST');
  }
  await expect(rowOf(page, ids[3])).toHaveAttribute('data-row-marker', 'ENDED');

  // Scrolling down loads the later pages. Each row of the server shows once, in the order of the
  // server, with no row left out and none twice, also past the pages that held the removed rows.
  const rowsOfTheServer = orderOfTheServer.filter((id) => !removed.includes(id));
  const seen = new Set<string>();
  await listGrid(page).hover();
  for (let step = 0; step < 45; step++) {
    await page.mouse.wheel(0, 3 * rowHeight);
    // The list draws a new scroll position in the next frame of the screen.
    await listGrid(page).evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await waitUntilEveryRowHasItsData(page);
    const drawn = (await drawnIds(page)).filter((id) => !removed.includes(id));
    const start = rowsOfTheServer.indexOf(drawn[0]);
    expect(drawn, `the rows drawn at step ${step}`).toEqual(rowsOfTheServer.slice(start, start + drawn.length));
    drawn.forEach((id) => seen.add(id));
  }
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  (await drawnIds(page)).forEach((id) => seen.add(id));
  expect(rowsOfTheServer.filter((id) => !seen.has(id))).toEqual([]);
  expect(await drawnIds(page).then((drawn) => drawn[drawn.length - 1])).toBe(ids[numberOfTasks - 1]);
  expect(errors).toEqual([]);
});

test('LIVE-006 the counts update after a change', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  await openTheListWith(page, known);
  const header = page.getByRole('banner');
  const primaryFilters = page.getByRole('group', { name: 'Show tasks' }).getByRole('button');
  await expect(header.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (1)');
  await expect(primaryFilters).toHaveText(['Open (1)', 'All open (1)', 'Closed']);

  // A new task counts in the header and in both primary filters of open tasks. A task put aside
  // until a later day counts only in `All open`.
  await reportTask(page, 'Created meanwhile');
  await expect(header.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (2)');
  await expect(primaryFilters).toHaveText(['Open (2)', 'All open (2)', 'Closed']);
  await reportTask(page, 'Put aside', { followUpDate: new Date(Date.now() + 7 * 24 * 3600_000).toISOString() });
  await expect(primaryFilters).toHaveText(['Open (2)', 'All open (3)', 'Closed']);
  await expect(header.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (2)');

  // A task that ends leaves the counts of the count endpoint. The count of the chosen filter comes
  // with the rows of the list, and the list still shows the ended row until the user acknowledges.
  await complete(page, known, 'Known before');
  await expect(primaryFilters).toHaveText(['Open (2)', 'All open (2)', 'Closed']);
  await expect(header.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (1)');

  // A new case counts in the header as well.
  const casesInTheHeader = header.getByRole('button', { name: /^Cases/ });
  const casesBefore = await casesInTheHeader.textContent();
  await reportWorkflow(page.request, { workflowModuleId: reactModule.id, accessibleToUsers: [moduleTester] });
  await expect(casesInTheHeader).not.toHaveText(casesBefore!);
  await expect(casesInTheHeader).toHaveText('Cases (1)');
  expect(errors).toEqual([]);
});

test('LIVE-007 acknowledge loads again with a new timestamp', async ({ page }) => {
  const errors = errorsOf(page);
  const toChange = await reportTask(page, 'To change');
  const toEnd = await reportTask(page, 'To end');
  const toRemove = await reportTask(page, 'To remove');
  await openTheListWith(page, toChange);
  const acknowledge = page.locator('[data-status-line]').getByRole('button', { name: 'Acknowledge changes' });
  await expect(acknowledge).toBeDisabled();

  const created = await reportTask(page, 'Created meanwhile');
  const jane = await anotherUser('jane');
  await writeTheNote(jane, toChange, 'Jane was here');
  await jane.dispose();
  await complete(page, toEnd, 'To end');
  await giveToAnotherGroup(page, toRemove, 'To remove');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  await expect(rowOf(page, toChange)).toHaveAttribute('data-row-marker', 'UPDATED');
  await expect(rowOf(page, toEnd)).toHaveAttribute('data-row-marker', 'ENDED');
  await expect(rowOf(page, toRemove)).toHaveAttribute('data-row-marker', 'REMOVED_FROM_LIST');

  // Acknowledging asks the first page without a start timestamp, so the server takes a new one.
  // The markers go, and so do the ended and the removed row.
  const requests = recordListRequests(page);
  await expect(acknowledge).toBeEnabled();
  await acknowledge.click();
  await expect(rowOf(page, toEnd)).toHaveCount(0);
  await expect(rowOf(page, toRemove)).toHaveCount(0);
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'INITIAL');
  await expect(rowOf(page, toChange)).toHaveAttribute('data-row-marker', 'INITIAL');
  await expect(acknowledge).toBeDisabled();
  expect(requests.map(({ pageNumber, initialTimestamp }) => ({ pageNumber, initialTimestamp }))).toEqual([{ pageNumber: 0, initialTimestamp: null }]);

  // The new timestamp holds from now on: the next change reads the rows with it, and only this
  // change is marked.
  const timestampOfTheAcknowledge = await requests[0].serverTimestamp;
  const readAgain = page.waitForRequest((request) => request.method() === 'PUT' && pathOfTheTaskLists.test(new URL(request.url()).pathname));
  await reportTask(page, 'Created after the acknowledge');
  expect(new URL((await readAgain).url()).searchParams.get('initialTimestamp')).toBe(timestampOfTheAcknowledge);
  expect(errors).toEqual([]);
});

/** Steers the update stream of the simulator. */
async function steerTheStream(page: Page, what: 'reload' | 'end' | 'break' | 'hold-back' | 'first-reload-delay', query = '') {
  const answer = await page.request.post(`/simulator-api/updates/${what}${query}`);
  expect(answer.status(), await answer.text()).toBe(204);
}

test('LIVE-010 a RELOAD keeps filter, sort, timestamp and markers', async ({ page }) => {
  const errors = errorsOf(page);
  const changedInTheGap = await reportTask(page, 'B changed in the gap', { businessId: 'live-b' });
  const toEnd = await reportTask(page, 'C to end', { businessId: 'live-c' });
  await reportTask(page, 'D put aside', { businessId: 'live-d', followUpDate: new Date(Date.now() + 7 * 24 * 3600_000).toISOString() });
  await openTheListWith(page, changedInTheGap);
  // The user chooses `All open` and sorts by the business id, descending.
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^All open/ }).click();
  const sortButton = listGrid(page).locator('th[data-column="businessId"]').getByRole('button', { name: 'Business id', exact: true });
  await sortButton.click();
  await sortButton.click();
  await expect(listGrid(page).locator('th[data-column="businessId"]')).toHaveAttribute('aria-sort', 'descending');
  await page.waitForTimeout(500);
  // The read after a change sends the start timestamp of the list.
  const readAfterAChange = page.waitForRequest((request) => request.method() === 'PUT' && pathOfTheTaskLists.test(new URL(request.url()).pathname));
  const created = await reportTask(page, 'A created meanwhile', { businessId: 'live-a' });
  const timestampOfTheList = new URL((await readAfterAChange).url()).searchParams.get('initialTimestamp');
  expect(timestampOfTheList).not.toBeNull();
  await complete(page, toEnd, 'C to end');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  await expect(rowOf(page, toEnd)).toHaveAttribute('data-row-marker', 'ENDED');
  const businessIdsInTheList = () => listGrid(page).locator('tbody tr[data-row-id] td[data-column="businessId"]').allTextContents();
  const orderBefore = await businessIdsInTheList();
  expect(orderBefore).toEqual(['live-d', 'live-c', 'live-b', 'live-a']);

  // A change falls into a gap of the stream. Then the stream asks for a `RELOAD`.
  await steerTheStream(page, 'hold-back');
  const jane = await anotherUser('jane');
  await writeTheNote(jane, changedInTheGap, 'Jane wrote this in the gap');
  await jane.dispose();
  await steerTheStream(page, 'hold-back', '?holdBack=false');
  const reloaded = page.waitForRequest((request) => request.method() === 'POST' && pathOfTheTaskLists.test(new URL(request.url()).pathname));
  await steerTheStream(page, 'reload', '?kind=UserTask');
  const reload = await reloaded;

  // The list loads again with the same primary filter, sort and start timestamp. So the rows show
  // the change from the gap, and the markers and the ended row stay.
  await expect(rowOf(page, changedInTheGap)).toContainText('Jane wrote this in the gap');
  expect(new URL(reload.url()).searchParams.get('initialTimestamp')).toBe(timestampOfTheList);
  expect(reload.postDataJSON()).toMatchObject({ mode: 'OpenTasksWithFollowUp', sort: 'businessId', sortAscending: false });
  expect(await businessIdsInTheList()).toEqual(orderBefore);
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  await expect(rowOf(page, toEnd)).toHaveAttribute('data-row-marker', 'ENDED');
  await expect(page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { pressed: true })).toHaveText(/^All open/);
  expect(errors).toEqual([]);
});

test('LIVE-011 a task whose follow-up day has come appears in Open', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  // The follow-up date comes a few seconds after the list opened. A real date is the start of a
  // day; the simulator tells the lists the same way when it has come.
  const putAside = await reportTask(page, 'Back from follow-up', { followUpDate: new Date(Date.now() + 4_000).toISOString() });
  await openTheListWith(page, known);
  await expect(page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { pressed: true })).toHaveText(/^Open/);
  await expect(rowOf(page, putAside)).toHaveCount(0);

  // The server sends `FOLLOWUP` for a task the list did not know. The list asks, and the task
  // appears without a reload.
  await expect(rowOf(page, putAside)).toBeVisible({ timeout: 10_000 });
  await expect(rowOf(page, putAside)).toContainText('Back from follow-up');
  await expect(page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { pressed: true })).toHaveText('Open (2)');
  expect(errors).toEqual([]);
});

/** Writes down when the page asks for the update stream. */
function recordTheStreamsOpened(page: Page) {
  const streamsOpened: number[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/gui/api/v1/updates') streamsOpened.push(Date.now());
  });
  return streamsOpened;
}

test('LIVE-012 an ended stream connects again within a second', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  const streamsOpened = recordTheStreamsOpened(page);
  await openTheListWith(page, known);
  const streamsBefore = streamsOpened.length;

  // The server ends the stream in order, as when the login expires. The tab connects again at
  // once, not after the pause the browser would take.
  const endedAt = Date.now();
  await steerTheStream(page, 'end');
  await expect.poll(() => streamsOpened.length, { timeout: 3_000 }).toBeGreaterThan(streamsBefore);
  expect(streamsOpened[streamsBefore] - endedAt).toBeLessThan(1_000);

  // The new stream carries the changes again.
  await page.waitForTimeout(500);
  const created = await reportTask(page, 'Created after the new connection');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  expect(errors).toEqual([]);
});

test('LIVE-013 a lost connection retries with a pause up to 15 seconds', async ({ page }) => {
  const errors = errorsOf(page);
  // The pauses are long, so the test runs the clock of the page itself.
  await page.clock.install();
  const known = await reportTask(page, 'Known before');
  const streamsOpened = recordTheStreamsOpened(page);
  await openTheListWith(page, known);
  await page.clock.pauseAt(Date.now() + 1_000);

  // The connection breaks off, and every further try fails. The pause before each try grows,
  // 1, 2, 4 and 8 seconds, and then stays at 15 seconds.
  await page.route('**/gui/api/v1/updates', (route) => route.abort());
  await steerTheStream(page, 'break');
  for (const pause of [1_000, 2_000, 4_000, 8_000, 15_000, 15_000]) {
    const triesBefore = streamsOpened.length;
    // Real time for the page to take the failure, while its clock stands still.
    await page.waitForTimeout(300);
    await page.clock.fastForward(pause - 200);
    await page.waitForTimeout(300);
    expect(streamsOpened.length, `no try before the pause of ${pause} ms is over`).toBe(triesBefore);
    await page.clock.fastForward(400);
    await expect.poll(() => streamsOpened.length, { message: `a try after the pause of ${pause} ms` }).toBe(triesBefore + 1);
  }

  // When the server answers again, the stream works again.
  await page.unroute('**/gui/api/v1/updates');
  await page.waitForTimeout(300);
  await page.clock.fastForward(15_200);
  await page.waitForTimeout(500);
  const created = await reportTask(page, 'Created after the connection came back');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  // The browser writes each refused try into the console. That is the test, not a fault.
  expect(errors.filter((error) => !error.includes('/gui/api/v1/updates'))).toEqual([]);
});

test('LIVE-014 a 401 on reconnect sends to the login', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  const streamsOpened = recordTheStreamsOpened(page);
  await openTheListWith(page, known);

  // The login ends, and with it the stream. Connecting again answers 401: the page goes to the
  // login, and the stream tries no more.
  expect((await page.request.post('/dev-shell/user/---')).status()).toBe(200);
  const triesBefore = streamsOpened.length;
  await steerTheStream(page, 'end');
  await expect(page.getByRole('heading', { name: 'Simulated login' })).toBeVisible();
  await page.waitForTimeout(3_000);
  expect(streamsOpened.length).toBe(triesBefore + 1);
  // The answer 401 itself shows in the console of the browser.
  expect(errors.filter((error) => !error.includes('401'))).toEqual([]);
});

test('LIVE-015 the selection stays on updates', async ({ page }) => {
  const errors = errorsOf(page);
  const titles = Array.from({ length: 90 }, (_, index) => `Task ${String(index).padStart(2, '0')}`);
  const ids: string[] = [];
  for (const title of titles) {
    ids.push(await reportTask(page, title));
  }
  await openTheListWith(page, ids[0]);
  const select = (index: number) => listGrid(page).getByRole('checkbox', { name: `Select ${titles[index]}` });
  await select(1).check();
  await select(4).check();

  // Rows change, come and leave while the user watches. The selected rows stay selected.
  // A new task sorts to the end of the list, far below the window; the count shows it came.
  await reportTask(page, 'Created meanwhile');
  await expect(page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { pressed: true })).toHaveText('Open (91)');
  const jane = await anotherUser('jane');
  await writeTheNote(jane, ids[1], 'Jane changed a selected task');
  await expect(rowOf(page, ids[1])).toContainText('Jane changed a selected task');
  await giveToAnotherGroup(page, ids[2], titles[2]);
  await expect(rowOf(page, ids[2])).toHaveAttribute('data-row-marker', 'REMOVED_FROM_LIST');
  await expect(rowOf(page, ids[1])).toHaveAttribute('aria-selected', 'true');
  await expect(rowOf(page, ids[4])).toHaveAttribute('aria-selected', 'true');
  await expect(rowOf(page, ids[0])).toHaveAttribute('aria-selected', 'false');

  // The selected rows leave the window, change meanwhile, and come back still selected.
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  await expect(rowOf(page, ids[1])).toHaveCount(0);
  await writeTheNote(jane, ids[4], 'Jane changed it while it was out of sight');
  await jane.dispose();
  await page.waitForTimeout(500);
  await scrollTo(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await expect(rowOf(page, ids[4])).toContainText('Jane changed it while it was out of sight');
  await expect(rowOf(page, ids[1])).toHaveAttribute('aria-selected', 'true');
  await expect(rowOf(page, ids[4])).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('LIVE-016 an update reads only the rows of the window', async ({ page }) => {
  const errors = errorsOf(page);
  const numberOfTasks = 200;
  const ids: string[] = [];
  for (let index = 0; index < numberOfTasks; index++) {
    ids.push(await reportTask(page, `Task ${String(index).padStart(3, '0')}`));
  }
  await openTheListWith(page, ids[0]);
  const isTheTaskList = (request: { url: () => string }) => pathOfTheTaskLists.test(new URL(request.url()).pathname);

  // At the top, the list asks with the second form for the rows of its window plus one page. The
  // rows it knows come back as shells; only the changed one comes in full.
  const pagesInTheWindowAtTheTop = await pagesInTheWindow(page);
  const readAtTheTop = page.waitForRequest((request) => request.method() === 'PUT' && isTheTaskList(request));
  const jane = await anotherUser('jane');
  await writeTheNote(jane, ids[3], 'Changed at the top');
  const body = (await readAtTheTop).postDataJSON() as { size: number; knownUserTasksIds: string[] };
  expect(body.size).toBe((pagesInTheWindowAtTheTop.length + 1) * pageSize);
  expect(body.size).toBeLessThan(numberOfTasks);
  expect(body.knownUserTasksIds).not.toContain(ids[3]);
  expect(body.knownUserTasksIds).toContain(ids[0]);
  await expect(rowOf(page, ids[3])).toContainText('Changed at the top');

  // Further down, the list reads only the pages of its window again, with the first form.
  await scrollToTheRow(page, 120);
  await waitUntilEveryRowHasItsData(page);
  const windowFurtherDown = await pagesInTheWindow(page);
  expect(windowFurtherDown).not.toContain(0);
  const requests = recordListRequests(page);
  const secondForms: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT' && isTheTaskList(request)) secondForms.push(request.url());
  });
  await writeTheNote(jane, ids[121], 'Changed further down');
  await jane.dispose();
  await expect(rowOf(page, ids[121])).toContainText('Changed further down');
  expect(secondForms).toEqual([]);
  expect(requests.map(({ pageNumber }) => pageNumber).sort((first, second) => first - second)).toEqual(windowFurtherDown);
  expect(errors).toEqual([]);
});

test('LIVE-017 event types come from the generated client', async ({ page }) => {
  const sourceOf = (file: string) => readFileSync(join('packages', 'ui', 'src', file), 'utf8');
  const stream = sourceOf('updates/updateStream.ts');
  // The types of the events come from the generated client of the cockpit's own API file.
  expect(stream).toMatch(/import type \{[^}]*\bUserTaskUpdate\b[^}]*\bWorkflowUpdate\b[^}]*\} from '\.\.\/api\/generated\/cockpit-gui-api'/);
  expect(stream).not.toMatch(/(interface|type) \w*(UserTaskUpdate|WorkflowUpdate)\b/);
  // The stream is opened with `fetch` and a reader on the body, not with the generated method,
  // which waits for the end of an answer that never ends.
  expect(stream).toMatch(/await fetch\(`\$\{guiApiBasePath\}\/updates`/);
  expect(stream).toMatch(/\.getReader\(\)/);
  const sources = readdirSync(join('packages', 'ui', 'src'), { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.tsx?$/.test(file) && !file.startsWith(join('api', 'generated')),
  );
  const usersOfTheGeneratedStream = sources.filter((file) => /\bnew UpdatesApi\b|\.getUpdates\(|\.sse\./.test(sourceOf(file)));
  expect(usersOfTheGeneratedStream).toEqual([]);

  // The simulator writes the data of an event over several `data:` lines, as the cockpit does.
  // The list still reads every event.
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  await openTheListWith(page, known);
  const created = await reportTask(page, 'Created meanwhile');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  expect(errors).toEqual([]);
});

test('LIVE-018 a filtered list shows only matching rows after an update', async ({ page }) => {
  const errors = errorsOf(page);
  const matching = await reportTask(page, 'Matching before', { detailsFulltextSearch: 'Anna Meier loan' });
  const other = await reportTask(page, 'Other before', { detailsFulltextSearch: 'Bert Huber loan' });
  await openTheListWith(page, matching);
  const searchField = page.getByRole('toolbar', { name: 'Tools' }).getByRole('combobox', { name: 'Search' });
  await searchField.fill('Meier');
  await searchField.press('Enter');
  await expect(rowOf(page, other)).toHaveCount(0);
  await page.waitForTimeout(500);

  // New tasks come and an old one changes. The list reads its rows again with its search, so only
  // rows that match show. A row that matched and no longer does stays in place, marked as removed.
  const newMatching = await reportTask(page, 'Matching meanwhile', { detailsFulltextSearch: 'Carla Meier loan' });
  const newOther = await reportTask(page, 'Other meanwhile', { detailsFulltextSearch: 'Dora Huber loan' });
  await expect(rowOf(page, newMatching)).toHaveAttribute('data-row-marker', 'NEW');
  const jane = await anotherUser('jane');
  await writeTheNote(jane, other, 'Jane was here');
  await jane.dispose();
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${matching}/updated`, {
    data: { id: `event-${randomUUID()}`, userTaskId: matching, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport('Matching before', { detailsFulltextSearch: 'Anna Schmidt loan' }) },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  await expect(rowOf(page, matching)).toHaveAttribute('data-row-marker', 'REMOVED_FROM_LIST');
  await expect(rowOf(page, newOther)).toHaveCount(0);
  await expect(rowOf(page, other)).toHaveCount(0);
  await expect(listGrid(page).locator('tbody tr[data-row-id]')).toHaveCount(2);
  expect(errors).toEqual([]);
});

/** Sends made-up events in one delivery: they name the tasks and who changed them, and change nothing. */
async function sendEvents(page: Page, events: Array<{ id: string; initiatorKind?: 'USER' | 'SYSTEM' | 'COCKPIT'; initiator?: string }>) {
  const answer = await page.request.post('/simulator-api/updates/send', { data: events });
  expect(answer.status(), await answer.text()).toBe(204);
}

test('LIVE-019 a change by SYSTEM or COCKPIT is highlighted', async ({ page }) => {
  const errors = errorsOf(page);
  const byTheModule = await reportTask(page, 'Changed by the module');
  const byTheCockpit = await reportTask(page, 'Changed by the cockpit');
  const byMe = await reportTask(page, 'Changed by me');
  await openTheListWith(page, byTheModule);

  // The workflow module reports a change (`SYSTEM`): read again and highlighted.
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${byTheModule}/updated`, {
    data: { id: `event-${randomUUID()}`, userTaskId: byTheModule, timestamp: new Date().toISOString(), uiUriPath: '/', uiUriType: 'ES_MODULES', ...taskReport('Changed by the module, new title') },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  await expect(rowOf(page, byTheModule)).toContainText('Changed by the module, new title');
  await expect(rowOf(page, byTheModule)).toHaveAttribute('data-row-marker', 'UPDATED');

  // A job of the cockpit (`COCKPIT`) is highlighted the same way.
  await sendEvents(page, [{ id: byTheCockpit, initiatorKind: 'COCKPIT' }]);
  await expect(rowOf(page, byTheCockpit)).toHaveAttribute('data-row-marker', 'UPDATED');

  // Only the user's own change, `USER` with the id of the current user, is not highlighted.
  await writeTheNote(page.request, byMe, 'My own note');
  await expect(rowOf(page, byMe)).toContainText('My own note');
  await expect(rowOf(page, byMe)).toHaveAttribute('data-row-marker', 'INITIAL');
  expect(errors).toEqual([]);
});

test('LIVE-020 own changes are decided from the event', async ({ page }) => {
  const errors = errorsOf(page);
  const changedInSecret = await reportTask(page, 'Changed by Jane, named as mine');
  const changedTwice = await reportTask(page, 'Changed by me and by Jane');
  const onlyMine = await reportTask(page, 'Changed twice by me');
  await openTheListWith(page, changedInSecret);

  // Jane changes a task, but the event names the current user. The row shows Jane's change, and it
  // is not highlighted: who made the change comes from the event, not from the row read again.
  await steerTheStream(page, 'hold-back');
  const jane = await anotherUser('jane');
  await writeTheNote(jane, changedInSecret, 'Jane wrote this');
  await jane.dispose();
  await steerTheStream(page, 'hold-back', '?holdBack=false');
  await sendEvents(page, [{ id: changedInSecret, initiatorKind: 'USER', initiator: moduleTester }]);
  await expect(rowOf(page, changedInSecret)).toContainText('Jane wrote this');
  await expect(rowOf(page, changedInSecret)).toHaveAttribute('data-row-marker', 'INITIAL');

  // Several events for one row in one delivery: highlighted unless all of them were the user's own.
  await sendEvents(page, [
    { id: changedTwice, initiatorKind: 'USER', initiator: moduleTester },
    { id: changedTwice, initiatorKind: 'USER', initiator: 'jane' },
    { id: onlyMine, initiatorKind: 'USER', initiator: moduleTester },
    { id: onlyMine, initiatorKind: 'USER', initiator: moduleTester },
  ]);
  await expect(rowOf(page, changedTwice)).toHaveAttribute('data-row-marker', 'UPDATED');
  await page.waitForTimeout(500);
  await expect(rowOf(page, onlyMine)).toHaveAttribute('data-row-marker', 'INITIAL');
  expect(errors).toEqual([]);
});

test('LIVE-022 a waiting stream connects before a request', async ({ page }) => {
  const errors = errorsOf(page);
  await page.clock.install();
  const known = await reportTask(page, 'Known before');
  const streamsOpened = recordTheStreamsOpened(page);
  await openTheListWith(page, known);
  await page.clock.pauseAt(Date.now() + 1_000);

  // The connection breaks off, and the first try fails too. Now the stream waits 2 seconds for its
  // next try, and the clock of the page stands still, so that time never comes by itself.
  await page.route('**/gui/api/v1/updates', (route) => route.abort());
  await steerTheStream(page, 'break');
  await page.waitForTimeout(300);
  await page.clock.fastForward(1_100);
  await expect.poll(() => streamsOpened.length).toBeGreaterThan(1);
  await page.waitForTimeout(300);
  await page.unroute('**/gui/api/v1/updates');
  const triesBefore = streamsOpened.length;

  // An ordinary request of the user: the waiting stream connects at once, before the request.
  const listRequests = recordListRequests(page);
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^All open/ }).click();
  await expect.poll(() => listRequests.length).toBeGreaterThan(0);
  await expect.poll(() => streamsOpened.length).toBe(triesBefore + 1);
  expect(streamsOpened[triesBefore]).toBeLessThanOrEqual(listRequests[0].sentAt);

  // The new stream carries the changes, without the clock moving on.
  await page.waitForTimeout(500);
  const created = await reportTask(page, 'Created after the request');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  expect(errors.filter((error) => !error.includes('/gui/api/v1/updates'))).toEqual([]);
});

test('LIVE-023 a tab opens one update stream', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  const workflowId = await reportWorkflow(page.request, { workflowModuleId: reactModule.id, accessibleToUsers: [moduleTester], title: { en: 'A watched case' } });
  const streamsOpened = recordTheStreamsOpened(page);
  await openTheListWith(page, known);

  // The user goes through the lists and opens the page of a case, all in one tab. Every list and
  // the page use the one stream of the tab.
  const header = page.getByRole('banner');
  await header.getByRole('button', { name: /^My tasks/ }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await header.getByRole('button', { name: /^Cases/ }).click();
  await listGrid(page).getByRole('link', { name: 'A watched case' }).click();
  await expect(page).toHaveURL(`/workflows/${workflowId}`);
  await page.waitForTimeout(500);
  await page.goBack();
  await header.getByRole('button', { name: /^All tasks/ }).click();
  await expect(rowOf(page, known)).toBeVisible();

  // The list still hears the changes, through the same stream.
  await page.waitForTimeout(500);
  const created = await reportTask(page, 'Created meanwhile');
  await expect(rowOf(page, created)).toHaveAttribute('data-row-marker', 'NEW');
  expect(streamsOpened).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('LIVE-024 a list skips the first RELOAD of an open stream', async ({ page }) => {
  const errors = errorsOf(page);
  const known = await reportTask(page, 'Known before');
  await reportWorkflow(page.request, { workflowModuleId: reactModule.id, accessibleToUsers: [moduleTester] });
  // The first `RELOAD` of a new stream comes 3 seconds late. So the task list surely sends its
  // first request on a stream that is open but has not sent it yet.
  await steerTheStream(page, 'first-reload-delay', '?milliseconds=3000');
  try {
    await page.goto('/workflows');
    await expect(listGrid(page).locator('tbody tr[data-row-id]')).toHaveCount(1);
    await page.waitForTimeout(500);
    const listRequests = recordListRequests(page);
    await page.getByRole('banner').getByRole('button', { name: /^All tasks/ }).click();
    await expect(rowOf(page, known)).toBeVisible();
    const requestsOfTheFirstLoad = listRequests.length;

    // The first `RELOAD` comes. The list has seen every change since its first request, so it
    // skips it and asks nothing.
    await page.waitForTimeout(3_500);
    expect(listRequests).toHaveLength(requestsOfTheFirstLoad);
  } finally {
    await steerTheStream(page, 'first-reload-delay', '?milliseconds=0');
  }

  // A stream that connects again starts with a `RELOAD` of its own, and the list takes it, because
  // changes may have fallen into the gap.
  const reloaded = page.waitForRequest((request) => request.method() === 'POST' && pathOfTheTaskLists.test(new URL(request.url()).pathname));
  await steerTheStream(page, 'end');
  await reloaded;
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

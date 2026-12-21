// The page of a user task: the cockpit loads the task, marks it as read and lets the module draw
// its form. The task actions sit in the application header. What the user changes on the open task
// shows in the list at once, also when the list is in another tab.
import type { Locator, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, type UserTaskReport } from './fixtures/reports.ts';
import { listGrid } from './fixtures/lists.ts';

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

/** Collects every console error and every uncaught error of the page, except the normal 404 of an unwritten setting. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

function reportTaskOf(page: Page, module: TestModule, more: UserTaskReport = {}) {
  return reportUserTask(page.request, {
    workflowModuleId: module.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: `Task of ${module.id}` },
    bpmnProcessId: module.process,
    taskDefinition: module.task,
    businessId: 'B-4711',
    workflowTitle: { en: 'Loan of Jane Doe' },
    ...more,
  });
}

/** The user task as the server keeps it now, asked without marking it as read. */
async function userTaskOnTheServer(page: Page, userTaskId: string) {
  const answer = await page.request.get(`/gui/api/v1/usertask/${userTaskId}`);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as { read?: string; assignee?: { id: string }; note?: string; followUpDate?: string };
}

const taskHeader = (page: Page) => page.getByRole('banner').getByRole('toolbar', { name: 'Actions on the task' });

/** The places of the controls of the task header, by their names. */
async function placesOfTheActions(page: Page) {
  const controls = taskHeader(page).locator('button, input');
  const places: Array<{ name: string | null; x: number; y: number }> = [];
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!;
    places.push({ name: (await control.getAttribute('aria-label')) ?? (await control.getAttribute('name')), x: Math.round(box.x), y: Math.round(box.y) });
  }
  return places;
}

async function openTheTask(page: Page, userTaskId: string, module: TestModule) {
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${module.id}`);
}

test('TF-001 opening a task loads it, marks it read and shows the parts', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportTaskOf(page, reactModule);
  expect((await userTaskOnTheServer(page, userTaskId)).read).toBeUndefined();

  await openTheTask(page, userTaskId, reactModule);
  // The React test module names a web component per area, and the cockpit draws them all.
  for (const area of ['body', 'information', 'actions']) {
    await expect(page.locator(`[data-testid="task-form"] section[data-bc-area="${area}"] [data-area="${area}"]`)).toBeVisible();
  }
  await expect.poll(async () => (await userTaskOnTheServer(page, userTaskId)).read).toBeTruthy();
  expect(errors).toEqual([]);
});

test('TL-022 a closed task opens like an open one', async ({ page, context }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportEndedUserTask(
    page.request,
    { workflowModuleId: vueModule.id, candidateGroups: ['CUSTOMER_SERVICE'], title: { en: `Task of ${vueModule.id}` }, bpmnProcessId: vueModule.process, taskDefinition: vueModule.task },
    'completed',
  );

  // The closed task is in the list of closed tasks, and its title opens it like any other.
  await page.goto('/tasks');
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^Closed/ }).click();
  const title = listGrid(page).getByRole('link', { name: `Task of ${vueModule.id}` });
  const [taskTab] = await Promise.all([context.waitForEvent('page'), title.click()]);
  const taskErrors = errorsOf(taskTab);
  await expect(taskTab).toHaveURL(`/tasks/${userTaskId}`);
  await expect(taskTab.getByTestId('task-title')).toHaveText(`Task of ${vueModule.id}`);
  await expect(taskTab.locator('[data-testid="task-form"] section[data-bc-area="all"]')).toBeVisible();
  // Nobody can work on it any more, so the actions on the work are disabled, as in its row.
  await expect(taskHeader(taskTab).getByRole('button', { name: 'Claim' })).toBeDisabled();
  await expect(taskHeader(taskTab).getByRole('button', { name: 'Mark as unread' })).toBeEnabled();
  expect([...errors, ...taskErrors]).toEqual([]);
});

test('TF-004 the task actions sit in the application header', async ({ page }) => {
  const reactTask = await reportTaskOf(page, reactModule);
  const vueTask = await reportTaskOf(page, vueModule);

  await openTheTask(page, reactTask, reactModule);
  await expect(taskHeader(page)).toBeVisible();
  // The page of the task has no header or footer of its own: below the application header there is
  // nothing to click but the form of the module.
  const main = page.getByRole('main');
  await expect(main.locator('button, input, [role="toolbar"]').and(main.locator(':not([data-testid="task-form"] *)'))).toHaveCount(0);
  const placesForTheReactTask = await placesOfTheActions(page);

  // A task of another kind has its actions in the same places.
  await openTheTask(page, vueTask, vueModule);
  await expect(taskHeader(page)).toBeVisible();
  expect(await placesOfTheActions(page)).toEqual(placesForTheReactTask);
});

test('TF-005 the header values get their own share and are cut alone', async ({ page }) => {
  // The interview chose no information about the task for the header (`Q-TASK-HEADER-INFO`): the
  // modules show the business id and the case title in the area `information`.
  const longTitle = 'A very long title of a task which would push every other value out of the header';
  const userTaskId = await reportTaskOf(page, reactModule, { title: { en: longTitle } });
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(longTitle);
  const header = page.getByRole('banner');
  await expect(taskHeader(page)).toBeVisible();
  await expect(header.locator('[data-task-information] > *')).toHaveCount(0);
  for (const value of [longTitle, 'B-4711', 'Loan of Jane Doe']) {
    await expect(header.getByText(value)).toHaveCount(0);
  }
  // Nothing of the task breaks the header: it keeps the height of a list's header.
  await page.goto('/tasks');
  const heightOfTheListHeader = (await header.boundingBox())!.height;
  await page.goto(`/tasks/${userTaskId}`);
  await expect(taskHeader(page)).toBeVisible();
  expect((await header.boundingBox())!.height).toBe(heightOfTheListHeader);
});

test('TF-006 the header offers the actions of the interview', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  await openTheTask(page, userTaskId, reactModule);

  // Claim and give back, propose to a person, follow-up, note, mark as unread, and nothing else.
  const actions = taskHeader(page);
  await expect(actions.getByRole('textbox', { name: 'Note' })).toBeVisible();
  const namesOfTheButtons = () => actions.getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  expect(await namesOfTheButtons()).toEqual(['Claim', 'Propose to', 'Follow-up', 'Mark as unread']);
  const before = await placesOfTheActions(page);

  // Of claim and give back, the header shows the one that fits, in the same place.
  await actions.getByRole('button', { name: 'Claim' }).click();
  await expect(actions.getByRole('button', { name: 'Give back' })).toBeVisible();
  await expect.poll(async () => (await userTaskOnTheServer(page, userTaskId)).assignee?.id).toBe(moduleTester);
  const after = await placesOfTheActions(page);
  expect(after.map(({ x, y }) => ({ x, y }))).toEqual(before.map(({ x, y }) => ({ x, y })));
  await actions.getByRole('button', { name: 'Give back' }).click();
  await expect(actions.getByRole('button', { name: 'Claim' })).toBeVisible();
  await expect.poll(async () => (await userTaskOnTheServer(page, userTaskId)).assignee).toBeUndefined();
});

/** The cell of a column in the row of a user task. */
const cellOf = (list: Page, userTaskId: string, column: string): Locator => listGrid(list).locator(`tr[data-row-id="${userTaskId}"] [data-column="${column}"]`);

test('ACT-019 a change on the open task shows in the list at once', async ({ page, context }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  // The list gets no update stream, so only the task tab can tell it about the changes.
  await page.route('**/gui/api/v1/updates', (route) => route.abort());
  await page.goto('/tasks');
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^All open/ }).click();
  const row = listGrid(page).locator(`tr[data-row-id="${userTaskId}"]`);
  await expect(row).toHaveAttribute('data-unread', 'true');

  // Opening the task in another tab marks it as read, and the list shows it.
  const taskTab = await context.newPage();
  await openTheTask(taskTab, userTaskId, reactModule);
  await expect(row).toHaveAttribute('data-unread', 'false');

  const actions = taskHeader(taskTab);
  await actions.getByRole('button', { name: 'Mark as unread' }).click();
  await expect(row).toHaveAttribute('data-unread', 'true');

  await actions.getByRole('textbox', { name: 'Note' }).fill('Call the customer');
  await actions.getByRole('textbox', { name: 'Note' }).press('Enter');
  await expect(cellOf(page, userTaskId, 'notes')).toContainText('Call the customer');

  await actions.getByRole('button', { name: 'Claim' }).click();
  await expect(cellOf(page, userTaskId, 'assignee')).toContainText('John');
  await actions.getByRole('button', { name: 'Give back' }).click();
  await expect(cellOf(page, userTaskId, 'assignee')).not.toContainText('John');

  await actions.getByRole('button', { name: 'Follow-up' }).click();
  await taskTab.getByLabel('Follow-up on').fill('2030-03-15');
  await taskTab.getByRole('button', { name: 'Set follow-up' }).click();
  await expect(cellOf(page, userTaskId, 'followUp')).toContainText('2030');
  await actions.getByRole('button', { name: 'Follow-up' }).click();
  await taskTab.getByRole('button', { name: 'Delete follow-up' }).click();
  await expect(cellOf(page, userTaskId, 'followUp')).not.toContainText('2030');
});

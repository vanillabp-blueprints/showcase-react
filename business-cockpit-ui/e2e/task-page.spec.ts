// The page of a user task: the cockpit loads the task, marks it as read and lets the module draw
// its form. The task actions sit in the application header. What the user changes on the open task
// shows in the list at once, also when the list is in another tab.
import type { Locator, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { angularModule, fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, suspendUserTask, type UserTaskReport } from './fixtures/reports.ts';
import { listGrid } from './fixtures/lists.ts';
import { definitionsOf, serveABuildOfTheReactModule, userTaskFormAnsweringBy } from './fixtures/builds.ts';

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

/** The web component of the module in an area of the task page. */
const partInTheArea = (page: Page, area: string) => page.locator(`[data-testid="task-form"] section[data-bc-area="${area}"] > :not([data-bc-barrier])`).first();

/** Puts content of this height into the shadow root of the web component of the area. */
async function makeTheAreaLong(page: Page, area: string, height: number) {
  await partInTheArea(page, area).evaluate((element, height) => {
    const tallBlock = document.createElement('div');
    tallBlock.dataset.tallBlock = '';
    tallBlock.style.height = `${height}px`;
    element.shadowRoot!.appendChild(tallBlock);
  }, height);
}

test('TF-008 long content scrolls in its own area', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  await openTheTask(page, userTaskId, reactModule);
  await makeTheAreaLong(page, 'body', 3000);
  await makeTheAreaLong(page, 'information', 2000);

  const body = page.locator('section[data-bc-area="body"]');
  const information = page.locator('section[data-bc-area="information"]');
  const actions = page.locator('section[data-bc-area="actions"]');
  // The page itself does not scroll; the long areas scroll on their own.
  const window = await page.evaluate(() => ({ height: innerHeight, scrolled: document.scrollingElement!.scrollHeight }));
  expect(window.scrolled).toBe(window.height);
  for (const area of [body, information]) {
    expect(await area.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  }
  await body.evaluate((element) => element.scrollTo(0, 2000));
  await information.evaluate((element) => element.scrollTo(0, 1500));

  // The header stays at the top, and the actions stay at the bottom of the visible height.
  expect((await page.getByRole('banner').boundingBox())!.y).toBe(0);
  const actionsBox = (await actions.boundingBox())!;
  expect(actionsBox.y + actionsBox.height).toBeLessThanOrEqual(window.height);
  await expect(page.getByTestId('approve')).toBeInViewport();
  // The frame keeps its width: nothing sticks out to the side.
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

test('TF-016 sendTo reaches receiveMessage of the named area', async ({ page }) => {
  const errors = errorsOf(page);
  // The user holds the task, so no barrier of the claim lies over the form.
  const userTaskId = await reportTaskOf(page, reactModule, { assignee: moduleTester });
  await openTheTask(page, userTaskId, reactModule);
  // The body tells the actions that the form is complete, and the actions enable their button.
  await expect(page.getByTestId('approve')).toBeDisabled();
  await page.getByTestId('complete').click();
  await expect(page.getByTestId('approve')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('TF-019 an EXTERNAL task opens in a tab of its own', async ({ page, context }) => {
  const userTaskId = await reportTaskOf(page, angularModule, { uiUriType: 'EXTERNAL', uiUriPath: '/review/7', title: { en: 'Review outside' } });
  await page.goto('/tasks');
  const row = listGrid(page).locator(`tr[data-row-id="${userTaskId}"]`);
  const [ownTab] = await Promise.all([context.waitForEvent('page'), row.getByRole('link', { name: 'Review outside' }).click()]);
  await expect(ownTab).toHaveURL(`/wm/${angularModule.id}/review/7`);
  // The list stays as it was, in its own tab.
  await expect(page).toHaveURL('/tasks');
  await expect(row).toBeVisible();
});

test('TF-020 the address of a task follows its uiUri', async ({ page }) => {
  const onAPath = await reportTaskOf(page, angularModule, { uiUriType: 'EXTERNAL', uiUriPath: '/review/7?tab=notes', title: { en: 'On a path' } });
  const withoutASlash = await reportTaskOf(page, angularModule, { uiUriType: 'EXTERNAL', uiUriPath: 'review/8', title: { en: 'Without a slash' } });
  const wholeAddress = await reportTaskOf(page, angularModule, { uiUriType: 'EXTERNAL', uiUriPath: 'https://reviews.example.com/7', title: { en: 'Whole address' } });
  const plainHttp = await reportTaskOf(page, angularModule, { uiUriType: 'EXTERNAL', uiUriPath: 'http://reviews.example.com/8', title: { en: 'Plain http' } });
  await page.goto('/tasks');
  const linkOf = (userTaskId: string) => listGrid(page).locator(`tr[data-row-id="${userTaskId}"] [data-column="title"] a`);
  await expect(linkOf(onAPath)).toHaveAttribute('href', `/wm/${angularModule.id}/review/7?tab=notes`);
  await expect(linkOf(withoutASlash)).toHaveAttribute('href', `/wm/${angularModule.id}/review/8`);
  await expect(linkOf(wholeAddress)).toHaveAttribute('href', 'https://reviews.example.com/7');
  await expect(linkOf(plainHttp)).toHaveAttribute('href', 'http://reviews.example.com/8');
});

// Holds back every request `page.subscribe` of the module parts until the test lets it go, so a
// message can be sent before its target area has subscribed. The answers of the host are written
// down, so the test knows the id of a subscription.
async function holdBackTheSubscriptions(page: Page) {
  await page.addInitScript(() => {
    const held: Array<() => boolean> = [];
    const answers: Array<{ requestId: string; result?: { subscriptionId?: string } }> = [];
    const dispatch = EventTarget.prototype.dispatchEvent;
    const testWindow = window as unknown as { holdSubscriptions: boolean; letTheSubscriptionsGo: () => void; subscriptionIds: () => string[] };
    testWindow.holdSubscriptions = true;
    EventTarget.prototype.dispatchEvent = function (event: Event) {
      const detail = (event as CustomEvent).detail as { action?: string } | undefined;
      if (event.type === 'bc-request' && detail?.action === 'page.subscribe') {
        this.addEventListener('bc-response', (answer) => answers.push((answer as CustomEvent).detail));
        if (testWindow.holdSubscriptions) {
          held.push(() => dispatch.call(this, event));
          return true;
        }
      }
      return dispatch.call(this, event);
    };
    testWindow.letTheSubscriptionsGo = () => {
      testWindow.holdSubscriptions = false;
      held.splice(0).forEach((send) => send());
    };
    testWindow.subscriptionIds = () => answers.flatMap((answer) => (answer.result?.subscriptionId ? [answer.result.subscriptionId] : []));
  });
}

const letTheSubscriptionsGo = (page: Page) => page.evaluate(() => (window as unknown as { letTheSubscriptionsGo: () => void }).letTheSubscriptionsGo());

/** Sends a request of the event protocol from the web component of an area, as its wrapper does. */
function sendFromTheArea(page: Page, area: string, action: string, args: Record<string, unknown>) {
  return partInTheArea(page, area).evaluate((element, { action, args }) => {
    element.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId: `request-${Math.random()}`, action, args } }));
  }, { action, args });
}

test('TF-022 messages wait for the target and stop after unsubscribe', async ({ page }) => {
  const errors = errorsOf(page);
  await holdBackTheSubscriptions(page);
  // The user holds the tasks, so no barrier of the claim lies over the forms.
  const userTaskId = await reportTaskOf(page, reactModule, { assignee: moduleTester });
  const secondTaskId = await reportTaskOf(page, reactModule, { assignee: moduleTester });
  await openTheTask(page, userTaskId, reactModule);

  // The body sends before the actions have subscribed. The message waits, and reaches the actions
  // once they subscribe.
  await page.getByTestId('complete').click();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('approve')).toBeDisabled();
  await letTheSubscriptionsGo(page);
  await expect(page.getByTestId('approve')).toBeEnabled();

  // After unsubscribe no message reaches the actions, also not when they subscribe again.
  await partInTheArea(page, 'actions').evaluate((element) => {
    const messages: unknown[] = [];
    element.addEventListener('bc-message', (event) => messages.push((event as CustomEvent).detail.message));
    (window as unknown as { messagesOfTheActions: unknown[] }).messagesOfTheActions = messages;
  });
  const [subscriptionId] = await page.evaluate(() => (window as unknown as { subscriptionIds: () => string[] }).subscriptionIds());
  await sendFromTheArea(page, 'actions', 'page.unsubscribe', { subscriptionId });
  await sendFromTheArea(page, 'body', 'page.sendTo', { target: 'actions', message: { complete: false } });
  await page.waitForTimeout(300);
  await sendFromTheArea(page, 'actions', 'page.subscribe', {});
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { messagesOfTheActions: unknown[] }).messagesOfTheActions)).toEqual([]);
  await expect(page.getByTestId('approve')).toBeEnabled();

  // A message kept for an area is dropped when the page is left.
  await page.evaluate(() => ((window as unknown as { holdSubscriptions: boolean }).holdSubscriptions = true));
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `/tasks/${secondTaskId}`);
  await expect(page.getByTestId('approve')).toBeDisabled();
  await page.getByTestId('complete').click();
  await page.evaluate(() => {
    window.history.pushState({}, '', '/tasks');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `/tasks/${secondTaskId}`);
  await expect(page.getByTestId('task-title')).toBeVisible();
  await letTheSubscriptionsGo(page);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('approve')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('TF-023 the note is an input field in the header', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  await openTheTask(page, userTaskId, reactModule);
  // The field is there at once, without a click on a button.
  const note = page.getByRole('banner').getByRole('textbox', { name: 'Note' });
  await expect(note).toBeVisible();
  await expect(note).toBeEditable();
  await note.fill('Customer calls back on Monday');
  await note.press('Enter');
  await expect.poll(async () => (await userTaskOnTheServer(page, userTaskId)).note).toBe('Customer calls back on Monday');
  await page.reload();
  await expect(page.getByRole('banner').getByRole('textbox', { name: 'Note' })).toHaveValue('Customer calls back on Monday');
});

/** Lets the answers of the given addresses wait until the test lets them go. */
async function holdBack(page: Page, address: string) {
  let letGo = () => {};
  const isLetGo = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(address, async (route) => {
    await isLetGo;
    await route.continue();
  });
  return letGo;
}

test('TF-025 the task page shows its loading states', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  const letTheTaskGo = await holdBack(page, `**/gui/api/v1/usertask/${userTaskId}?*`);
  const letTheDataEntryGo = await holdBack(page, `**${fileOfEntry(reactModule, 'UserTaskForm')}`);
  const letTheVisualEntryGo = await holdBack(page, `**${fileOfEntry(reactModule, 'AssessRiskForm')}`);
  await page.goto(`/tasks/${userTaskId}`);
  const main = page.getByRole('main');

  // Each step shows its own state, one after the other.
  await expect(main.getByRole('progressbar', { name: 'Loading the task' })).toBeVisible();
  letTheTaskGo();
  await expect(main.getByRole('progressbar', { name: 'Asking the module what it shows here' })).toBeVisible();
  await expect(main.getByRole('progressbar', { name: 'Loading the task' })).toHaveCount(0);
  letTheDataEntryGo();
  await expect(main.getByRole('progressbar', { name: 'Loading the part of the module' })).toBeVisible();
  letTheVisualEntryGo();
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  await expect(main.getByRole('progressbar')).toHaveCount(0);
});

test('TF-026 each failure shows its own note', async ({ page }) => {
  test.setTimeout(45_000);
  const main = page.getByRole('main');

  // The task does not load: a note, and trying again loads it.
  const userTaskId = await reportTaskOf(page, reactModule);
  await page.route(`**/gui/api/v1/usertask/${userTaskId}?*`, (route) => route.fulfill({ status: 500 }));
  await page.goto(`/tasks/${userTaskId}`);
  await expect(main.getByRole('alert')).toContainText('The task could not be loaded.');
  await page.unrouteAll();
  await main.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);

  // The module has no form for the task.
  const taskOfNobody = await reportTaskOf(page, reactModule, { bpmnProcessId: 'NoProcessOfThisModule', taskDefinition: 'none' });
  await page.goto(`/tasks/${taskOfNobody}`);
  await expect(main.getByRole('alert')).toHaveText(`The module ${reactModule.id} has no form for this task.`);
  await expect(main.getByRole('button')).toHaveCount(0);

  // The data entry or the visual entry does not load: a note with a button that tries again.
  for (const entry of ['UserTaskForm', 'AssessRiskForm']) {
    await page.route(`**${fileOfEntry(reactModule, entry)}`, (route) => route.abort());
    await page.goto(`/tasks/${userTaskId}`);
    await expect(main.getByRole('alert')).toContainText(`The part of the module ${reactModule.id} could not be loaded.`);
    await page.unrouteAll();
    await main.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  }

  // A web component is not defined in time: the note names the module, the entry and the web component.
  await page.route(`**${fileOfEntry(reactModule, 'AssessRiskForm')}`, (route) => route.fulfill({ contentType: 'text/javascript', body: 'export {};' }));
  await page.goto(`/tasks/${userTaskId}`);
  const note = main.getByRole('alert');
  await expect(note).toContainText(`The module ${reactModule.id} did not define the web component ${reactModule.id}-`, { timeout: 15_000 });
  await expect(note).toContainText('of the entry AssessRiskForm in time');
});

const nameInTheBuild = (part: string) => `${reactModule.id}-b1-${part}`;

/** The areas the task page drew, with their web component and their width, in the order of the page. */
function drawnAreasOf(page: Page) {
  return page.locator('[data-testid="task-form"] section[data-bc-area]').evaluateAll((sections) =>
    sections.map((section) => ({ area: (section as HTMLElement).dataset.bcArea, element: section.firstElementChild?.localName })),
  );
}

function reportTaskOfTheBuild(page: Page, taskDefinition: string) {
  return reportTaskOf(page, reactModule, { taskDefinition, title: { en: `Task ${taskDefinition}` } });
}

test('TF-027 a string takes the whole area, an object the areas', async ({ page }) => {
  const askedFor: string[] = [];
  page.on('request', (request) => askedFor.push(new URL(request.url()).pathname));
  const element = { all: nameInTheBuild('all'), body: nameInTheBuild('body'), information: nameInTheBuild('information'), actions: nameInTheBuild('actions') };
  await serveABuildOfTheReactModule(page, {
    UserTaskForm: userTaskFormAnsweringBy({
      allInOne: { entry: 'WholeForm', element: element.all },
      laidOut: { entry: 'AreaForm', element: { body: element.body, information: element.information, actions: element.actions } },
    }),
    WholeForm: definitionsOf([element.all]),
    AreaForm: definitionsOf([element.body, element.information, element.actions]),
  });

  // A string: the one web component gets the whole area, with no column beside it.
  await page.goto(`/tasks/${await reportTaskOfTheBuild(page, 'allInOne')}`);
  await expect(page.getByTestId('task-form').getByText(element.all)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([{ area: 'all', element: element.all }]);
  const frame = (await page.getByTestId('task-form').boundingBox())!;
  const all = (await page.getByTestId('task-form').locator('section[data-bc-area="all"]').boundingBox())!;
  expect(all.width).toBeCloseTo(frame.width, 0);
  expect(askedFor.some((path) => path.endsWith('/WholeForm-own.js'))).toBe(true);

  // An object: each named web component gets its area, the information and the actions in a column
  // on the right of the body.
  await page.goto(`/tasks/${await reportTaskOfTheBuild(page, 'laidOut')}`);
  await expect(page.getByTestId('task-form').getByText(element.body)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([
    { area: 'body', element: element.body },
    { area: 'information', element: element.information },
    { area: 'actions', element: element.actions },
  ]);
  const boxOf = async (area: string) => (await page.getByTestId('task-form').locator(`section[data-bc-area="${area}"]`).boundingBox())!;
  const [body, information, actions] = [await boxOf('body'), await boxOf('information'), await boxOf('actions')];
  expect(information.x).toBeGreaterThanOrEqual(body.x + body.width);
  expect(actions.x).toBe(information.x);
  expect(actions.y).toBeGreaterThanOrEqual(information.y + information.height);
  expect(askedFor.some((path) => path.endsWith('/AreaForm-own.js'))).toBe(true);
});

test('TF-029 all is drawn when no area is named', async ({ page }) => {
  const element = { all: nameInTheBuild('all'), body: nameInTheBuild('body'), sidebar: nameInTheBuild('sidebar') };
  await serveABuildOfTheReactModule(page, {
    UserTaskForm: userTaskFormAnsweringBy({
      // No area this cockpit knows: the web component of all.
      unknownAreaOnly: { entry: 'Form', element: { all: element.all, sidebar: element.sidebar } },
      // A known area: only the areas, never all as well.
      allAndBody: { entry: 'Form', element: { all: element.all, body: element.body } },
    }),
    Form: definitionsOf(Object.values(element)),
  });

  await page.goto(`/tasks/${await reportTaskOfTheBuild(page, 'unknownAreaOnly')}`);
  await expect(page.getByTestId('task-form').getByText(element.all)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([{ area: 'all', element: element.all }]);

  await page.goto(`/tasks/${await reportTaskOfTheBuild(page, 'allAndBody')}`);
  await expect(page.getByTestId('task-form').getByText(element.body)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([{ area: 'body', element: element.body }]);
});

/** Moves to a path inside the single-page application, without loading the page again. */
async function moveWithoutReload(page: Page, path: string) {
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('TF-039 a second task of the same kind loads nothing again', async ({ page }) => {
  const askedFor: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(`/wm/${reactModule.id}/`)) askedFor.push(path);
  });
  const first = await reportTaskOf(page, reactModule, { title: { en: 'First' } });
  const second = await reportTaskOf(page, reactModule, { title: { en: 'Second' } });

  // The first task loads the manifest, the data entry and the visual entry, once each.
  await page.goto(`/tasks/${first}`);
  await expect(page.getByTestId('task-title')).toHaveText('First');
  const manifest = `/wm/${reactModule.id}/bc-manifest.json`;
  expect(askedFor.filter((path) => path === manifest)).toHaveLength(1);
  expect(askedFor).toEqual(expect.arrayContaining([fileOfEntry(reactModule, 'UserTaskForm'), fileOfEntry(reactModule, 'AssessRiskForm')]));
  const askedForTheFirst = askedFor.length;

  // A second task of the same kind, and the first one again, load nothing, not even the manifest,
  // and their web components are drawn at once, without a loading state.
  for (const [userTaskId, title] of [[second, 'Second'], [first, 'First']]) {
    await moveWithoutReload(page, `/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-title')).toHaveText(title);
    await expect(page.getByTestId('task-form-status')).toHaveCount(0);
  }
  expect(askedFor.slice(askedForTheFirst)).toEqual([]);
});

test('TF-040 the header shows neither the title nor the information of the area', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule, { title: { en: 'Assess the risk of Jane Doe' }, businessId: 'LOAN-0815', workflowTitle: { en: 'Car loan of Jane Doe' } });
  await openTheTaskWithTitle(page, userTaskId, 'Assess the risk of Jane Doe');
  const header = page.getByRole('banner');
  await expect(taskHeader(page)).toBeVisible();
  // The form shows the title, and the module shows the business id and the case title in the area
  // `information` (`Q-TASK-INFORMATION-AREA`). The header repeats none of them, also after a claim.
  for (const round of ['opened', 'claimed']) {
    for (const value of ['Assess the risk', 'LOAN-0815', 'Car loan']) {
      await expect(header.getByText(value), `${value} once ${round}`).toHaveCount(0);
    }
    if (round === 'opened') {
      await taskHeader(page).getByRole('button', { name: 'Claim' }).click();
      await expect(taskHeader(page).getByRole('button', { name: 'Give back' })).toBeVisible();
    }
  }
});

async function openTheTaskWithTitle(page: Page, userTaskId: string, title: string) {
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(title);
}

test('TF-041 information scrolls alone and actions stay at the bottom', async ({ page }) => {
  const userTaskId = await reportTaskOf(page, reactModule);
  await openTheTask(page, userTaskId, reactModule);
  const main = page.getByRole('main');
  const body = page.locator('section[data-bc-area="body"]');
  const information = page.locator('section[data-bc-area="information"]');
  const actions = page.locator('section[data-bc-area="actions"]');
  const bottomOf = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return box.y + box.height;
  };

  // With short content the column still fills the visible height, and the actions sit at its bottom.
  const bottomOfTheBody = await bottomOf(body);
  expect(Math.abs((await bottomOf(actions)) - bottomOfTheBody)).toBeLessThanOrEqual(1);
  expect(await bottomOf(main)).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));

  // A long form in the body and long information: the information scrolls on its own, and neither
  // the body nor the actions move with it.
  await makeTheAreaLong(page, 'body', 3000);
  await makeTheAreaLong(page, 'information', 2000);
  expect(await information.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  const actionsBefore = (await actions.boundingBox())!;
  await information.hover();
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => information.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await body.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await actions.boundingBox()).toEqual(actionsBefore);

  // Scrolling the long form leaves the actions where they are, at the bottom of the visible height.
  await body.hover();
  await page.mouse.wheel(0, 2500);
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await actions.boundingBox()).toEqual(actionsBefore);
  expect(Math.abs((await bottomOf(actions)) - bottomOfTheBody)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('approve')).toBeInViewport();
});

/** The look of the application header: its background, the colour of its text, and whether anything in it is struck through. */
async function lookOfTheHeader(page: Page) {
  return page.getByRole('banner').evaluate((header) => ({
    background: getComputedStyle(header).backgroundColor,
    text: getComputedStyle(header).color,
    anythingStruckThrough: [header, ...header.querySelectorAll('*')].some((element) => getComputedStyle(element).textDecorationLine.includes('line-through')),
  }));
}

/** Reports an ended task of the React test module, which opens like an open one. */
function reportEndedTaskOf(page: Page, end: 'completed' | 'cancelled') {
  return reportEndedUserTask(
    page.request,
    { workflowModuleId: reactModule.id, candidateGroups: ['CUSTOMER_SERVICE'], title: { en: `Task of ${reactModule.id}` }, bpmnProcessId: reactModule.process, taskDefinition: reactModule.task },
    end,
  );
}

test('TF-042 the header has the look of the state of the task', async ({ page }) => {
  // The grey of `@acme/bc-theme/rows.css` in the light look, the same as an ended row of TL-023.
  const greyOfAnEndedRow = 'rgb(238, 238, 238)';
  const activeTask = await reportTaskOf(page, reactModule);
  const completedTask = await reportEndedTaskOf(page, 'completed');
  const cancelledTask = await reportEndedTaskOf(page, 'cancelled');
  const suspendedTask = await reportTaskOf(page, reactModule);
  await suspendUserTask(page.request, suspendedTask);

  await openTheTask(page, activeTask, reactModule);
  const activeLook = await lookOfTheHeader(page);
  expect(activeLook.background).not.toBe(greyOfAnEndedRow);
  expect(activeLook.anythingStruckThrough).toBe(false);

  // An ended task gets the grey background of an ended row. A cancelled one has nothing struck
  // through, because the header shows no title.
  for (const endedTask of [completedTask, cancelledTask]) {
    await openTheTask(page, endedTask, reactModule);
    await expect.poll(async () => (await lookOfTheHeader(page)).background).toBe(greyOfAnEndedRow);
    expect((await lookOfTheHeader(page)).anythingStruckThrough).toBe(false);
  }

  // A suspended task keeps the background and gets lighter text: the same colour, only partly opaque.
  await openTheTask(page, suspendedTask, reactModule);
  await expect.poll(async () => (await lookOfTheHeader(page)).text).toMatch(/^rgba\(.*, 0\.\d+\)$/);
  const suspendedLook = await lookOfTheHeader(page);
  expect(suspendedLook.background).toBe(activeLook.background);
  expect(suspendedLook.anythingStruckThrough).toBe(false);

  // Back on the list, the header has its normal look again.
  await page.goto('/tasks');
  await expect.poll(async () => (await lookOfTheHeader(page)).background).toBe(activeLook.background);
  expect((await lookOfTheHeader(page)).text).toBe(activeLook.text);
});

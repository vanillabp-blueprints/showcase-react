// The task in a tab of its own (`Q-OWN-WINDOW`): a click on the title of a task opens it in a new
// tab, and the list stays. The red button "back to the list" brings the list to the front and closes
// the task tab. A browser test cannot see which window the window manager shows in front, so the
// tests check the calls the task tab makes and what the list answers.
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, type UserTaskReport } from './fixtures/reports.ts';
import { listGrid } from './fixtures/lists.ts';

test.beforeEach(async ({ request, loginAs }) => {
  await forgetAllUserTasksAndCases(request);
  await registerModule(request, reactModule.id);
  await loginAs(moduleTester);
});

test.afterEach(async ({ request }) => {
  await forgetModule(request, reactModule.id);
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

const titleOf = (name: string) => ({ en: name });

function reportTask(page: Page, title: string, more: UserTaskReport = {}) {
  return reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: titleOf(title),
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
    ...more,
  });
}

/** Opens the list of all tasks and clicks the title of the task, which opens the task tab. */
async function openFromTheList(page: Page, context: BrowserContext, title: string, primaryFilter = /^Open/) {
  await page.goto('/tasks');
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: primaryFilter }).click();
  const [taskTab] = await Promise.all([context.waitForEvent('page'), listGrid(page).getByRole('link', { name: title }).click()]);
  await expect(taskTab.getByTestId('task-title')).toHaveText(title);
  return taskTab;
}

const backButton = (taskTab: Page) => taskTab.getByRole('banner').getByRole('button', { name: 'Back to the list' });

/**
 * Clicks a control that closes its own tab, and waits until the tab is closed. The tab may close
 * while Playwright still ends the click, and the click then fails because its page is gone. That is
 * what the test wants, so only a failed click on a tab that is still open counts.
 */
async function clickAndWaitUntilTheTabCloses(taskTab: Page, control: Locator) {
  const closed = taskTab.waitForEvent('close');
  await control.click().catch((error: unknown) => {
    if (!taskTab.isClosed()) throw error;
  });
  await closed;
}
const question = (taskTab: Page) => taskTab.getByRole('dialog', { name: 'Leave the task?' });

/** Counts the calls of `focus()` on the list, as the task tab makes them through its opener. */
async function countTheFocusCalls(list: Page) {
  await list.evaluate(() => {
    const focusOfTheWindow = window.focus.bind(window);
    (window as unknown as { focusCalls: number }).focusCalls = 0;
    window.focus = () => {
      (window as unknown as { focusCalls: number }).focusCalls += 1;
      focusOfTheWindow();
    };
  });
  return () => list.evaluate(() => (window as unknown as { focusCalls: number }).focusCalls);
}

/** Records each call of `window.open` of the task tab, and opens nothing. */
async function recordTheOpenCalls(taskTab: Page) {
  await taskTab.evaluate(() => {
    (window as unknown as { openCalls: unknown[][] }).openCalls = [];
    window.open = (...args: unknown[]) => {
      (window as unknown as { openCalls: unknown[][] }).openCalls.push(args);
      return null;
    };
  });
  return () => taskTab.evaluate(() => (window as unknown as { openCalls: unknown[][] }).openCalls);
}

test('TF-007 a click on the title opens the task in a tab of its own', async ({ page, context }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportTask(page, 'Check the income');

  const taskTab = await openFromTheList(page, context, 'Check the income');
  const taskErrors = errorsOf(taskTab);
  await expect(taskTab).toHaveURL(`/tasks/${userTaskId}`);
  // The list stays in its tab, named so that the task tab finds it, and it is the opener of the task tab.
  await expect(page).toHaveURL('/tasks');
  expect(await page.evaluate(() => window.name)).toBe('bc-list');
  expect(await taskTab.evaluate(() => window.opener !== null && (window.opener as Window).location.pathname)).toBe('/tasks');
  // The title stays a real link, so "open in new tab" still works.
  await expect(listGrid(page).getByRole('link', { name: 'Check the income' })).toHaveAttribute('href', `/tasks/${userTaskId}`);

  // The task tab keeps the application header with the task actions. The red button stands in place
  // of the menu, and there is no toggle of the lists.
  const header = taskTab.getByRole('banner');
  await expect(header.getByRole('toolbar', { name: 'Actions on the task' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Open the menu' })).toHaveCount(0);
  await expect(header.getByRole('group', { name: 'Lists' })).toHaveCount(0);
  await expect(backButton(taskTab)).toBeVisible();
  const colourOfTheButton = await backButton(taskTab).evaluate((button) => getComputedStyle(button).backgroundColor);
  const [red, green, blue] = colourOfTheButton.match(/\d+/g)!.map(Number);
  expect(red).toBeGreaterThan(150);
  expect(green + blue).toBeLessThan(red);
  // The rightmost control of the header is the button, where the menu stands in the list tab.
  const rightEdges = await header.locator('button:visible').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().right));
  expect(await backButton(taskTab).evaluate((button) => button.getBoundingClientRect().right)).toBe(Math.max(...rightEdges));
  expect([...errors, ...taskErrors]).toEqual([]);
});

test('TF-017 back to the list asks only for an active task of the user', async ({ page, context }) => {
  await reportTask(page, 'Held by the user', { assignee: moduleTester });
  await reportTask(page, 'Held by nobody');
  await reportEndedUserTask(
    page.request,
    { workflowModuleId: reactModule.id, candidateGroups: ['CUSTOMER_SERVICE'], assignee: moduleTester, title: titleOf('Completed'), bpmnProcessId: reactModule.process, taskDefinition: reactModule.task },
    'completed',
  );

  // An active task the user holds: the dialog of the cockpit asks, and the user can stay.
  const heldTab = await openFromTheList(page, context, 'Held by the user');
  let nativeDialogs = 0;
  heldTab.on('dialog', (dialog) => {
    nativeDialogs += 1;
    void dialog.dismiss();
  });
  await backButton(heldTab).click();
  await expect(question(heldTab)).toBeVisible();
  expect(nativeDialogs).toBe(0);
  await question(heldTab).getByRole('button', { name: 'Stay' }).click();
  await expect(question(heldTab)).toHaveCount(0);
  expect(heldTab.isClosed()).toBe(false);

  // Closing the tab warns with `beforeunload` under the same condition, and the user can stay.
  const beforeUnload = heldTab.waitForEvent('dialog');
  await heldTab.close({ runBeforeUnload: true });
  expect((await beforeUnload).type()).toBe('beforeunload');
  expect(heldTab.isClosed()).toBe(false);

  // The user gives the task back: the cockpit checks at the moment of the click, so it does not ask,
  // and closing the tab does not warn any more.
  await heldTab.getByRole('banner').getByRole('button', { name: 'Give back' }).click();
  await expect(heldTab.getByRole('banner').getByRole('button', { name: 'Claim' })).toBeVisible();
  await clickAndWaitUntilTheTabCloses(heldTab, backButton(heldTab));
  expect(nativeDialogs).toBe(1);

  // A task of nobody and an ended task of the user go back at once, without a question.
  for (const [title, primaryFilter] of [
    ['Held by nobody', /^Open/],
    ['Completed', /^Closed/],
  ] as const) {
    const taskTab = await openFromTheList(page, context, title, primaryFilter);
    taskTab.on('dialog', () => {
      throw new Error(`The tab of "${title}" asked the browser before it closed.`);
    });
    await clickAndWaitUntilTheTabCloses(taskTab, backButton(taskTab));
  }
});

test('TF-018 back to the list brings the list to the front and closes the tab', async ({ page, context }) => {
  const userTaskId = await reportTask(page, 'Check the income', { assignee: moduleTester });

  // The opener still shows the list: the task tab brings it to the front, also through the confirm
  // button of the dialog, and closes itself.
  const taskTab = await openFromTheList(page, context, 'Check the income');
  const focusCalls = await countTheFocusCalls(page);
  let tabsOpened = 0;
  context.on('page', () => (tabsOpened += 1));
  await backButton(taskTab).click();
  await clickAndWaitUntilTheTabCloses(taskTab, question(taskTab).getByRole('button', { name: 'Back to the list' }));
  expect(await focusCalls()).toBe(1);
  expect(tabsOpened).toBe(0);

  // The opener went to another page, and no list answers: the task tab opens no empty tab and shows
  // the list of all tasks itself.
  const secondTab = await openFromTheList(page, context, 'Check the income');
  await page.goto('/notifications');
  const secondOpenCalls = await recordTheOpenCalls(secondTab);
  await backButton(secondTab).click();
  await question(secondTab).getByRole('button', { name: 'Back to the list' }).click();
  await expect(secondTab).toHaveURL('/tasks');
  await expect(secondTab.getByRole('heading', { name: 'All tasks' })).toBeVisible();
  expect(await secondOpenCalls()).toEqual([]);
  expect(secondTab.isClosed()).toBe(false);
  await secondTab.close();

  // A tab opened by the user has no opener. A list in another tab answers on the channel, so the task
  // tab calls it by its name. The browser does not let a tab close itself that a script did not
  // open, so the tab says where the list is.
  await page.goto('/tasks');
  const ownTab = await context.newPage();
  await ownTab.goto('/notifications');
  await ownTab.goto(`/tasks/${userTaskId}`);
  await expect(ownTab.getByTestId('task-title')).toHaveText('Check the income');
  const ownOpenCalls = await recordTheOpenCalls(ownTab);
  await backButton(ownTab).click();
  await question(ownTab).getByRole('button', { name: 'Back to the list' }).click();
  await expect.poll(ownOpenCalls).toEqual([['', 'bc-list']]);
  await expect(ownTab.getByText('The list is open in another tab or window.')).toBeVisible();
  await ownTab.close();
});

test('TF-045 every list page answers on bc-cockpit', async ({ page, context }) => {
  const asker = await context.newPage();
  await asker.goto('/notifications');
  /** Asks on the channel as a task tab does, and gives the answers of the lists within the time. */
  const askTheLists = () =>
    asker.evaluate(
      () =>
        new Promise<unknown[]>((resolve) => {
          const channel = new BroadcastChannel('bc-cockpit');
          const answers: unknown[] = [];
          channel.onmessage = (event) => {
            if (event.data?.type === 'list-pong' && event.data.id === 'question-1') answers.push(event.data);
          };
          channel.postMessage({ type: 'list-ping', id: 'question-1' });
          setTimeout(() => {
            channel.close();
            resolve(answers);
          }, 300);
        }),
    );

  for (const path of ['/my-tasks', '/tasks', '/workflows']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await askTheLists(), path).toEqual([{ type: 'list-pong', id: 'question-1', visible: await page.evaluate(() => document.visibilityState === 'visible') }]);
  }
  // Also after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await askTheLists()).toHaveLength(1);
  // A page that is no list does not answer.
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await askTheLists()).toEqual([]);

  // The cockpit sets no `Cross-Origin-Opener-Policy` on one page only, so a list and its task tab
  // always stay in one browsing context group.
  const userTaskId = await reportTask(page, 'Check the income');
  const policyOf = async (path: string) => (await page.request.get(path)).headers()['cross-origin-opener-policy'];
  expect(await policyOf(`/tasks/${userTaskId}`)).toBe(await policyOf('/tasks'));
  expect(await policyOf('/my-tasks')).toBe(await policyOf('/tasks'));
});

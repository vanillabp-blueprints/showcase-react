// The page of a case: the cockpit loads the case and lets the module draw its page, in one web
// component or in the areas of the interview. The actions on the case sit in the application header.
import type { Browser, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { angularModule, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, reportWorkflow } from './fixtures/reports.ts';

const groupOfTheClerks = 'CUSTOMER_SERVICE';

test.beforeEach(async ({ request }) => {
  await forgetAllUserTasksAndCases(request);
  for (const module of testModules) {
    await registerModule(request, module.id);
  }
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
    if (message.type() === 'error' && !isANormal404(message)) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Reports a case of the module that the clerks may see, with the title `Case of <module>`. */
function reportCaseOf(page: Page, module: TestModule) {
  return reportWorkflow(page.request, {
    workflowModuleId: module.id,
    accessibleToGroups: [groupOfTheClerks],
    bpmnProcessId: module.process,
    businessId: 'B-0815',
    title: { en: `Case of ${module.id}` },
  });
}

/** Opens a deep link in a new browser with no login, logs in on the login page and gives back the page. */
async function openInANewBrowser(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(path);
  await expect(page).toHaveURL('/oauth2/authorization/keycloak');
  await page.getByRole('button', { name: moduleTester }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByLabel('User logged in')).toHaveText('John');
  return page;
}

test('NAV-004 a deep link opens its screen after the login', async ({ page, browser }) => {
  const workflowId = await reportCaseOf(page, reactModule);
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    workflowId,
    candidateGroups: [groupOfTheClerks],
    title: { en: 'Task of the deep link' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  const screens: Array<{ path: string; title: RegExp }> = [
    { path: '/my-tasks', title: /^My tasks - / },
    { path: '/tasks', title: /^All tasks - / },
    { path: '/workflows', title: /^Cases - / },
    { path: '/notifications', title: /^Notifications - / },
    { path: `/tasks/${userTaskId}`, title: /^Task - / },
    { path: `/workflows/${workflowId}`, title: /^Case - / },
  ];
  for (const { path, title } of screens) {
    const screen = await openInANewBrowser(browser, path);
    await expect(screen).toHaveTitle(title);
    await screen.context().close();
  }

  // The deep links of a task and a case show what they name, not only the frame.
  const taskScreen = await openInANewBrowser(browser, `/tasks/${userTaskId}`);
  await expect(taskScreen.getByTestId('task-title')).toHaveText('Task of the deep link');
  await taskScreen.context().close();
  const caseScreen = await openInANewBrowser(browser, `/workflows/${workflowId}`);
  await expect(caseScreen.getByTestId('case-page')).toContainText(`Case of ${reactModule.id}`);
  await caseScreen.context().close();
});

/** Opens the page of a case and waits until the module drew it. */
async function openTheCase(page: Page, workflowId: string, title: string) {
  await page.goto(`/workflows/${workflowId}`);
  await expect(page.getByTestId('case-page').first()).toContainText(title);
}

/** The areas the cockpit drew on the page of the case, in their order. */
const drawnAreas = (page: Page) =>
  page.locator('[data-testid="workflow-page"] > section[data-bc-area]').evaluateAll((sections) => sections.map((section) => (section as HTMLElement).dataset.bcArea));

const caseHeader = (page: Page) => page.getByRole('banner').getByRole('toolbar', { name: 'Actions on the case' });

test('WP-001 opening a case shows the parts of workflowPage', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  const workflowId = await reportCaseOf(page, reactModule);
  const casesAsked: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/gui/api/v1/workflow/')) casesAsked.push(`${request.method()} ${path}`);
  });

  await openTheCase(page, workflowId, `Case of ${reactModule.id}`);
  expect(casesAsked).toContain(`GET /gui/api/v1/workflow/${workflowId}`);
  // The React test module names one web component for the whole page, and that one is drawn.
  const part = page.locator('[data-testid="workflow-page"] section[data-bc-area="all"] > *').first();
  expect(await part.evaluate((element) => element.tagName.toLowerCase())).toMatch(new RegExp(`^${reactModule.id}-[a-z0-9]+-loan-approval--page$`));
  await expect(page).toHaveTitle(/^Case - /);

  // A case the user may not see answers 404, and the page says so instead of loading a module.
  await page.goto('/workflows/a-case-nobody-reported');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('This case does not exist, or you may not see it.');
  await expect(page.getByTestId('workflow-page')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('TF-013 the link from a task opens the case page', async ({ page, context, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  // The case has an address of its own outside, and still its page is the cockpit's.
  const workflowId = await reportWorkflow(page.request, {
    workflowModuleId: reactModule.id,
    accessibleToGroups: [groupOfTheClerks],
    bpmnProcessId: reactModule.process,
    title: { en: 'Case of the link' },
    uiUriType: 'EXTERNAL',
    uiUriPath: '/loans/7',
  });
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    workflowId,
    assignee: moduleTester,
    candidateGroups: [groupOfTheClerks],
    title: { en: 'Task with a link' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText('Task with a link');

  const pagesBefore = context.pages().length;
  await page.getByTestId('open-case').click();
  await expect(page).toHaveURL(`/workflows/${workflowId}`);
  await expect(page.getByTestId('case-page')).toContainText('Case of the link');
  // The case opens in the same tab.
  expect(context.pages()).toHaveLength(pagesBefore);
  expect(errors).toEqual([]);
});

test('WP-003 the case page gets getUserTasks', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  const workflowId = await reportCaseOf(page, reactModule);
  const taskOf = (title: string, candidateGroups: string[], workflow = workflowId) =>
    reportUserTask(page.request, {
      workflowModuleId: reactModule.id,
      workflowId: workflow,
      candidateGroups,
      title: { en: title },
      bpmnProcessId: reactModule.process,
      taskDefinition: reactModule.task,
    });
  const mine = await taskOf('Assess the risk', [groupOfTheClerks]);
  // The page asks for the active tasks the user may work on: not the task of another group, and not
  // a task of another case.
  await taskOf('Task of the back office', ['BACK_OFFICE']);
  await taskOf('Task of another case', [groupOfTheClerks], await reportCaseOf(page, reactModule));
  const asked = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === `/gui/api/v1/workflow/${workflowId}/usertasks`);

  await openTheCase(page, workflowId, `Case of ${reactModule.id}`);
  await asked;
  const tasks = page.getByTestId('tasks-of-the-case');
  await expect(tasks).toHaveAttribute('aria-busy', 'false');
  await expect(tasks.getByRole('listitem')).toHaveText(['Assess the risk']);
  await expect(tasks.locator(`[data-user-task-id="${mine}"]`)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('WP-007 the case page has no header of its own and the header shows the case actions', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  const workflowId = await reportCaseOf(page, reactModule);
  await openTheCase(page, workflowId, `Case of ${reactModule.id}`);

  // The application header has the case's own form: no information (`Q-WORKFLOW-HEADER-INFO` is
  // nothing) and the note as the one action. No action on a task, no red button back to the list.
  await expect(caseHeader(page)).toBeVisible();
  await expect(caseHeader(page).locator('[data-case-information] > *')).toHaveCount(0);
  await expect(caseHeader(page).getByRole('textbox', { name: 'Note' })).toBeVisible();
  await expect(caseHeader(page).getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Actions on the task' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to the list' })).toHaveCount(0);
  // The page itself has no header and no footer of its own.
  await expect(page.getByRole('main').locator('header, footer, [role="banner"], [role="contentinfo"]')).toHaveCount(0);

  // The note is written when the user leaves the field.
  await caseHeader(page).getByRole('textbox', { name: 'Note' }).fill('Call the customer');
  await caseHeader(page).getByRole('textbox', { name: 'Note' }).press('Enter');
  await expect
    .poll(async () => ((await (await page.request.get(`/gui/api/v1/workflow/${workflowId}`)).json()) as { note?: string }).note)
    .toBe('Call the customer');
  // Leaving the case takes its actions out of the header.
  await page.goto('/workflows');
  await expect(page.getByRole('toolbar', { name: 'Actions on the case' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('WP-008 the case page shows one web component or the areas', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  // The React test module returns a string: one web component, in the area `all`.
  const withAString = await reportCaseOf(page, reactModule);
  await openTheCase(page, withAString, `Case of ${reactModule.id}`);
  expect(await drawnAreas(page)).toEqual(['all']);

  // The Vue test module names the areas and `all`: the cockpit draws its areas, and not `all`.
  const withAreas = await reportCaseOf(page, vueModule);
  await openTheCase(page, withAreas, `Case of ${vueModule.id}`);
  expect((await drawnAreas(page)).sort()).toEqual(['actions', 'body', 'information']);
  await expect(page.getByTestId('information')).toBeVisible();
  await expect(page.getByTestId('actions')).toBeVisible();
  await expect(page.getByTestId('case-page-all')).toHaveCount(0);

  // The Angular test module names only `all` in its object: the cockpit draws that one.
  const withOnlyAll = await reportCaseOf(page, angularModule);
  await page.goto(`/workflows/${withOnlyAll}`);
  await expect.poll(() => drawnAreas(page)).toEqual(['all']);
  expect(errors).toEqual([]);
});

test('TF-008 on the page of a case long content scrolls in its own area', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const workflowId = await reportCaseOf(page, vueModule);
  await openTheCase(page, workflowId, `Case of ${vueModule.id}`);
  for (const [area, height] of [['body', 3000], ['information', 2000]] as const) {
    await page.locator(`section[data-bc-area="${area}"] > *`).first().evaluate((element, height) => {
      const tallBlock = document.createElement('div');
      tallBlock.style.height = `${height}px`;
      element.shadowRoot!.appendChild(tallBlock);
    }, height);
  }
  const body = page.locator('section[data-bc-area="body"]');
  const information = page.locator('section[data-bc-area="information"]');
  // The page itself does not scroll; the long areas scroll on their own.
  const window = await page.evaluate(() => ({ height: innerHeight, scrolled: document.scrollingElement!.scrollHeight }));
  expect(window.scrolled).toBe(window.height);
  for (const area of [body, information]) {
    expect(await area.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  }
  await body.evaluate((element) => element.scrollTo(0, 2000));
  // The header stays at the top, the actions stay in sight, and nothing sticks out to the side.
  expect((await page.getByRole('banner').boundingBox())!.y).toBe(0);
  await expect(page.getByTestId('actions')).toBeInViewport();
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

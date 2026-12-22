// The page of a case: the cockpit loads the case and lets the module draw its page, in one web
// component or in the areas of the interview. The actions on the case sit in the application header.
import { request as requestOfPlaywright, type Browser, type Page } from '@playwright/test';
import { definitionsOf, serveABuildOfTheReactModule } from './fixtures/builds.ts';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { angularModule, fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedWorkflow, reportUserTask, reportWorkflow, suspendWorkflow, type WorkflowReport } from './fixtures/reports.ts';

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
function reportCaseOf(page: Page, module: TestModule, more: WorkflowReport = {}) {
  return reportWorkflow(page.request, {
    workflowModuleId: module.id,
    accessibleToGroups: [groupOfTheClerks],
    bpmnProcessId: module.process,
    businessId: 'B-0815',
    title: { en: `Case of ${module.id}` },
    ...more,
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
    { path: `/tasks/${userTaskId}`, title: /^Task of the deep link - / },
    { path: `/workflows/${workflowId}`, title: new RegExp(`^Case of ${reactModule.id} - `) },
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
  await expect(page).toHaveTitle(`Case of ${reactModule.id} - Cockpit`);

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

/** The note of the case as the server keeps it now. */
async function noteOnTheServer(page: Page, workflowId: string) {
  return ((await (await page.request.get(`/gui/api/v1/workflow/${workflowId}`)).json()) as { note?: string }).note;
}

test('WP-009 the note of a case is an input field in the header', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  const workflowId = await reportCaseOf(page, reactModule);
  await page.request.patch(`/gui/api/v1/workflow/${workflowId}/note`, { data: { text: 'Waiting for the papers' } });
  await openTheCase(page, workflowId, `Case of ${reactModule.id}`);

  // The field is visible at once, with the note of the case in it; no button opens it.
  const note = caseHeader(page).getByRole('textbox', { name: 'Note' });
  await expect(note).toBeVisible();
  await expect(note).toBeEditable();
  await expect(note).toHaveValue('Waiting for the papers');
  await note.fill('Papers are here');
  await page.getByRole('main').click();
  await expect.poll(() => noteOnTheServer(page, workflowId)).toBe('Papers are here');
  // An empty field clears the note.
  await note.fill('');
  await note.press('Enter');
  await expect.poll(() => noteOnTheServer(page, workflowId)).toBeUndefined();

  // The cockpit refuses the note of an ended case, so the field takes no input there.
  const endedCase = await reportEndedWorkflow(page.request, { workflowModuleId: reactModule.id, accessibleToGroups: [groupOfTheClerks], bpmnProcessId: reactModule.process, title: { en: 'Ended case' } }, 'completed');
  await openTheCase(page, endedCase, 'Ended case');
  await expect(caseHeader(page).getByRole('textbox', { name: 'Note' })).toBeDisabled();
  expect(errors).toEqual([]);
});

/** Holds back the answers to an address until the test lets them go. */
async function holdBack(page: Page, address: string) {
  let letGo = () => {};
  const isLetGo = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(address, async (route) => {
    await isLetGo;
    await route.continue();
  });
  return letGo;
}

test('WP-010 the case page has the loading states of the task page', async ({ page, loginAs }) => {
  test.setTimeout(45_000);
  await loginAs(moduleTester);
  const main = page.getByRole('main');
  const workflowId = await reportCaseOf(page, reactModule);

  // Each step shows its own state, one after the other.
  const letTheCaseGo = await holdBack(page, `**/gui/api/v1/workflow/${workflowId}`);
  const letTheDataEntryGo = await holdBack(page, `**${fileOfEntry(reactModule, 'WorkflowPage')}`);
  const letTheVisualEntryGo = await holdBack(page, `**${fileOfEntry(reactModule, 'LoanPage')}`);
  await page.goto(`/workflows/${workflowId}`);
  await expect(main.getByRole('progressbar', { name: 'Loading the case' })).toBeVisible();
  letTheCaseGo();
  await expect(main.getByRole('progressbar', { name: 'Asking the module what it shows here' })).toBeVisible();
  await expect(main.getByRole('progressbar', { name: 'Loading the case' })).toHaveCount(0);
  letTheDataEntryGo();
  await expect(main.getByRole('progressbar', { name: 'Loading the part of the module' })).toBeVisible();
  letTheVisualEntryGo();
  await expect(page.getByTestId('case-page')).toContainText(`Case of ${reactModule.id}`);
  await expect(main.getByRole('progressbar')).toHaveCount(0);
  await page.unrouteAll();

  // The case does not load: a note, and trying again loads it.
  await page.route(`**/gui/api/v1/workflow/${workflowId}`, (route) => route.fulfill({ status: 500 }));
  await page.goto(`/workflows/${workflowId}`);
  await expect(main.getByRole('alert')).toContainText('The case could not be loaded.');
  await page.unrouteAll();
  await main.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('case-page')).toContainText(`Case of ${reactModule.id}`);

  // The module has no page for the case.
  const caseOfNobody = await reportCaseOf(page, reactModule, { bpmnProcessId: 'NoProcessOfThisModule' });
  await page.goto(`/workflows/${caseOfNobody}`);
  await expect(main.getByRole('alert')).toHaveText(`The module ${reactModule.id} has no page for this case.`);
  await expect(main.getByRole('button')).toHaveCount(0);

  // The data entry or the visual entry does not load: a note with a button that tries again.
  for (const entry of ['WorkflowPage', 'LoanPage']) {
    await page.route(`**${fileOfEntry(reactModule, entry)}`, (route) => route.abort());
    await page.goto(`/workflows/${workflowId}`);
    await expect(main.getByRole('alert')).toContainText(`The part of the module ${reactModule.id} could not be loaded.`);
    await page.unrouteAll();
    await main.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('case-page')).toContainText(`Case of ${reactModule.id}`);
  }

  // A web component is not defined in time: the note names the module, the entry and the web component.
  await page.route(`**${fileOfEntry(reactModule, 'LoanPage')}`, (route) => route.fulfill({ contentType: 'text/javascript', body: 'export {};' }));
  await page.goto(`/workflows/${workflowId}`);
  const note = main.getByRole('alert');
  await expect(note).toContainText(`The module ${reactModule.id} did not define the web component ${reactModule.id}-`, { timeout: 15_000 });
  await expect(note).toContainText('of the entry LoanPage in time');
});

test('WP-011 the case header never shows title or business id', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const workflowId = await reportCaseOf(page, reactModule, { title: { en: 'Loan of Jane Doe' }, businessId: 'B-4711' });
  await openTheCase(page, workflowId, 'Loan of Jane Doe');
  await expect(caseHeader(page)).toBeVisible();
  // The page shows the title; the header shows neither the title nor the business id.
  const textOfTheHeader = await page.getByRole('banner').innerText();
  expect(textOfTheHeader).not.toContain('Loan of Jane Doe');
  expect(textOfTheHeader).not.toContain('B-4711');
  expect(await page.getByRole('banner').locator('input').evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).not.toContain('B-4711');
});

const nameInTheBuild = (part: string) => `${reactModule.id}-b1-${part}`;

/** Code of the data entry WorkflowPage that answers by the BPMN process id of the case. */
const workflowPageAnsweringBy = (answers: Record<string, unknown>) =>
  `const answers = ${JSON.stringify(answers)};\nexport const workflowPage = (workflow) => answers[workflow.bpmnProcessId];`;

test('WP-012 all is drawn when no area is named', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  const element = { all: nameInTheBuild('all'), body: nameInTheBuild('body'), sidebar: nameInTheBuild('sidebar') };
  await serveABuildOfTheReactModule(page, {
    WorkflowPage: workflowPageAnsweringBy({
      onlyAll: { entry: 'CasePage', element: { all: element.all } },
      unknownAreas: { entry: 'CasePage', element: { all: element.all, sidebar: element.sidebar } },
      areasAndAll: { entry: 'CasePage', element: { all: element.all, body: element.body } },
    }),
    CasePage: definitionsOf([element.all, element.body, element.sidebar]),
  });
  const caseOf = (bpmnProcessId: string) => reportCaseOf(page, reactModule, { bpmnProcessId });

  // The object names no area of this cockpit: the cockpit draws `all`, over the whole room.
  for (const bpmnProcessId of ['onlyAll', 'unknownAreas']) {
    await page.goto(`/workflows/${await caseOf(bpmnProcessId)}`);
    await expect(page.getByTestId('workflow-page').getByText(element.all)).toBeVisible();
    expect(await drawnAreas(page)).toEqual(['all']);
    await expect(page.getByText(element.sidebar)).toHaveCount(0);
  }
  // The object names an area it knows: the cockpit draws the area, and never `all` beside it.
  await page.goto(`/workflows/${await caseOf('areasAndAll')}`);
  await expect(page.getByTestId('workflow-page').getByText(element.body)).toBeVisible();
  expect(await drawnAreas(page)).toEqual(['body']);
  await expect(page.getByText(element.all)).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** Signs another user in on a request context of its own, as a second browser would be. */
async function anotherUser(userId: string) {
  const context = await requestOfPlaywright.newContext({ baseURL: test.info().project.use.baseURL });
  expect((await context.post(`/dev-shell/user/${userId}`)).status()).toBe(200);
  return context;
}

test('WP-014 an update reads the case again', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  const errors = errorsOf(page);
  // Jane may see the case as a person of it, the officer through the group of the loan officers.
  const workflowId = await reportCaseOf(page, reactModule, { accessibleToUsers: ['jane'], accessibleToGroups: [groupOfTheClerks, 'LOAN_OFFICERS'] });
  const nameOfJane = ((await (await page.request.get(`/gui/api/v1/workflow/${workflowId}`)).json()) as { accessibleToUsers: Array<{ displayShort: string }> }).accessibleToUsers[0].displayShort;
  await openTheCase(page, workflowId, `Case of ${reactModule.id}`);
  const part = page.locator('[data-testid="workflow-page"] section[data-bc-area="all"] > *').first();
  const noteOfThePart = () => part.evaluate((element) => (element as unknown as { workflow?: { note?: string } }).workflow?.note);
  const toast = page.locator('[data-change-by-others]');

  // Jane writes a note: the page reads the case again, the part gets it, and a toast names Jane.
  const jane = await anotherUser('jane');
  expect((await jane.patch(`/gui/api/v1/workflow/${workflowId}/note`, { data: { text: 'Jane was here' } })).status()).toBe(200);
  await expect.poll(noteOfThePart).toBe('Jane was here');
  await expect(caseHeader(page).getByRole('textbox', { name: 'Note' })).toHaveValue('Jane was here');
  await expect(toast).toContainText(`${nameOfJane} has changed this case.`);
  // The toast stays until the user clicks it away.
  await page.waitForTimeout(9_000);
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Close' }).click();
  await expect(toast).toHaveCount(0);
  await jane.dispose();

  // A user who is no person of the case is named by the user id.
  const officer = await anotherUser('officer');
  await officer.patch(`/gui/api/v1/workflow/${workflowId}/note`, { data: { text: 'The officer was here' } });
  await expect(toast).toContainText('officer has changed this case.');
  await toast.getByRole('button', { name: 'Close' }).click();
  await officer.dispose();

  // The user's own change and a change by the workflow module bring no toast, but the page still
  // reads the case again.
  await caseHeader(page).getByRole('textbox', { name: 'Note' }).fill('My own note');
  await caseHeader(page).getByRole('textbox', { name: 'Note' }).press('Enter');
  await expect.poll(noteOfThePart).toBe('My own note');
  await suspendWorkflow(page.request, workflowId);
  await expect.poll(() => part.evaluate((element) => (element as unknown as { workflow?: { suspendedAt?: string } }).workflow?.suspendedAt)).toBeTruthy();
  await page.waitForTimeout(500);
  await expect(toast).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** The colours of the application header, and whether anything in it is struck through. */
async function lookOfTheHeader(page: Page) {
  return page.getByRole('banner').evaluate((header) => ({
    background: getComputedStyle(header).backgroundColor,
    text: getComputedStyle(header).color,
    anythingStruckThrough: [header, ...header.querySelectorAll('*')].some((element) => getComputedStyle(element).textDecorationLine.includes('line-through')),
  }));
}

test('WP-015 the case header has the look of the state', async ({ page, loginAs }) => {
  await loginAs(moduleTester);
  // The grey of `@acme/bc-theme/rows.css` in the light look, the same as an ended row of the lists.
  const greyOfAnEndedRow = 'rgb(238, 238, 238)';
  const caseReport = { workflowModuleId: reactModule.id, accessibleToGroups: [groupOfTheClerks], bpmnProcessId: reactModule.process, title: { en: 'Case of the look' } };
  const activeCase = await reportWorkflow(page.request, caseReport);
  const completedCase = await reportEndedWorkflow(page.request, caseReport, 'completed');
  const cancelledCase = await reportEndedWorkflow(page.request, caseReport, 'cancelled');
  const suspendedCase = await reportWorkflow(page.request, caseReport);
  await suspendWorkflow(page.request, suspendedCase);

  await openTheCase(page, activeCase, 'Case of the look');
  const activeLook = await lookOfTheHeader(page);
  expect(activeLook.background).not.toBe(greyOfAnEndedRow);
  expect(activeLook.anythingStruckThrough).toBe(false);

  // An ended case gets the grey of an ended row; a cancelled one has nothing struck through.
  for (const endedCase of [completedCase, cancelledCase]) {
    await openTheCase(page, endedCase, 'Case of the look');
    await expect.poll(async () => (await lookOfTheHeader(page)).background).toBe(greyOfAnEndedRow);
    expect((await lookOfTheHeader(page)).anythingStruckThrough).toBe(false);
  }

  // A suspended case keeps the background and gets lighter text, and no barrier lies over its page.
  await openTheCase(page, suspendedCase, 'Case of the look');
  await expect.poll(async () => (await lookOfTheHeader(page)).text).toMatch(/^rgba\(.*, 0\.\d+\)$/);
  expect((await lookOfTheHeader(page)).background).toBe(activeLook.background);
  await expect(page.locator('[data-bc-barrier]')).toHaveCount(0);
  expect(await page.locator('[data-testid="workflow-page"] section[data-bc-area] > *').first().evaluate((element) => element.hasAttribute('inert'))).toBe(false);
  await page.getByTestId('case-page').click();

  // Back on the list, the header has its normal look again.
  await page.goto('/workflows');
  await expect.poll(async () => (await lookOfTheHeader(page)).background).toBe(activeLook.background);
});

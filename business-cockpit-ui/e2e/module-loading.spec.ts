// The cockpit loads the parts of the workflow modules into its own pages: the forms of the user
// tasks and the buttons of the header. The three test modules of e2e/modules, in React, Vue and
// Angular, are registered with the simulator, which serves their built files below /wm/<id>/.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import { angularModule, fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { reportUserTask, suspendUserTask } from './fixtures/reports.ts';

const extraModuleIds = ['plain-test-module'];

test.beforeEach(async ({ request, loginAs }) => {
  for (const module of testModules) {
    await registerModule(request, module.id);
  }
  await loginAs(moduleTester);
});

test.afterEach(async ({ request }) => {
  for (const moduleId of [...testModules.map(({ id }) => id), ...extraModuleIds]) {
    await forgetModule(request, moduleId);
  }
});

/**
 * Collects every console error and every uncaught error of the page. A setting the user never wrote
 * answers 404, and Chromium logs that answer as an error. It is the normal answer, so it is left out.
 */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    const isASettingNobodyWrote = message.location().url.includes('/app/current-user/settings/') && message.text().includes('404');
    if (message.type() === 'error' && !isASettingNobodyWrote) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Collects the paths below /wm/ the page asks for. */
function moduleFilesAskedFor(page: Page) {
  const paths: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/wm/')) paths.push(path);
  });
  return paths;
}

async function reportTaskOf(page: Page, module: TestModule) {
  return reportUserTask(page.request, {
    workflowModuleId: module.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: `Task of ${module.id}` },
    bpmnProcessId: module.process,
    taskDefinition: module.task,
  });
}

/** Opens the page of a new user task of the module and waits until its form is drawn. */
async function openTaskOf(page: Page, module: TestModule) {
  const userTaskId = await reportTaskOf(page, module);
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${module.id}`);
  return userTaskId;
}

/** The web component of the module in the first area of the task page. */
const firstPartOf = (page: Page) => page.locator('[data-testid="task-form"] section[data-bc-area] > *').first();

/** Sends a request of the event protocol as the module's wrapper does, and collects every answer for one second. */
function sendRequest(page: Page, action: string, args: Record<string, unknown>) {
  return firstPartOf(page).evaluate(async (element, { action, args }) => {
    const requestId = `request-${Math.random()}`;
    const answers: unknown[] = [];
    element.addEventListener('bc-response', (event) => answers.push((event as CustomEvent).detail));
    element.dispatchEvent(new CustomEvent('bc-request', { bubbles: false, composed: false, detail: { requestId, action, args } }));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return { requestId, answers: answers as Array<{ requestId: string; ok: boolean; result?: unknown; error?: { code: string; status?: number } }> };
  }, { action, args });
}

test('EXT-005 every web component renders in a shadow DOM', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportTaskOf(page, reactModule);
  await page.goto(`/tasks/${userTaskId}`);
  const cockpitButton = page.getByRole('button', { name: 'Open the menu' });
  await expect(cockpitButton).toBeVisible();
  const lookOfTheCockpitButton = await cockpitButton.evaluate((button) => getComputedStyle(button).backgroundColor);

  // The form sits in the open shadow root of its web component, not in the page's own tree.
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  const part = firstPartOf(page);
  expect(await part.evaluate((element) => element.shadowRoot?.mode)).toBe('open');
  expect(await page.evaluate(() => document.querySelector('[data-testid="complete"]'))).toBeNull();

  // A style of the cockpit does not reach into the shadow root.
  await page.addStyleTag({ content: 'button { outline: 7px solid rgb(255, 0, 0) !important; }' });
  expect(await page.getByTestId('complete').evaluate((button) => getComputedStyle(button).outlineWidth)).not.toBe('7px');
  // The style of the module, which colours its buttons, does not reach the cockpit's buttons.
  await page.addStyleTag({ content: 'button { outline: none !important; }' });
  expect(await cockpitButton.evaluate((button) => getComputedStyle(button).backgroundColor)).toBe(lookOfTheCockpitButton);
  expect(errors).toEqual([]);
});

test('EXT-007 a bc-request gets exactly one bc-response', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await openTaskOf(page, reactModule);
  const { requestId, answers } = await sendRequest(page, 'userTask.claim', { userTaskId });
  expect(answers).toEqual([expect.objectContaining({ requestId, ok: true })]);
  const userTask = await (await page.request.get(`/gui/api/v1/usertask/${userTaskId}`)).json();
  expect(userTask.assignee?.id).toBe(moduleTester);
  expect(errors).toEqual([]);
});

test('EXT-008 an unknown action gets UNKNOWN_ACTION', async ({ page }) => {
  const errors = errorsOf(page);
  await openTaskOf(page, reactModule);
  const { requestId, answers } = await sendRequest(page, 'acme.somethingNobodyKnows', {});
  expect(answers).toEqual([expect.objectContaining({ requestId, ok: false, error: expect.objectContaining({ code: 'UNKNOWN_ACTION' }) })]);
  expect(errors).toEqual([]);
});

test('EXT-009 a refused action gets REFUSED with the status', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await openTaskOf(page, reactModule);
  // The process instance is suspended meanwhile, so the server refuses the claim with 409.
  await suspendUserTask(page.request, userTaskId);
  const { requestId, answers } = await sendRequest(page, 'userTask.claim', { userTaskId });
  expect(answers).toEqual([expect.objectContaining({ requestId, ok: false, error: expect.objectContaining({ code: 'REFUSED', status: 409 }) })]);
  // The refusal is the module's to show. Chromium logs the answer 409 of the claim itself.
  expect(errors.filter((error) => !(error.includes('409') && error.includes(`/usertask/${userTaskId}/claim`)))).toEqual([]);
});

test('EXT-010 the header asks every module, a list only the module of the row', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  await openTaskOf(page, reactModule);

  // The header shows the buttons of all three modules the user may see.
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  for (const module of testModules) {
    expect(asked).toContain(fileOfEntry(module, 'Header'));
  }
  // The page of a user task asks only the module of the task.
  expect(asked).toContain(fileOfEntry(reactModule, 'UserTaskForm'));
  expect(asked).not.toContain(fileOfEntry(vueModule, 'UserTaskForm'));
  expect(asked).not.toContain(fileOfEntry(angularModule, 'UserTaskForm'));
  expect(errors).toEqual([]);
});

test('EXT-011 a module without an entry causes no error', async ({ page, request }) => {
  const errors = errorsOf(page);
  // A fourth module whose manifest names the columns only, and no header and no form.
  await registerModule(request, 'plain-test-module');
  await page.route('**/wm/plain-test-module/bc-manifest.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ manifestVersion: 1, entries: { UserTaskList: 'user-task-list.js' } }) }),
  );
  await openTaskOf(page, reactModule);
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** Moves to another screen the way a link of the cockpit does, without loading the page again. */
async function moveWithoutReload(page: Page, path: string) {
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('EXT-016 workflow-module is asked once and every part goes through the loader', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const askedForTheModules: string[] = [];
  page.on('request', (request) => new URL(request.url()).pathname === '/gui/api/v1/workflow-module' && askedForTheModules.push(request.url()));
  const userTaskIds = [await reportTaskOf(page, reactModule), await reportTaskOf(page, vueModule)];

  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  for (const userTaskId of userTaskIds) {
    await moveWithoutReload(page, `/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-form').locator('section[data-bc-area]').first()).toBeAttached();
  }
  await moveWithoutReload(page, '/my-tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);

  expect(askedForTheModules).toHaveLength(1);
  // Each manifest is read once, each file once, and every file is one the manifest names or one
  // of the module's own chunks. A component that loaded a part by itself would ask again.
  for (const module of testModules) {
    expect(asked.filter((path) => path === `/wm/${module.id}/bc-manifest.json`)).toHaveLength(1);
  }
  expect(new Set(asked).size).toBe(asked.length);
  expect(errors).toEqual([]);
});

test('EXT-019 a module registered later is added with its first row', async ({ page, request }) => {
  const errors = errorsOf(page);
  const askedForOneModule: string[] = [];
  page.on('request', (request) => new URL(request.url()).pathname.startsWith('/gui/api/v1/workflow-module/') && askedForOneModule.push(new URL(request.url()).pathname));
  await forgetModule(request, angularModule.id);
  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(2);

  // The module registers while the page is open, and a task of it comes in.
  await registerModule(request, angularModule.id);
  const userTaskId = await reportTaskOf(page, angularModule);
  await moveWithoutReload(page, `/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${angularModule.id}`);
  expect(askedForOneModule).toEqual([`/gui/api/v1/workflow-module/${angularModule.id}`]);
  expect(errors).toEqual([]);
});

test('EXT-021 an unknown uiUriType is shown and cannot be opened', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const businessId = `B-${Math.random().toString(36).slice(2, 10)}`;
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    businessId,
    title: { en: 'Task of another cockpit' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
    uiUriType: 'MODULE_FEDERATION',
  });

  await page.goto('/tasks');
  const row = page.locator('table[aria-label="All tasks"] tbody tr').filter({ hasText: businessId });
  await expect(row).toContainText('Task of another cockpit');
  await expect(row).toContainText('This task cannot be opened here.');
  await expect(row.getByRole('link', { name: 'Task of another cockpit' })).toHaveCount(0);

  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByText('This task cannot be opened here.')).toBeVisible();
  await expect(page.getByTestId('task-form')).toHaveCount(0);
  expect(asked).not.toContain(fileOfEntry(reactModule, 'UserTaskForm'));
  expect(errors).toEqual([]);
});

test('EXT-026 an ES_MODULES row loads through the loader', async ({ page }) => {
  const errors = errorsOf(page);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  // The type decides, never the form of the address: a path, the root of the module and a whole address.
  for (const uiUriPath of ['/bc-manifest.json', '/', 'https://loan-approval.example.com/bc-manifest.json']) {
    const userTaskId = await reportUserTask(page.request, {
      workflowModuleId: reactModule.id,
      candidateGroups: ['CUSTOMER_SERVICE'],
      title: { en: `Task at ${uiUriPath}` },
      bpmnProcessId: reactModule.process,
      taskDefinition: reactModule.task,
      uiUriPath,
      uiUriType: 'ES_MODULES',
    });
    await page.goto(`/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-title')).toHaveText(`Task at ${uiUriPath}`);
  }
  // Every part came from /wm/<id>/ of the cockpit, nothing from the whole address.
  expect(asked.filter((url) => url.includes('loan-approval.example.com'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('EXT-027 the entry names have no ./ in front', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // A manifest in the form of module federation names its entries with ./ in front. The cockpit
  // looks the entries up by their plain names, so it finds none of them and loads nothing.
  const manifest = JSON.parse(await (await page.request.get(`/wm/${vueModule.id}/bc-manifest.json`)).text());
  const entriesWithDotSlash = Object.fromEntries(Object.entries(manifest.entries).map(([name, file]) => [`./${name}`, file]));
  await page.route(`**/wm/${vueModule.id}/bc-manifest.json`, (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...manifest, entries: entriesWithDotSlash }) }),
  );

  await openTaskOf(page, reactModule);
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(2);
  expect(asked).toContain(fileOfEntry(reactModule, 'UserTaskForm'));
  expect(asked).not.toContain(fileOfEntry(vueModule, 'Header'));
  expect(errors).toEqual([]);
});

test('EXT-029 a page shows a Vue and an Angular part side by side', async ({ page }) => {
  const errors = errorsOf(page);
  await openTaskOf(page, vueModule);
  // The React cockpit shows the form of the Vue module and the button of the Angular module.
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'New rental' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Order a taxi' })).toBeVisible();
  await expect(page.getByTestId('task-form').getByTestId('task-title')).toBeVisible();
  expect(errors).toEqual([]);
});

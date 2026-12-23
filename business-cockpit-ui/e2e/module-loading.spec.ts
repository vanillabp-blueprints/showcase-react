// The cockpit loads the parts of the workflow modules into its own pages: the forms of the user
// tasks and the buttons of the header. The three test modules of e2e/modules, in React, Vue and
// Angular, are registered with the simulator, which serves their built files below /wm/<id>/.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page, Request } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { angularModule, fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, reportWorkflow, suspendUserTask } from './fixtures/reports.ts';
import { definitionsOf, serveABuildOfTheReactModule, userTaskFormAnsweringBy } from './fixtures/builds.ts';

const extraModuleIds = ['plain-test-module', `${reactModule.id}-extra`, 'ReactTestModule'];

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
 * Collects every console error and every uncaught error of the page. A setting nobody wrote and a
 * module nobody registered answer 404, and Chromium logs that answer as an error. It is the normal
 * answer, so it is left out.
 */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Collects every console warning of the page. */
function warningsOf(page: Page) {
  const warnings: string[] = [];
  page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
  return warnings;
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

/** Reports a user task of the module. A test that moves between tasks gives each a title of its own. */
async function reportTaskOf(page: Page, module: TestModule, title = `Task of ${module.id}`) {
  return reportUserTask(page.request, {
    workflowModuleId: module.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: title },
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

/**
 * Opens the list of all tasks in the main window. Only the header of the main window shows the
 * buttons of the modules; the header of a task tab has none (`CUST-004`).
 */
async function openTheMainWindow(page: Page) {
  await page.goto('/tasks');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All tasks');
}

/** The web component of the module in the first area of the task page. */
const firstPartOf = (page: Page) => page.locator('[data-testid="task-form"] section[data-bc-area] > :not([data-bc-barrier])').first();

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
  // The task tab has no menu; its red button back to the list is a button of the cockpit as well.
  const cockpitButton = page.getByRole('button', { name: 'Back to the list' });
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
  await openTheMainWindow(page);

  // The header shows the buttons of all three modules the user may see.
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  for (const module of testModules) {
    expect(asked).toContain(fileOfEntry(module, 'Header'));
  }
  // The page of a user task asks only the module of the task.
  await openTaskOf(page, reactModule);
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
  await openTheMainWindow(page);
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await openTaskOf(page, reactModule);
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
  // Rows of a module that earlier tests left behind would make the host ask for that module too.
  await forgetAllUserTasksAndCases(request);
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

  await openTheMainWindow(page);
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(2);
  await openTaskOf(page, reactModule);
  expect(asked).toContain(fileOfEntry(reactModule, 'UserTaskForm'));
  expect(asked).not.toContain(fileOfEntry(vueModule, 'Header'));
  expect(errors).toEqual([]);
});

test('EXT-029 a page shows a Vue and an Angular part side by side', async ({ page }) => {
  const errors = errorsOf(page);
  // The React cockpit shows the button of the Vue module next to the button of the Angular module.
  await openTheMainWindow(page);
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'New rental' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Order a taxi' })).toBeVisible();
  // And it shows the form of the Vue module on the page of its task.
  await openTaskOf(page, vueModule);
  await expect(page.getByTestId('task-form').getByTestId('task-title')).toBeVisible();
  expect(errors).toEqual([]);
});

// The marks a framework leaves in a built file, also in a minified one. bc-check-entries of the
// module kit looks for the same.
const marksOfAFramework = ['@license React', 'react.transitional.element', '__vue_app__', '__v_isRef', '@license Angular', 'ɵɵdefineComponent', '__zone_symbol__'];

/** The files below /wm/ the browser fetched, as its resource timing shows them. */
function moduleFilesFetched(page: Page) {
  return page.evaluate(() =>
    performance.getEntriesByType('resource').map((entry) => new URL(entry.name).pathname).filter((path) => path.startsWith('/wm/')),
  );
}

/** A task of the module that its user task form does not know, so only the data entry is asked. */
function reportTaskOfNobody(page: Page, module: TestModule) {
  return reportUserTask(page.request, {
    workflowModuleId: module.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: `Unknown task of ${module.id}` },
    bpmnProcessId: 'NoProcessOfThisModule',
    taskDefinition: 'none',
  });
}

test('EXT-031 no page loads zone.js and Angular works without it', async ({ page }) => {
  const errors = errorsOf(page);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  // The Angular form drew the title it got as a property, so its change detection runs zoneless.
  await openTaskOf(page, angularModule);
  // The button of the Angular module in the header of the main window works without zone.js as well.
  await openTheMainWindow(page);
  await expect(page.locator('header').getByRole('button', { name: 'Order a taxi' })).toBeVisible();
  expect(asked.filter((url) => /zone/i.test(url))).toEqual([]);
  expect(await page.evaluate(() => 'Zone' in window)).toBe(false);
  expect(errors).toEqual([]);
});

test('EXT-033 a retry reads the manifest again, then offers a reload', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const dataEntry = fileOfEntry(reactModule, 'UserTaskForm');
  await page.route(`**${dataEntry}`, (route) => route.abort());
  const userTaskId = await reportTaskOf(page, reactModule);
  await page.goto(`/tasks/${userTaskId}`);

  const note = page.getByTestId('task-form-status');
  await expect(note).toContainText('could not be loaded');
  const manifest = `/wm/${reactModule.id}/bc-manifest.json`;
  expect(asked.filter((path) => path === manifest)).toHaveLength(1);
  await note.getByRole('button', { name: 'Try again' }).click();

  // The retry reads the manifest again and asks for the file again. It fails again, so the page
  // offers to reload.
  await expect(note.getByRole('button', { name: 'Reload the page' })).toBeVisible();
  expect(asked.filter((path) => path === manifest)).toHaveLength(2);
  expect(asked.filter((path) => path === dataEntry)).toHaveLength(2);

  // The server is back, and a reload shows the form.
  await page.unroute(`**${dataEntry}`);
  await note.getByRole('button', { name: 'Reload the page' }).click();
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  // The aborted requests are logged by the browser, and the host logs why the part failed.
  expect(errors.filter((error) => !error.includes(dataEntry) && !error.includes('could not be shown'))).toEqual([]);
});

test('EXT-034 data entries fetch no file of a framework', async ({ page }) => {
  const errors = errorsOf(page);
  // The buttons of the header are visual entries. They never answer here, so the main window
  // fetches the data entries Header of every module, and the page of a task the data entry
  // UserTaskForm of its module, and nothing else.
  for (const module of testModules) {
    await page.route(`**${fileOfEntry(module, 'HeaderButton')}`, () => undefined);
  }
  const expectNoFrameworkIn = async (fetched: string[]) => {
    for (const path of fetched.filter((path) => path.endsWith('.js'))) {
      const code = await (await page.request.get(path)).text();
      for (const mark of marksOfAFramework) expect(code, `${path} holds ${mark}`).not.toContain(mark);
    }
  };
  // The list loads so many files of the dev server that the resource timing of the browser drops
  // some, so the main window counts the requests instead.
  const askedByTheMainWindow = moduleFilesAskedFor(page);
  await openTheMainWindow(page);
  await expect(page.locator('header').getByLabel('Loading the part of the module')).toHaveCount(testModules.length);
  for (const each of testModules) expect(askedByTheMainWindow).toContain(fileOfEntry(each, 'Header'));
  await expectNoFrameworkIn(askedByTheMainWindow);
  for (const module of testModules) {
    await page.goto(`/tasks/${await reportTaskOfNobody(page, module)}`);
    await expect(page.getByText(`The module ${module.id} has no form for this task.`)).toBeVisible();
    const fetched = await moduleFilesFetched(page);
    expect(fetched).toContain(fileOfEntry(module, 'UserTaskForm'));
    await expectNoFrameworkIn(fetched);
  }
  expect(errors).toEqual([]);
});

test('EXT-035 a visual entry loads only when it is shown', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // The row must be on the first page of the list, so the list starts empty.
  await forgetAllUserTasksAndCases(page.request);
  const businessId = `B-${Math.random().toString(36).slice(2, 10)}`;
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    businessId,
    title: { en: 'Assess the risk' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  const visualEntriesOfForms = [fileOfEntry(reactModule, 'AssessRiskForm'), fileOfEntry(vueModule, 'CheckLicenceForm'), fileOfEntry(angularModule, 'ConfirmRideForm')];
  const visualEntriesOfCases = [fileOfEntry(reactModule, 'LoanPage'), fileOfEntry(vueModule, 'RentalPage'), fileOfEntry(angularModule, 'RidePage')];

  // The list loads no form, also not when the mouse rests on a row or a row gets the focus.
  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  const title = page.locator('table[aria-label="All tasks"] tbody tr').filter({ hasText: businessId }).getByRole('link', { name: 'Assess the risk' });
  await title.hover();
  await title.focus();
  await page.waitForTimeout(500);
  for (const file of [...visualEntriesOfForms, ...visualEntriesOfCases]) expect(asked).not.toContain(file);

  // The page of the task loads its own form, and no form of another kind and no page of a case.
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText('Assess the risk');
  expect(asked).toContain(visualEntriesOfForms[0]);
  for (const file of [...visualEntriesOfForms.slice(1), ...visualEntriesOfCases]) expect(asked).not.toContain(file);
  expect(errors).toEqual([]);
});

/** Serves a visual entry of the react module in place of the built one. */
function replaceTheFormOfTheReactModule(page: Page, code: string) {
  return page.route(`**${fileOfEntry(reactModule, 'AssessRiskForm')}`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
}

test('EXT-036 the loader waits for each web component with a limit', async ({ page }) => {
  test.setTimeout(40_000);
  const errors = errorsOf(page);
  // A visual entry that defines nothing.
  await replaceTheFormOfTheReactModule(page, 'export {};');
  const userTaskId = await reportTaskOf(page, reactModule);
  await page.goto(`/tasks/${userTaskId}`);
  const note = page.getByTestId('task-form-status');
  await expect(note.getByRole('progressbar', { name: 'Loading the part of the module' })).toBeVisible();
  // The limit is 10 seconds.
  await expect(note).toContainText(`The module ${reactModule.id} did not define the web component`, { timeout: 15_000 });
  await expect(note).toContainText('of the entry AssessRiskForm in time');
  const element = (await note.textContent())!.match(/web component (\S+) of the entry/)![1];
  expect(element.startsWith(`${reactModule.id}-`)).toBe(true);
  expect(errors.some((error) => error.includes(reactModule.id) && error.includes('AssessRiskForm') && error.includes(element))).toBe(true);
});

test('EXT-037 ask, load and draw have their own state and error', async ({ page }) => {
  const errors = errorsOf(page);
  const note = page.getByTestId('task-form-status');

  // Each file is held back until the test lets it through. The page may show a state before the
  // browser asks for the file, for example while the manifest comes through a running cockpit. So
  // the test lets a file through only once the browser has asked for it.
  const holdBack = async (file: string) => {
    let askedFor = () => {};
    const wasAskedFor = new Promise<void>((resolve) => (askedFor = resolve));
    let letThrough = () => {};
    const mayGoThrough = new Promise<void>((resolve) => (letThrough = resolve));
    await page.route(`**${file}`, async (route) => {
      askedFor();
      await mayGoThrough;
      await route.continue();
    });
    return async () => {
      await wasAskedFor;
      letThrough();
    };
  };
  // Ask: while the data entry loads, the page says so.
  const answerTheDataEntry = await holdBack(fileOfEntry(reactModule, 'UserTaskForm'));
  // Load: while the visual entry loads, the page says so as well.
  const answerTheVisualEntry = await holdBack(fileOfEntry(reactModule, 'AssessRiskForm'));
  await page.goto(`/tasks/${await reportTaskOf(page, reactModule)}`);
  await expect(note.getByRole('progressbar', { name: 'Asking the module what it shows here' })).toBeVisible();
  await answerTheDataEntry();
  await expect(note.getByRole('progressbar', { name: 'Loading the part of the module' })).toBeVisible();
  await answerTheVisualEntry();
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  await expect(note).toHaveCount(0);
  await page.unrouteAll();

  // Not mine: the function answers undefined. That is no error.
  await page.goto(`/tasks/${await reportTaskOfNobody(page, reactModule)}`);
  await expect(page.getByText(`The module ${reactModule.id} has no form for this task.`)).toBeVisible();
  await expect(note.getByRole('button')).toHaveCount(0);

  // Load: the visual entry fails to load. A note offers to try again.
  await page.route(`**${fileOfEntry(reactModule, 'AssessRiskForm')}`, (route) => route.abort());
  await page.goto(`/tasks/${await reportTaskOf(page, reactModule)}`);
  await expect(note).toContainText(`The part of the module ${reactModule.id} could not be loaded.`);
  await expect(note.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.unrouteAll();

  // Draw: creating the element throws. The note names the module and the web component. The names
  // come from the data entry of the module, which is plain JavaScript.
  const namesOfTheForm = await page.evaluate(async (dataEntry) => {
    const { userTaskForm } = await import(dataEntry);
    return userTaskForm({ bpmnProcessId: 'LoanApproval', taskDefinition: 'assessRisk' }).element as Record<string, string>;
  }, fileOfEntry(reactModule, 'UserTaskForm'));
  const brokenDefinitions = Object.values(namesOfTheForm)
    .map((name) => `customElements.define(${JSON.stringify(name)}, class extends HTMLElement { constructor() { super(); throw new Error('broken'); } });`)
    .join('\n');
  await replaceTheFormOfTheReactModule(page, brokenDefinitions);
  await page.goto(`/tasks/${await reportTaskOf(page, reactModule)}`);
  await expect(note).toContainText(`The web component ${namesOfTheForm.body} of the module ${reactModule.id} could not be created.`);

  // The aborted request, the host's report of the failed parts and the error of the constructor.
  const expectedErrors = [fileOfEntry(reactModule, 'AssessRiskForm'), 'could not be shown', 'could not be created', 'broken'];
  expect(errors.filter((error) => !expectedErrors.some((text) => error.includes(text)))).toEqual([]);
});

const prefixOfTheReactModule = reactModule.id;

/** Reports a user task of the react module with the given task definition. */
function reportTaskOfTheReactModule(page: Page, taskDefinition: string) {
  return reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: `Task ${taskDefinition}` },
    bpmnProcessId: reactModule.process,
    taskDefinition,
  });
}

/** The areas the task page drew, and the web component in each, in the order of the page. */
function drawnAreasOf(page: Page) {
  return page.locator('[data-testid="task-form"] section[data-bc-area]').evaluateAll((sections) =>
    sections.map((section) => ({ area: (section as HTMLElement).dataset.bcArea, element: section.firstElementChild?.localName, areaProperty: (section.firstElementChild as { area?: string } | null)?.area })),
  );
}

test('EXT-041 unknown entries and areas are ignored and all is drawn', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const name = (part: string) => `${prefixOfTheReactModule}-b1-${part}`;
  const element = { all: name('all'), body: name('body'), sidebar: name('sidebar') };
  await serveABuildOfTheReactModule(
    page,
    {
      UserTaskForm: userTaskFormAnsweringBy({
        // A known area and an unknown one: the laid-out form with the known area only.
        bodyAndSidebar: { entry: 'Form', element },
        // No area this cockpit knows: the web component of all.
        allAndSidebar: { entry: 'Form', element: { all: element.all, sidebar: element.sidebar } },
        // Neither a known area nor all: the module has no form for this cockpit.
        sidebarOnly: { entry: 'Form', element: { sidebar: element.sidebar } },
      }),
      Form: definitionsOf(Object.values(element)),
      // An entry this cockpit does not know.
      SomethingNew: 'throw new Error("This file must never be loaded.");',
    },
    // A field this cockpit does not know.
    { comment: 'built by a newer kit' },
  );

  await page.goto(`/tasks/${await reportTaskOfTheReactModule(page, 'bodyAndSidebar')}`);
  await expect(page.getByTestId('task-form').getByText(element.body)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([{ area: 'body', element: element.body, areaProperty: 'body' }]);

  await page.goto(`/tasks/${await reportTaskOfTheReactModule(page, 'allAndSidebar')}`);
  await expect(page.getByTestId('task-form').getByText(element.all)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([{ area: 'all', element: element.all, areaProperty: 'all' }]);

  await page.goto(`/tasks/${await reportTaskOfTheReactModule(page, 'sidebarOnly')}`);
  await expect(page.getByText(`The module ${reactModule.id} has no form for this task.`)).toBeVisible();
  expect(await drawnAreasOf(page)).toEqual([]);

  expect(asked.filter((path) => path.includes('SomethingNew'))).toEqual([]);
  await expect(page.getByRole('alert').filter({ hasNotText: 'has no form for this task' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('EXT-043 hovering a row loads no file of a module', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // The row must be on the first page of the list, so the list starts empty.
  await forgetAllUserTasksAndCases(page.request);
  const userTaskId = await reportTaskOf(page, reactModule);

  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  const askedBefore = [...asked];
  const title = page.locator('table[aria-label="All tasks"] tbody tr').getByRole('link', { name: `Task of ${reactModule.id}` });
  await title.hover();
  await title.focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(1000);
  expect(asked).toEqual(askedBefore);

  // The page of the task loads the data entry and the visual entry of its form when it opens.
  await moveWithoutReload(page, `/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(`Task of ${reactModule.id}`);
  expect(asked.slice(askedBefore.length)).toEqual([fileOfEntry(reactModule, 'UserTaskForm'), fileOfEntry(reactModule, 'AssessRiskForm')]);
  expect(errors).toEqual([]);
});

test('EXT-044 a web component name without the module prefix is refused', async ({ page, request }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // A second module whose prefix is longer than the one of the react module and starts with it.
  const longerModuleId = `${reactModule.id}-extra`;
  await registerModule(request, longerModuleId);
  await page.route(`**/wm/${longerModuleId}/bc-manifest.json`, (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ manifestVersion: 1, entries: {} }) }),
  );
  const wrongNames = {
    noPrefix: 'another-module--form',
    noValidName: `${prefixOfTheReactModule}-Form`,
    reservedName: 'font-face',
    prefixOfAnother: `${longerModuleId}-form`,
  };
  await serveABuildOfTheReactModule(page, {
    UserTaskForm: userTaskFormAnsweringBy(Object.fromEntries(Object.entries(wrongNames).map(([task, element]) => [task, { entry: 'Form', element }]))),
    Form: 'throw new Error("This file must never be loaded.");',
  });

  for (const [task, name] of Object.entries(wrongNames)) {
    await page.goto(`/tasks/${await reportTaskOfTheReactModule(page, task)}`);
    await expect(page.getByTestId('task-form-status')).toHaveText(
      `The module ${reactModule.id} names the web component ${name}. Its name must start with ${prefixOfTheReactModule}- and with no prefix of another module.`,
    );
    const consoleError = errors.find((error) => error.includes(`'${name}'`));
    expect(consoleError, `the console names the module, the name and the prefix for ${name}`).toContain(`module ${reactModule.id}`);
    expect(consoleError).toContain(`'${prefixOfTheReactModule}-'`);
    await expect(page.getByTestId('task-form').locator('section[data-bc-area]')).toHaveCount(0);
  }
  expect(asked.filter((path) => path.endsWith('/Form-own.js'))).toEqual([]);
  // Besides the host's error for each name, the page logs that the part could not be shown.
  expect(errors.filter((error) => !Object.values(wrongNames).some((name) => error.includes(`'${name}'`)) && !error.includes('could not be shown'))).toEqual([]);
  await forgetModule(request, longerModuleId);
});

test('EXT-045 each module entry loads once per build', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const buttons = Array.from({ length: 10 }, (_, index) => `${prefixOfTheReactModule}-b1-button-${index + 1}`);
  const form = `${prefixOfTheReactModule}-b1-form`;
  await serveABuildOfTheReactModule(page, {
    // Ten buttons of one visual entry, asked for at the same time.
    Header: `export const header = () => ${JSON.stringify(buttons.map((element) => ({ entry: 'Buttons', element })))};`,
    Buttons: definitionsOf(buttons),
    UserTaskForm: userTaskFormAnsweringBy({ first: { entry: 'Form', element: form } }),
    Form: definitionsOf([form]),
  });
  // The file of the buttons comes late, so all ten wait for it at the same time.
  await page.route(`**/wm/${reactModule.id}/Buttons-own.js`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fallback();
  });
  const userTaskIds = [await reportTaskOfTheReactModule(page, 'first'), await reportTaskOfTheReactModule(page, 'first')];

  await page.goto('/tasks');
  for (const button of buttons) await expect(page.locator('header').getByText(button, { exact: true })).toBeVisible();
  for (const userTaskId of [...userTaskIds, ...userTaskIds]) {
    await moveWithoutReload(page, `/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-form').getByText(`${form} for ${userTaskId}`, { exact: true })).toBeVisible();
  }
  const filesOfTheReactModule = asked.filter((path) => path.startsWith(`/wm/${reactModule.id}/`));
  expect(filesOfTheReactModule.sort()).toEqual(
    ['bc-manifest.json', 'Buttons-own.js', 'Form-own.js', 'Header-own.js', 'UserTaskForm-own.js'].map((file) => `/wm/${reactModule.id}/${file}`).sort(),
  );
  expect(errors).toEqual([]);
});

test('EXT-046 a defined part is drawn without import and without waiting', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // Counts the waits of the host for a web component, and notes every loading state of a load.
  await page.addInitScript(() => {
    const record = { waitedFor: [] as string[], loadingStates: 0 };
    (window as unknown as { record: typeof record }).record = record;
    const whenDefined = customElements.whenDefined.bind(customElements);
    customElements.whenDefined = (name: string) => {
      record.waitedFor.push(name);
      return whenDefined(name);
    };
    new MutationObserver(() => {
      if (document.querySelector('[aria-label="Loading the part of the module"]')) record.loadingStates += 1;
    }).observe(document, { childList: true, subtree: true });
  });
  const recordOf = () => page.evaluate(() => structuredClone((window as unknown as { record: { waitedFor: string[]; loadingStates: number } }).record));
  const userTaskIds = [await reportTaskOf(page, reactModule, 'First task'), await reportTaskOf(page, reactModule, 'Second task')];

  await page.goto(`/tasks/${userTaskIds[0]}`);
  await expect(page.getByTestId('task-title')).toHaveText('First task');
  const afterTheFirstTask = await recordOf();
  expect(afterTheFirstTask.waitedFor.length).toBeGreaterThan(0);
  expect(afterTheFirstTask.loadingStates).toBeGreaterThan(0);

  // The second task of the same kind: every web component is defined, so nothing waits and no
  // loading state of the load step shows.
  await moveWithoutReload(page, `/tasks/${userTaskIds[1]}`);
  await expect(page.getByTestId('task-form').getByTestId('task-title')).toHaveText('Second task');
  expect(await recordOf()).toEqual(afterTheFirstTask);
  expect(asked.filter((path) => path === fileOfEntry(reactModule, 'AssessRiskForm'))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('EXT-047 parts load from the manifest read with no-cache', async ({ page }) => {
  const errors = errorsOf(page);
  const manifestPath = `/wm/${reactModule.id}/bc-manifest.json`;
  const manifestReads: Request[] = [];
  page.on('request', (request) => new URL(request.url()).pathname === manifestPath && manifestReads.push(request));
  const asked = moduleFilesAskedFor(page);
  // The time of the page is in the hand of the test, so it can let a minute pass.
  await page.clock.install();
  const userTaskIds = await Promise.all(Array.from({ length: 5 }, (_, index) => reportTaskOf(page, reactModule, `Task ${index}`)));
  const openTask = async (index: number) => {
    await moveWithoutReload(page, `/tasks/${userTaskIds[index]}`);
    await expect(page.getByTestId('task-form').getByTestId('task-title')).toHaveText(`Task ${index}`);
  };

  // The manifest is read when the module is first needed, with no-cache, and the parts come from
  // the files it names.
  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  expect(manifestReads).toHaveLength(1);
  // Chromium asks with this header for a fetch with cache: 'no-cache'.
  expect((await manifestReads[0].allHeaders())['cache-control']).toBe('max-age=0');
  await openTask(0);
  expect(asked).toContain(fileOfEntry(reactModule, 'UserTaskForm'));
  expect(asked).toContain(fileOfEntry(reactModule, 'AssessRiskForm'));

  // Within the minute it is not read again.
  await page.clock.fastForward('00:50');
  await openTask(1);
  expect(manifestReads).toHaveLength(1);

  // After the minute it is read again before the next part. That read fails, and the loader goes on
  // with the manifest it has.
  await page.clock.fastForward('00:11');
  await page.route(`**${manifestPath}`, (route) => route.abort());
  await openTask(2);
  expect(manifestReads).toHaveLength(2);

  // The next ask tries again, and this time the read works.
  await page.unroute(`**${manifestPath}`);
  await openTask(3);
  expect(manifestReads).toHaveLength(3);
  expect((await manifestReads[2].allHeaders())['cache-control']).toBe('max-age=0');
  await openTask(4);
  expect(manifestReads).toHaveLength(3);
  // The aborted read is logged by the browser.
  expect(errors.filter((error) => !error.includes(manifestPath))).toEqual([]);
});

/** A build of the react module with a header button and a form, whose names carry the build. */
function aBuildOfTheReactModule(build: string, buildTimestamp: string) {
  const button = `${prefixOfTheReactModule}-${build}-new-loan`;
  const form = `${prefixOfTheReactModule}-${build}-form`;
  const codeOfEntries = {
    Header: `export const header = () => [{ entry: 'Button', element: '${button}' }];`,
    Button: definitionsOf([button]),
    UserTaskForm: userTaskFormAnsweringBy({ [reactModule.task]: { entry: 'Form', element: form } }),
    Form: definitionsOf([form]),
  };
  return { button, form, serve: (page: Page) => serveABuildOfTheReactModule(page, codeOfEntries, { buildVersion: '1.0.0-SNAPSHOT', buildTimestamp }, build) };
}

test('EXT-048 a new build is used for the next part without a reload', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  await page.clock.install();
  const firstBuild = aBuildOfTheReactModule('b1', '2026-12-01T10:00:00Z');
  const secondBuild = aBuildOfTheReactModule('b2', '2026-12-02T10:00:00Z');
  const [taskA, taskB] = [await reportTaskOf(page, reactModule, 'Task A'), await reportTaskOf(page, reactModule, 'Task B')];
  const header = page.locator('header');
  const form = page.getByTestId('task-form');
  await firstBuild.serve(page);

  await page.goto('/tasks');
  await expect(header.getByText(firstBuild.button, { exact: true })).toBeVisible();
  await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));
  await moveWithoutReload(page, `/tasks/${taskA}`);
  await expect(form.getByText(`${firstBuild.form} for ${taskA}`, { exact: true })).toBeVisible();
  await form.locator(firstBuild.form).evaluate((element) => ((element as unknown as { mark: string }).mark = 'drawn before the new build'));

  // The module is deployed again. The form on the page stays as it is until its page is left.
  await secondBuild.serve(page);
  await page.clock.fastForward('01:01');
  await page.waitForTimeout(500);
  expect(await form.locator(firstBuild.form).evaluate((element) => (element as unknown as { mark: string }).mark)).toBe('drawn before the new build');

  // The next part comes from the new build.
  await moveWithoutReload(page, `/tasks/${taskB}`);
  await expect(form.getByText(`${secondBuild.form} for ${taskB}`, { exact: true })).toBeVisible();
  // Back in the list, the header of the main window asks its data entry again.
  await moveWithoutReload(page, '/tasks');
  await expect(header.getByText(secondBuild.button, { exact: true })).toBeVisible();
  await expect(header.getByText(firstBuild.button, { exact: true })).toHaveCount(0);
  await moveWithoutReload(page, `/tasks/${taskA}`);
  await expect(form.getByText(`${secondBuild.form} for ${taskA}`, { exact: true })).toBeVisible();

  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  const filesOfTheSecondBuild = asked.filter((path) => path.endsWith('-b2.js')).sort();
  expect(filesOfTheSecondBuild).toEqual(['Button', 'Form', 'Header', 'UserTaskForm'].map((entry) => `/wm/${reactModule.id}/${entry}-b2.js`));
  expect(errors).toEqual([]);
});

test('EXT-049 a new build with an old name shows a note', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  await page.clock.install();
  // The module writes its names by hand, without the build id.
  const nameWithoutBuild = `${prefixOfTheReactModule}-assess-risk-form`;
  const newName = `${prefixOfTheReactModule}-check-income-form`;
  await serveABuildOfTheReactModule(
    page,
    { UserTaskForm: userTaskFormAnsweringBy({ [reactModule.task]: { entry: 'Form', element: nameWithoutBuild } }), Form: definitionsOf([nameWithoutBuild], ' of build 1') },
    { buildTimestamp: '2026-12-01T10:00:00Z' },
    'b1',
  );
  const [taskA, taskB] = [await reportTaskOf(page, reactModule, 'Task A'), await reportTaskOf(page, reactModule, 'Task B')];
  const taskC = await reportTaskOfTheReactModule(page, 'checkIncome');
  const form = page.getByTestId('task-form');
  const note = page.getByTestId('task-form-status');

  await page.goto(`/tasks/${taskA}`);
  await expect(form.getByText(`${nameWithoutBuild} of build 1 for ${taskA}`, { exact: true })).toBeVisible();

  // The new build answers with the name its earlier build defined in this page.
  await serveABuildOfTheReactModule(
    page,
    {
      UserTaskForm: userTaskFormAnsweringBy({ [reactModule.task]: { entry: 'Form', element: nameWithoutBuild }, checkIncome: { entry: 'IncomeForm', element: newName } }),
      Form: definitionsOf([nameWithoutBuild], ' of build 2'),
      IncomeForm: definitionsOf([newName], ' of build 2'),
    },
    { buildTimestamp: '2026-12-02T10:00:00Z' },
    'b2',
  );
  await page.clock.fastForward('01:01');
  await moveWithoutReload(page, `/tasks/${taskB}`);
  await expect(note).toHaveText(`The module ${reactModule.id} was updated. Reload the page to see the new version.Reload the page`);
  await expect(form.locator('section[data-bc-area]')).toHaveCount(0);
  expect(asked).not.toContain(`/wm/${reactModule.id}/Form-b2.js`);
  const consoleError = errors.find((error) => error.includes('was updated'));
  expect(consoleError).toContain(reactModule.id);
  expect(consoleError).toContain(nameWithoutBuild);

  // A name the earlier build never defined in this page loads as usual.
  await moveWithoutReload(page, `/tasks/${taskC}`);
  await expect(form.getByText(`${newName} of build 2 for ${taskC}`, { exact: true })).toBeVisible();

  // The reload shows the new build.
  await moveWithoutReload(page, `/tasks/${taskB}`);
  await note.getByRole('button', { name: 'Reload the page' }).click();
  await expect(form.getByText(`${nameWithoutBuild} of build 2 for ${taskB}`, { exact: true })).toBeVisible();
  expect(errors.filter((error) => !error.includes('was updated') && !error.includes('could not be shown'))).toEqual([]);
});

test('EXT-050 a bad manifest is refused with a note', async ({ page }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  const form = `${prefixOfTheReactModule}-b1-form`;
  const filesOfTheModule = /\/wm\/react-test-module\/(UserTaskForm|Form)\.js([?#].*)?$/;
  await page.route(filesOfTheModule, (route) => {
    const isTheDataEntry = new URL(route.request().url()).pathname.endsWith('/UserTaskForm.js');
    return route.fulfill({
      contentType: 'text/javascript',
      body: isTheDataEntry ? userTaskFormAnsweringBy({ [reactModule.task]: { entry: 'Form', element: form } }) : definitionsOf([form]),
    });
  });
  const serveTheManifest = (manifest: Record<string, unknown>) =>
    page.route(`**/wm/${reactModule.id}/bc-manifest.json`, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(manifest) }));
  const validEntries = { UserTaskForm: 'UserTaskForm.js', Form: 'Form.js' };
  const badManifests = [
    { manifestVersion: 2, entries: validEntries },
    { manifestVersion: 1, entries: { ...validEntries, Form: 'https://other.example.com/Form.js' } },
    { manifestVersion: 1, entries: { ...validEntries, Form: '//other.example.com/Form.js' } },
    { manifestVersion: 1, entries: { ...validEntries, Form: '/Form.js' } },
    { manifestVersion: 1, entries: { ...validEntries, Form: 'entries/../../other-module/Form.js' } },
  ];

  for (const manifest of badManifests) {
    await serveTheManifest(manifest);
    const askedBefore = asked.length;
    await page.goto(`/tasks/${await reportTaskOf(page, reactModule)}`);
    await expect(page.getByTestId('task-form-status'), JSON.stringify(manifest)).toHaveText(`The module ${reactModule.id} has a manifest this cockpit cannot use.`);
    expect(asked.slice(askedBefore).filter((path) => path.startsWith(`/wm/${reactModule.id}/`))).toEqual([`/wm/${reactModule.id}/bc-manifest.json`]);
  }

  // A field the cockpit does not know is ignored, and ?v= or # at the end of a file is allowed.
  await serveTheManifest({ manifestVersion: 1, builtBy: 'a newer kit', entries: { UserTaskForm: 'UserTaskForm.js?v=b1', Form: 'Form.js#b1' } });
  const userTaskId = await reportTaskOf(page, reactModule);
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-form').getByText(`${form} for ${userTaskId}`, { exact: true })).toBeVisible();
  await expect(page.getByTestId('task-form-status')).toHaveCount(0);
  // The page logs each part that could not be shown, with the reason of the manifest.
  expect(errors.filter((error) => !error.includes('could not be shown'))).toEqual([]);
});

test('EXT-051 each manifest is read on its own and a 404 means no parts', async ({ page, request }) => {
  const errors = errorsOf(page);
  const asked = moduleFilesAskedFor(page);
  // The Vue module does not answer at all, and a fourth module has no manifest.
  await page.route(`**/wm/${vueModule.id}/bc-manifest.json`, () => undefined);
  await registerModule(request, 'plain-test-module');
  const plainTask = await reportUserTask(page.request, {
    workflowModuleId: 'plain-test-module',
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: 'Task of the plain module' },
    bpmnProcessId: 'Plain',
    taskDefinition: 'check',
  });
  const reactTask = await reportTaskOf(page, reactModule);

  await page.goto('/tasks');
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Order a taxi' })).toBeVisible();
  await expect(header.getByTestId('header-button')).toHaveCount(2);
  for (const userTaskId of [plainTask, reactTask, plainTask]) {
    await moveWithoutReload(page, `/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-title').or(page.getByText('The module plain-test-module has no form for this task.'))).toBeVisible();
  }
  await expect(page.getByText('The module plain-test-module has no form for this task.')).toBeVisible();
  expect(asked.filter((path) => path === '/wm/plain-test-module/bc-manifest.json')).toHaveLength(1);
  expect(asked).toContain(fileOfEntry(reactModule, 'AssessRiskForm'));
  // Chromium logs the answer 404 of the manifest.
  expect(errors.filter((error) => !error.includes('404'))).toEqual([]);
});

test('EXT-052 a missing export shows nothing and names the module in the console', async ({ page }) => {
  const errors = errorsOf(page);
  const warnings = warningsOf(page);
  await serveABuildOfTheReactModule(page, {
    Header: 'export const notTheHeader = () => [];',
    UserTaskForm: 'export const somethingElse = () => undefined;',
  });
  const userTaskId = await reportTaskOf(page, reactModule);

  await page.goto('/tasks');
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Order a taxi' })).toBeVisible();
  await expect(header.getByTestId('header-button')).toHaveCount(2);
  await expect(header.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => warnings.filter((warning) => warning.includes(`Module ${reactModule.id}`) && warning.includes('header'))).toHaveLength(1);

  await moveWithoutReload(page, `/tasks/${userTaskId}`);
  await expect(page.getByText(`The module ${reactModule.id} has no form for this task.`)).toBeVisible();
  await expect(page.getByTestId('task-form').locator('section[data-bc-area]')).toHaveCount(0);
  await expect.poll(() => warnings.filter((warning) => warning.includes(`Module ${reactModule.id}`) && warning.includes('userTaskForm'))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('EXT-053 two modules with one prefix give a warning', async ({ page, request }) => {
  const errors = errorsOf(page);
  const warnings = warningsOf(page);
  await registerModule(request, 'ReactTestModule');
  await page.route('**/wm/ReactTestModule/bc-manifest.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ manifestVersion: 1, entries: {} }) }),
  );
  await page.goto('/tasks');
  await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
  const aboutThePrefix = warnings.filter((warning) => warning.includes(`'${prefixOfTheReactModule}'`));
  expect(aboutThePrefix).toHaveLength(1);
  expect(aboutThePrefix[0]).toContain(reactModule.id);
  expect(aboutThePrefix[0]).toContain('ReactTestModule');
  expect(warnings.filter((warning) => warning.includes('the same prefix'))).toEqual(aboutThePrefix);
  expect(errors).toEqual([]);
});

test('EXT-054 sendTo without a target answers NO_TARGET', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await openTaskOf(page, reactModule);
  const toNowhere = await sendRequest(page, 'page.sendTo', { target: 'nowhere', message: { complete: true } });
  expect(toNowhere.answers).toEqual([expect.objectContaining({ requestId: toNowhere.requestId, ok: false, error: expect.objectContaining({ code: 'NO_TARGET' }) })]);

  // A request that does not get through, here because the network drops the claim, is FAILED.
  await page.route(`**/usertask/${userTaskId}/claim*`, (route) => route.abort('internetdisconnected'));
  const lost = await sendRequest(page, 'userTask.claim', { userTaskId });
  expect(lost.answers).toEqual([expect.objectContaining({ requestId: lost.requestId, ok: false, error: expect.objectContaining({ code: 'FAILED' }) })]);
  // Chromium logs the dropped request itself.
  expect(errors.filter((error) => !error.includes('ERR_INTERNET_DISCONNECTED'))).toEqual([]);
});

/** Reports a user task of the React test module in a case of its own, and opens its page. */
// The user holds the task, so no barrier of the claim lies over the form and the test can click in it.
async function openTaskInACase(page: Page, title: string) {
  // A running cockpit answers the user tasks of a case only when the case was reported as well.
  const workflowId = await reportWorkflow(page.request, {
    workflowModuleId: reactModule.id,
    accessibleToGroups: ['CUSTOMER_SERVICE'],
    title: { en: `Case of ${title}` },
    bpmnProcessId: reactModule.process,
  });
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    workflowId,
    assignee: moduleTester,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: title },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(title);
  return { userTaskId, workflowId };
}

/** Sends a request and expects exactly one answer, which says ok. Gives back its result. */
async function answeredWithOk(page: Page, action: string, args: Record<string, unknown>) {
  const { requestId, answers } = await sendRequest(page, action, args);
  expect(answers, action).toEqual([expect.objectContaining({ requestId, ok: true })]);
  return answers[0].result;
}

const userTaskOnTheServer = async (page: Page, userTaskId: string) =>
  (await (await page.request.get(`/gui/api/v1/usertask/${userTaskId}`)).json()) as { assignee?: { id: string }; candidateUsers?: Array<{ id: string }> };
const assigneeOf = async (page: Page, userTaskId: string) => (await userTaskOnTheServer(page, userTaskId)).assignee?.id;
const candidatesOf = async (page: Page, userTaskId: string) => ((await userTaskOnTheServer(page, userTaskId)).candidateUsers ?? []).map(({ id }) => id);

test('EXT-055 the host answers every action of the minimum set', async ({ page, context }) => {
  const errors = errorsOf(page);
  const { userTaskId, workflowId } = await openTaskInACase(page, 'Minimum set');

  // The four claim and assign actions resolve once the server has accepted the change. Assigning
  // proposes the task to another user, who becomes a candidate.
  await answeredWithOk(page, 'userTask.claim', { userTaskId });
  expect(await assigneeOf(page, userTaskId)).toBe(moduleTester);
  await answeredWithOk(page, 'userTask.unclaim', { userTaskId });
  expect(await assigneeOf(page, userTaskId)).toBeUndefined();
  await answeredWithOk(page, 'userTask.assign', { userTaskId, userId: 'jane' });
  expect(await candidatesOf(page, userTaskId)).toEqual(['jane']);
  await answeredWithOk(page, 'userTask.unassign', { userTaskId, userId: 'jane' });
  expect(await candidatesOf(page, userTaskId)).toEqual([]);
  // The user gave the task back, so the barrier of the claim lies over the form again. The form takes
  // clicks below only after the user claimed it once more.
  await answeredWithOk(page, 'userTask.claim', { userTaskId });
  await expect(page.locator('[data-bc-barrier]')).toHaveCount(0);

  const userTasks = (await answeredWithOk(page, 'workflow.getUserTasks', { workflowId, activeOnly: true, limitListAccordingToCurrentUsersPermissions: true })) as Array<{ id: string }>;
  expect(userTasks.map(({ id }) => id)).toEqual([userTaskId]);

  const { subscriptionId } = (await answeredWithOk(page, 'page.subscribe', {})) as { subscriptionId: string };
  expect(subscriptionId).toEqual(expect.any(String));
  await answeredWithOk(page, 'page.unsubscribe', { subscriptionId });
  await answeredWithOk(page, 'page.sendTo', { target: 'actions', message: { complete: true } });
  await expect(page.getByTestId('approve')).toBeEnabled();

  await answeredWithOk(page, 'cockpit.showNotification', { level: 'warning', text: 'The rate changed.', sticky: true });
  await expect(page.locator('[data-module-notification="warning"]')).toHaveText('The rate changed.');
  await page.locator('[data-module-notification="warning"]').getByRole('button').click();
  await expect(page.locator('[data-module-notification]')).toHaveCount(0);

  // The form opens its dialog, the dialog closes with a result, and the form gets it.
  await page.getByTestId('second-opinion').click();
  await expect(page.getByTestId('module-dialog').getByTestId('question')).toHaveText('Is the risk of Minimum set fine?');
  await page.getByTestId('agree').click();
  await expect(page.getByTestId('module-dialog')).toHaveCount(0);
  await expect(page.getByTestId('opinion')).toHaveText('agreed');
  await expect(page.locator('[data-module-notification="success"]')).toHaveText('Your colleague agrees.');
  // A dialog the user closes with Escape closes with no result.
  await page.getByTestId('second-opinion').click();
  await expect(page.getByTestId('second-opinion-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('module-dialog')).toHaveCount(0);
  await expect(page.getByTestId('opinion')).toHaveText('none');

  // The moves to another screen come last, as each leaves the page of the task.
  const other = await reportTaskOf(page, reactModule, 'Another task');
  // A part opens a task as the title of a task does: in a tab of its own, and this tab stays.
  const [taskTab] = await Promise.all([context.waitForEvent('page'), answeredWithOk(page, 'userTask.open', { userTaskId: other })]);
  await expect(taskTab).toHaveURL(new RegExp(`/tasks/${other}$`));
  await expect(taskTab.getByTestId('task-title')).toHaveText('Another task');
  await taskTab.close();
  await expect(page.getByTestId('task-title')).toHaveText('Minimum set');
  await answeredWithOk(page, 'userTask.navigateToWorkflow', { userTaskId });
  await expect(page).toHaveURL(new RegExp(`/workflows/${workflowId}$`));
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText('Minimum set');
  await answeredWithOk(page, 'workflow.navigateToWorkflow', { workflowId: 'another-case' });
  await expect(page).toHaveURL(/\/workflows\/another-case$/);
  expect(errors).toEqual([]);
});

/** The names of the props the web component handed to its part, as the React test module shows them. */
const propsOf = (element: Locator) => element.evaluate((part) => (part as HTMLElement).dataset.props?.split(' '));
/** The properties the host set on the web component. */
const hostPropertiesOf = (element: Locator) =>
  element.evaluate((part) =>
    ['userTask', 'workflow', 'area', 'language', 'currentUser', 'workflowModule', 'data'].filter((name) => (part as unknown as Record<string, unknown>)[name] !== undefined),
  );
const functionsOfEveryPart = ['closeDialog', 'element', 'openDialog', 'receiveMessage', 'request', 'sendTo', 'showNotification'];

test('EXT-056 each area gets its properties', async ({ page }) => {
  const errors = errorsOf(page);
  await openTaskInACase(page, 'Properties');

  // An area of the page of a user task.
  const body = page.locator('[data-testid="task-form"] section[data-bc-area="body"] > :not([data-bc-barrier])');
  expect(await hostPropertiesOf(body)).toEqual(['userTask', 'area', 'language', 'currentUser']);
  expect(await propsOf(body)).toEqual([...functionsOfEveryPart, 'area', 'currentUser', 'language', 'userTask'].sort());
  expect(await body.evaluate((part) => (part as unknown as { area: string }).area)).toBe('body');

  // A dialog.
  await page.getByTestId('second-opinion').click();
  const dialog = page.locator('[data-testid="module-dialog"] section[data-bc-area] > :not([data-bc-barrier])');
  await expect(dialog).toBeAttached();
  expect(await hostPropertiesOf(dialog)).toEqual(['language', 'currentUser', 'workflowModule', 'data']);
  expect(await propsOf(dialog)).toEqual([...functionsOfEveryPart, 'currentUser', 'data', 'language', 'workflowModule'].sort());
  expect(await dialog.evaluate((part) => (part as unknown as { workflowModule: { id: string } }).workflowModule.id)).toBe(reactModule.id);
  await page.getByTestId('disagree').click();
  await expect(page.getByTestId('opinion')).toHaveText('disagreed');

  // Another visual part: the button of the header of the main window.
  await openTheMainWindow(page);
  const headerButton = page.locator('[data-testid="header-parts"] section > *', { has: page.getByText('New loan') });
  await expect(headerButton).toBeAttached();
  expect(await hostPropertiesOf(headerButton)).toEqual(['language', 'currentUser', 'workflowModule']);
  expect(await propsOf(headerButton)).toEqual([...functionsOfEveryPart, 'currentUser', 'language', 'workflowModule'].sort());
  expect(errors).toEqual([]);
});

/** The sources of the user interface, without the generated clients of the GUI API. */
function sourcesOfTheUserInterface(folder = 'packages/ui/src'): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sourcesOfTheUserInterface(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('EXT-057 the user interface never calls a module itself', async ({ page }) => {
  const errors = errorsOf(page);
  const requests: Array<{ method: string; url: URL }> = [];
  page.on('request', (request) => requests.push({ method: request.method(), url: new URL(request.url()) }));
  await openTaskInACase(page, 'Never the module');
  await page.getByTestId('complete').click();
  await expect(page.getByTestId('approve')).toBeEnabled();
  await page.goto('/tasks');
  await expect(page.locator(`[data-row-id]`).first()).toBeVisible();

  // Nothing went to the address the module registered with, and nothing completed a task or started a case.
  expect(requests.filter(({ url }) => url.host.endsWith('.test'))).toEqual([]);
  const toTheGuiApi = requests.filter(({ url }) => url.pathname.startsWith('/gui/api/') || url.pathname.startsWith('/official-api/'));
  expect(toTheGuiApi.length).toBeGreaterThan(0);
  expect(toTheGuiApi.filter(({ url }) => /complete|start/i.test(url.pathname))).toEqual([]);
  // Below /wm/ the user interface reads only the manifest and the files of the parts.
  const ofTheModules = requests.filter(({ url }) => url.pathname.startsWith('/wm/'));
  expect(ofTheModules.length).toBeGreaterThan(0);
  for (const { method, url } of ofTheModules) {
    expect(method, url.pathname).toBe('GET');
    expect(url.pathname).toMatch(/^\/wm\/[^/]+\/(bc-manifest\.json|[\w-]+\.js)$/);
  }
  // No code of the user interface names the path of the modules. Only the host knows it.
  const sourcesNamingTheModulePath = sourcesOfTheUserInterface().filter((path) => readFileSync(path, 'utf8').includes('/wm/'));
  expect(sourcesNamingTheModulePath).toEqual([]);
  expect(errors).toEqual([]);
});

test('EXT-059 the proxy keeps the cache headers', async ({ page }) => {
  const manifestPath = `/wm/${reactModule.id}/bc-manifest.json`;
  const first = await page.request.get(manifestPath, { headers: { 'Accept-Encoding': 'gzip' } });
  expect(first.status()).toBe(200);
  const headers = first.headers();
  expect(headers['cache-control']).toBe('no-cache');
  expect(headers.etag).toMatch(/^".+"$/);
  expect(Date.parse(headers['last-modified'])).not.toBeNaN();
  expect(headers['content-encoding']).toBe('gzip');
  expect(((await first.json()) as { manifestVersion: number }).manifestVersion).toBe(1);

  // A manifest that did not change comes back as 304, asked with its ETag or with its date.
  expect((await page.request.get(manifestPath, { headers: { 'If-None-Match': headers.etag } })).status()).toBe(304);
  expect((await page.request.get(manifestPath, { headers: { 'If-Modified-Since': headers['last-modified'] } })).status()).toBe(304);
  expect((await page.request.get(manifestPath, { headers: { 'If-None-Match': '"another-build"' } })).status()).toBe(200);

  // A file with the hash of its content in its name may stay in the cache for good.
  const entry = await page.request.get(fileOfEntry(reactModule, 'AssessRiskForm'), { headers: { 'Accept-Encoding': 'gzip' } });
  expect(entry.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(entry.headers()['content-encoding']).toBe('gzip');
});

test('EXT-061 a module request without the login gets 401', async ({ page, playwright }) => {
  const manifestPath = `/wm/${reactModule.id}/bc-manifest.json`;
  const withoutLogin = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
  // A program gets 401, and so does a browser that asks for a page: never the login, which import() cannot follow.
  expect((await withoutLogin.get(manifestPath)).status()).toBe(401);
  expect((await withoutLogin.get(manifestPath, { headers: { Accept: 'text/html' }, maxRedirects: 0 })).status()).toBe(401);
  expect((await withoutLogin.get(fileOfEntry(reactModule, 'AssessRiskForm'))).status()).toBe(401);
  await withoutLogin.dispose();
  // With the login of the cockpit the request reaches the module.
  expect((await page.request.get(manifestPath)).status()).toBe(200);
});

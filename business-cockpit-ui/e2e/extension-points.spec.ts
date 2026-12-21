// The extension points of the cockpit: the header of the main window shows the buttons of the
// workflow modules, the theme and the language reach every part, a part opens a modal dialog, and
// the toasts of the parts lie above everything. The three test modules of e2e/modules, in React,
// Vue and Angular, are registered with the simulator.
import type { Locator, Page } from '@playwright/test';
import { THEME_TOKENS } from '@acme/bc-module-kit';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { angularModule, forgetModule, moduleTester, reactModule, registerModule, testModules, vueModule, type TestModule } from './fixtures/modules.ts';
import { reportUserTask, reportWorkflow } from './fixtures/reports.ts';

test.beforeEach(async ({ request, loginAs }) => {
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

/** Collects every console error and every uncaught error of the page, but the normal 404 answers. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** The web components of the modules in the header, one per button. */
const headerParts = (page: Page) => page.locator('header [data-testid="header-parts"] > section > *');

/** The web components of the modules on the page of a user task or of a case, one per area. */
const partsOf = (page: Page, testId: 'task-form' | 'workflow-page') => page.locator(`[data-testid="${testId}"] > section[data-bc-area] > :not([data-bc-barrier])`);

/** The web component in the open dialog. */
const dialogPart = (page: Page) => page.locator('[data-testid="module-dialog"] > section > *');

/** Opens the page of a new user task of the module, assigned to the tester, and waits for its title. */
async function openTaskOf(page: Page, module: TestModule, title = `Task of ${module.id}`) {
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: module.id,
    workflowId: `case-of-${module.id}-${Date.now()}`,
    assignee: moduleTester,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: title },
    bpmnProcessId: module.process,
    taskDefinition: module.task,
  });
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText(title);
  return userTaskId;
}

/** Opens the page of a new case of the module and waits until its parts are drawn. */
async function openCaseOf(page: Page, module: TestModule) {
  const workflowId = await reportWorkflow(page.request, {
    workflowModuleId: module.id,
    accessibleToGroups: ['CUSTOMER_SERVICE'],
    bpmnProcessId: module.process,
    title: { en: `Case of ${module.id}` },
  });
  await page.goto(`/workflows/${workflowId}`);
  await expect(partsOf(page, 'workflow-page').first()).toBeAttached();
  return workflowId;
}

/** Sends a request of the event protocol from a web component, as the wrapper of a module does, and waits for its answer. */
function sendFrom(element: Locator, action: string, args: Record<string, unknown>) {
  return element.evaluate(
    (part, { action, args }) =>
      new Promise<{ ok: boolean; result?: unknown; error?: { code: string } }>((resolve) => {
        const requestId = `request-${Math.random()}`;
        part.addEventListener('bc-response', (event) => {
          const answer = (event as CustomEvent).detail;
          if (answer.requestId === requestId) resolve(answer);
        });
        part.dispatchEvent(new CustomEvent('bc-request', { bubbles: false, composed: false, detail: { requestId, action, args } }));
      }),
    { action, args },
  );
}

const theAreasOfTheTaskForm: Record<string, string[]> = {
  [reactModule.id]: ['body', 'information', 'actions'],
  [vueModule.id]: ['all'],
  [angularModule.id]: ['all'],
};

const theAreasOfTheCasePage: Record<string, string[]> = {
  [reactModule.id]: ['all'],
  [vueModule.id]: ['body', 'information', 'actions'],
  [angularModule.id]: ['all'],
};

test('EXT-012 every extension point shows the parts of the test modules', async ({ page }) => {
  const errors = errorsOf(page);

  // `Header`, the one extension point of the interview: the main window shows a button of each module.
  await page.goto('/tasks');
  await expect(headerParts(page)).toHaveCount(3);
  const buttonTexts = await page.locator('header').getByTestId('header-button').allTextContents();
  expect(buttonTexts.sort()).toEqual(['New loan', 'New rental', 'Order a taxi']);

  // The pages of a user task and of a case show the areas each module gives them.
  for (const module of testModules) {
    await openTaskOf(page, module);
    await expect(page.locator('[data-testid="task-form"] section[data-bc-area]')).toHaveCount(theAreasOfTheTaskForm[module.id].length);
    for (const area of theAreasOfTheTaskForm[module.id]) {
      await expect(page.locator(`[data-testid="task-form"] section[data-bc-area="${area}"] [data-area="${area}"]`)).toBeVisible();
    }
    await openCaseOf(page, module);
    await expect(page.locator('[data-testid="workflow-page"] section[data-bc-area]')).toHaveCount(theAreasOfTheCasePage[module.id].length);
    for (const area of theAreasOfTheCasePage[module.id]) {
      await expect(page.locator(`[data-testid="workflow-page"] section[data-bc-area="${area}"]`)).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
});

test('EXT-013 the theme reaches the shadow DOM', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/tasks');
  await expect(headerParts(page)).toHaveCount(3);

  const tokens = Object.values(THEME_TOKENS);
  const onThePage = await page.evaluate(
    (tokens) => Object.fromEntries(tokens.map((token) => [token, getComputedStyle(document.documentElement).getPropertyValue(token).trim()])),
    tokens,
  );
  // Every token of the types library has a value on the page.
  expect(Object.entries(onThePage).filter(([, value]) => value === '')).toEqual([]);

  // Inside the shadow root of each module, every token has the same value as on the page.
  for (const part of await headerParts(page).all()) {
    const inTheShadowRoot = await part.evaluate((element, tokens) => {
      const button = element.shadowRoot!.querySelector('button')!;
      return Object.fromEntries(tokens.map((token) => [token, getComputedStyle(button).getPropertyValue(token).trim()]));
    }, tokens);
    expect(inTheShadowRoot).toEqual(onThePage);
  }

  // The React module draws its button with the primary colour of the theme.
  const background = await headerParts(page).filter({ hasText: 'New loan' }).evaluate((element) => getComputedStyle(element.shadowRoot!.querySelector('button')!).backgroundColor);
  expect(background).toBe('rgb(255, 192, 0)');
  expect(errors).toEqual([]);
});

/** Chooses a language in the menu and closes the menu again. */
async function chooseLanguage(page: Page, nameOfTheLanguage: string) {
  // The language is English before the first change, so the menu has its English name.
  await page.getByRole('banner').getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage }).click();
  await page.keyboard.press('Escape');
}

const languagesOf = (parts: Locator) => parts.evaluateAll((elements) => elements.map((element) => (element as unknown as { language: string }).language));

test('EXT-014 a language change reaches every visible part', async ({ page }) => {
  const errors = errorsOf(page);
  // The page of a case of the Vue module has three areas, and the header has three buttons.
  await openCaseOf(page, vueModule);
  await expect(partsOf(page, 'workflow-page')).toHaveCount(3);
  await expect(headerParts(page)).toHaveCount(3);
  expect(await languagesOf(partsOf(page, 'workflow-page'))).toEqual(['en', 'en', 'en']);
  expect(await languagesOf(headerParts(page))).toEqual(['en', 'en', 'en']);

  await chooseLanguage(page, 'Deutsch');
  await expect.poll(() => languagesOf(partsOf(page, 'workflow-page'))).toEqual(['de', 'de', 'de']);
  await expect.poll(() => languagesOf(headerParts(page))).toEqual(['de', 'de', 'de']);

  // A part drawn after the change starts in the new language.
  await openCaseOf(page, reactModule);
  await expect(partsOf(page, 'workflow-page')).toHaveCount(1);
  expect(await languagesOf(partsOf(page, 'workflow-page'))).toEqual(['de']);
  expect(errors).toEqual([]);
});

test('EXT-018 a part opens a modal dialog and gets its result', async ({ page }) => {
  const errors = errorsOf(page);
  await openTaskOf(page, reactModule, 'Second opinion');

  await page.getByTestId('second-opinion').click();
  // The dialog is modal: it lies in a layer of its own above the page, and it got the data of openDialog.
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('module-dialog').getByTestId('question')).toHaveText('Is the risk of Second opinion fine?');
  await expect(page.locator('#root')).toHaveAttribute('aria-hidden', 'true');

  // The promise of openDialog resolves with what the dialog closed with.
  await page.getByTestId('disagree').click();
  await expect(page.getByTestId('module-dialog')).toHaveCount(0);
  await expect(page.getByTestId('opinion')).toHaveText('disagreed');
  await page.getByTestId('second-opinion').click();
  await page.getByTestId('agree').click();
  await expect(page.getByTestId('opinion')).toHaveText('agreed');
  expect(errors).toEqual([]);
});

const levels = ['info', 'success', 'warning', 'error'] as const;

test('EXT-023 showNotification shows a toast in the look of its level', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/tasks');
  await expect(headerParts(page)).toHaveCount(3);
  const button = headerParts(page).first();

  // Each level has a look of its own.
  const backgrounds: string[] = [];
  for (const level of levels) {
    expect(await sendFrom(button, 'cockpit.showNotification', { level, text: `A toast of ${level}`, sticky: true })).toEqual(expect.objectContaining({ ok: true }));
    const toast = page.locator(`[data-module-notification="${level}"]`);
    await expect(toast).toHaveText(`A toast of ${level}`);
    await expect(toast).toHaveClass(new RegExp(`MuiAlert-color${level[0].toUpperCase()}${level.slice(1)}`));
    backgrounds.push(await toast.evaluate((element) => getComputedStyle(element).backgroundColor));
    await toast.getByRole('button').click();
    await expect(toast).toHaveCount(0);
  }
  expect(new Set(backgrounds).size).toBe(levels.length);

  // A sticky toast stays, also after a click elsewhere, while any other goes away by itself.
  await sendFrom(button, 'cockpit.showNotification', { level: 'warning', text: 'I stay.', sticky: true });
  await sendFrom(button, 'cockpit.showNotification', { level: 'info', text: 'I go.' });
  await expect(page.locator('[data-module-notification="info"]')).toHaveText('I go.');
  await page.locator('main, body').first().click({ position: { x: 5, y: 300 } });
  await expect(page.locator('[data-module-notification="info"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('[data-module-notification="warning"]')).toHaveText('I stay.');
  await page.locator('[data-module-notification="warning"]').getByRole('button').click();
  await expect(page.locator('[data-module-notification]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('EXT-060 a toast lies above every dialog', async ({ page }) => {
  const errors = errorsOf(page);
  await openTaskOf(page, reactModule, 'Toast above the dialog');
  await page.getByTestId('second-opinion').click();
  await expect(dialogPart(page)).toBeAttached();

  // The dialog itself shows a sticky toast. It shows above the dialog, and the user can click it away
  // while the dialog is still open. The click of Playwright fails when anything covers the button.
  expect(await sendFrom(dialogPart(page), 'cockpit.showNotification', { level: 'error', text: 'The colleague is away.', sticky: true })).toEqual(
    expect.objectContaining({ ok: true }),
  );
  const toast = page.locator('[data-module-notification="error"]');
  await expect(toast).toBeVisible();
  const toastLiesOnTop = await toast.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  });
  expect(toastLiesOnTop).toBe(true);
  await toast.getByRole('button').click();
  await expect(toast).toHaveCount(0);
  await expect(page.getByTestId('module-dialog')).toBeVisible();

  // The dialog still works after the toast went.
  await page.getByTestId('agree').click();
  await expect(page.getByTestId('module-dialog')).toHaveCount(0);
  await expect(page.getByTestId('opinion')).toHaveText('agreed');
  expect(errors).toEqual([]);
});

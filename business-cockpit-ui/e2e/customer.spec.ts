// The wishes of the customer that the reference does not cover (the `CUST-` items of CHECKLIST.md):
// the dark look that follows the operating system, the switch of the look in the menu, the favicon
// of the design system, a task tab without the buttons of the modules, and the old singular paths
// of a task and a case.
import type { Browser, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { fileOfEntry, forgetModule, moduleTester, reactModule, registerModule, testModules } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, reportWorkflow } from './fixtures/reports.ts';

const themeSetting = '/gui/api/v1/app/current-user/settings/bc:theme';

// The background of the page in each look, from the design system.
const backgroundOf = { light: 'rgb(255, 255, 255)', dark: 'rgb(24, 17, 6)' };
// The colour of a new row in each look, from rows.css of the theme library.
const newRowOf = { light: 'rgba(46, 125, 50, 0.12)', dark: 'rgba(102, 187, 106, 0.24)' };

/** Collects every console error and every uncaught error of the page, but the normal 404 answers. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** What the page shows of the look: the attribute of the root, the page, a control of MUI, the list and the legend. */
async function lookOf(page: Page) {
  return page.evaluate(() => {
    const backgroundOfThe = (selector: string) => getComputedStyle(document.querySelector(selector)!).backgroundColor;
    return {
      attribute: document.documentElement.dataset.bcTheme,
      page: getComputedStyle(document.body).backgroundColor,
      header: backgroundOfThe('header.MuiAppBar-root'),
      list: backgroundOfThe('[data-list-surface]'),
      text: getComputedStyle(document.querySelector('[data-list-surface] tbody tr')!).color,
      newRowInTheLegend: getComputedStyle(document.querySelector('[data-legend="legend.new"] > div')!).backgroundColor,
    };
  });
}

async function openTheTasks(page: Page) {
  await page.goto('/tasks');
  await expect(page.locator('[data-list-surface] tbody tr')).toHaveCount(1);
}

/** Opens the menu and returns the switch of the look. */
async function openTheSwitchOfTheLook(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Open the menu' }).click();
  return page.getByRole('navigation', { name: 'Menu' }).getByRole('group', { name: 'Look' });
}

test.describe('the look', () => {
  test.beforeEach(async ({ request, loginAs }) => {
    await forgetAllUserTasksAndCases(request);
    await reportUserTask(request, { assignee: 'jane' });
    await loginAs('jane');
  });

  test('CUST-001 the look follows the dark or light setting of the system', async ({ page }) => {
    const errors = errorsOf(page);

    await page.emulateMedia({ colorScheme: 'dark' });
    await openTheTasks(page);
    const dark = await lookOf(page);
    expect(dark.attribute).toBe('dark');
    expect(dark.page).toBe(backgroundOf.dark);
    expect(dark.list).toBe(backgroundOf.dark);
    expect(dark.text).toBe('rgb(255, 248, 235)');
    expect(dark.newRowInTheLegend).toBe(newRowOf.dark);
    const darkHeader = dark.header;

    // The operating system switches to light while the page is open. The page follows without a reload.
    await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(async () => (await lookOf(page)).attribute).toBe('light');
    const light = await lookOf(page);
    expect(light.page).toBe(backgroundOf.light);
    expect(light.list).toBe(backgroundOf.light);
    expect(light.text).toBe('rgb(102, 51, 0)');
    expect(light.newRowInTheLegend).toBe(newRowOf.light);
    expect(light.header).not.toBe(darkHeader);
    expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('CUST-002 the menu switch chooses system, light or dark and keeps it', async ({ page, browser, baseURL }) => {
    const errors = errorsOf(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await openTheTasks(page);
    await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));

    // The switch sits below the language switch, and without a choice it stands on `system`.
    const navigation = page.getByRole('navigation', { name: 'Menu' });
    const theSwitch = await openTheSwitchOfTheLook(page);
    const groups = await navigation.getByRole('group').evaluateAll((elements) => elements.map((element) => element.getAttribute('aria-labelledby')));
    expect(groups).toEqual(['menu-languages', 'menu-theme']);
    await expect(theSwitch.getByRole('button')).toHaveText(['System', 'Light', 'Dark']);
    await expect(theSwitch.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');

    // `light` overrides the dark setting of the system at once.
    await theSwitch.getByRole('button', { name: 'Light' }).click();
    await expect.poll(async () => (await lookOf(page)).page).toBe(backgroundOf.light);
    await expect.poll(async () => (await page.request.get(themeSetting)).status()).toBe(200);
    expect(await (await page.request.get(themeSetting)).json()).toBe('light');

    // `dark` overrides it the other way, and `system` follows the system again.
    await page.emulateMedia({ colorScheme: 'light' });
    await theSwitch.getByRole('button', { name: 'Dark' }).click();
    await expect.poll(async () => (await lookOf(page)).page).toBe(backgroundOf.dark);
    await theSwitch.getByRole('button', { name: 'System' }).click();
    await expect.poll(async () => (await lookOf(page)).page).toBe(backgroundOf.light);
    await expect.poll(async () => (await page.request.get(themeSetting)).json()).toBe('system');
    expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);

    // The choice holds in another browser of the same user, whose system is set to dark.
    await theSwitch.getByRole('button', { name: 'Light' }).click();
    await expect.poll(async () => (await page.request.get(themeSetting)).json()).toBe('light');
    const context = await browser.newContext({ baseURL, colorScheme: 'dark' });
    const second = await context.newPage();
    const errorsOfTheSecond = errorsOf(second);
    expect((await second.request.post('/dev-shell/user/jane')).status()).toBe(200);
    await openTheTasks(second);
    expect((await lookOf(second)).page).toBe(backgroundOf.light);
    await expect((await openTheSwitchOfTheLook(second)).getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
    await context.close();
    expect(errors).toEqual([]);
    expect(errorsOfTheSecond).toEqual([]);
  });
});

test('CUST-003 every page shows the favicon of the design system', async ({ page, request, loginAs }) => {
  const errors = errorsOf(page);
  await forgetAllUserTasksAndCases(request);
  const userTaskId = await reportUserTask(request, { assignee: 'jane' });
  await loginAs('jane');

  for (const path of ['/my-tasks', '/tasks', '/workflows', '/notifications', `/tasks/${userTaskId}`, '/no-such-page']) {
    await page.goto(path);
    const icons = await page.locator('link[rel="icon"]').evaluateAll((links) =>
      links.map((link) => ({ type: link.getAttribute('type'), href: (link as HTMLLinkElement).href })));
    expect(icons.map(({ type }) => type), path).toEqual(['image/svg+xml', 'image/x-icon']);
    for (const { type, href } of icons) {
      // The user interface serves the icon itself, on its own origin.
      expect(new URL(href).origin).toBe(new URL(page.url()).origin);
      const answer = await page.request.get(href);
      expect(answer.status(), href).toBe(200);
      expect(answer.headers()['content-type'], href).toContain(type!);
    }
    const svg = await (await page.request.get(icons[0].href)).text();
    expect(svg).toContain('<svg');
  }
  expect(errors).toEqual([]);
});

test.describe('the modules in the header', () => {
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

  test('CUST-004 the task tab shows no Header buttons', async ({ page }) => {
    const errors = errorsOf(page);
    const filesOfTheHeader = testModules.map((module) => fileOfEntry(module, 'Header'));
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    const headerParts = page.locator('header [data-testid="header-parts"]');

    const userTaskId = await reportUserTask(page.request, {
      workflowModuleId: reactModule.id,
      assignee: moduleTester,
      candidateGroups: ['CUSTOMER_SERVICE'],
      title: { en: 'Task without header buttons' },
      bpmnProcessId: reactModule.process,
      taskDefinition: reactModule.task,
    });
    await page.goto(`/tasks/${userTaskId}`);
    await expect(page.getByTestId('task-title')).toHaveText('Task without header buttons');
    await expect(page.locator('[data-testid="task-form"] section[data-bc-area="body"] [data-area="body"]')).toBeVisible();
    await expect(headerParts).toHaveCount(0);
    expect(asked.filter((path) => filesOfTheHeader.includes(path))).toEqual([]);

    // The main window shows the buttons of every module.
    await page.goto('/tasks');
    await expect(page.locator('header').getByTestId('header-button')).toHaveCount(3);
    expect(asked.filter((path) => filesOfTheHeader.includes(path)).sort()).toEqual([...filesOfTheHeader].sort());
    expect(errors).toEqual([]);
  });
});

test.describe('the old singular paths', () => {
  let userTaskId: string;
  let workflowId: string;
  const caseTitle = 'Case of the old path';

  test.beforeEach(async ({ request, loginAs }) => {
    // Resets the settings of the tester, so the browsers of the test start in English.
    await loginAs(moduleTester);
    await forgetAllUserTasksAndCases(request);
    await registerModule(request, reactModule.id);
    userTaskId = await reportUserTask(request, {
      workflowModuleId: reactModule.id,
      candidateGroups: ['CUSTOMER_SERVICE'],
      title: { en: 'Task of the old path' },
      bpmnProcessId: reactModule.process,
      taskDefinition: reactModule.task,
    });
    workflowId = await reportWorkflow(request, {
      workflowModuleId: reactModule.id,
      accessibleToGroups: ['CUSTOMER_SERVICE'],
      bpmnProcessId: reactModule.process,
      title: { en: caseTitle },
    });
  });

  test.afterEach(async ({ request }) => {
    await forgetModule(request, reactModule.id);
  });

  /** Opens a path in a browser nobody logged in yet, and logs in as the tester of the modules. */
  async function openWithALogin(browser: Browser, path: string) {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    const errors = errorsOf(page);
    await page.goto(path);
    await expect(page).toHaveURL('/oauth2/authorization/keycloak');
    await page.getByRole('button', { name: moduleTester }).click();
    return { page, errors };
  }

  test('CUST-005 the old singular paths open their pages', async ({ page, browser }) => {
    const oldPathsOfATask = ['tache', 'tarea'];
    const oldPathsOfACase = ['vorgang', 'dossier', 'caso'];

    // A link from an older mail, opened before the login.
    for (const word of oldPathsOfATask) {
      const opened = await openWithALogin(browser, `/${word}/${userTaskId}`);
      await expect(opened.page).toHaveURL(`/tasks/${userTaskId}`);
      await expect(opened.page.getByRole('heading', { name: 'Task of the old path' })).toBeVisible();
      expect(opened.errors).toEqual([]);
      await opened.page.context().close();
    }
    for (const word of oldPathsOfACase) {
      const opened = await openWithALogin(browser, `/${word}/${workflowId}`);
      await expect(opened.page).toHaveURL(`/workflows/${workflowId}`);
      await expect(opened.page.getByRole('heading', { name: caseTitle })).toBeVisible();
      expect(opened.errors).toEqual([]);
      await opened.page.context().close();
    }

    // In every language the address becomes the path of the viewer's language, with no new entry
    // in the history: the back button leads to the page before.
    const errors = errorsOf(page);
    const pathsOfEachLanguage = {
      en: { task: 'tasks', case: 'workflows', myTasks: 'my-tasks' },
      de: { task: 'aufgaben', case: 'vorgaenge', myTasks: 'meine-aufgaben' },
      fr: { task: 'taches', case: 'dossiers', myTasks: 'mes-taches' },
      es: { task: 'tareas', case: 'casos', myTasks: 'mis-tareas' },
    };
    for (const [language, paths] of Object.entries(pathsOfEachLanguage)) {
      const answer = await page.request.put('/gui/api/v1/app/current-user/settings/bc:language', {
        data: JSON.stringify(language),
        headers: { 'Content-Type': 'application/json' },
      });
      expect(answer.ok()).toBe(true);
      const oldAndNewPaths = [
        ...oldPathsOfATask.map((word) => [`/${word}/${userTaskId}`, `/${paths.task}/${userTaskId}`]),
        ...oldPathsOfACase.map((word) => [`/${word}/${workflowId}`, `/${paths.case}/${workflowId}`]),
      ];
      for (const [oldPath, newPath] of oldAndNewPaths) {
        await page.goto(`/${paths.myTasks}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.goto(`${oldPath}?from=mail`);
        await expect(page, `${language} ${oldPath}`).toHaveURL(`${newPath}?from=mail`);
        await page.goBack();
        await expect(page, `${language} ${oldPath}`).toHaveURL(`/${paths.myTasks}`);
      }
    }
    expect(errors).toEqual([]);
  });
});


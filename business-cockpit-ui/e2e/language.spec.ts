// The clerk works in their language: every screen has a path in each language of the interview,
// the address follows the language of the viewer, and the choice of the language, like every other
// setting, holds in another browser.
import { readFileSync } from 'node:fs';
import { request as requestOfPlaywright, type Browser, type Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { listGrid, waitUntilEveryRowHasItsData } from './fixtures/lists.ts';
import { elementPrefix } from '@acme/bc-module-kit';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask, reportWorkflow } from './fixtures/reports.ts';

type Language = 'en' | 'de' | 'fr' | 'es';
const languages: Language[] = ['en', 'de', 'fr', 'es'];
const nameOfTheLanguage: Record<Language, string> = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español' };

/** The texts of the user interface, read from its language files. */
const textsOf = Object.fromEntries(
  languages.map((language) => [language, JSON.parse(readFileSync(`packages/ui/src/i18n/${language}.json`, 'utf8')) as Record<string, string>]),
) as Record<Language, Record<string, string>>;

// The paths of `Q-ROUTES`, written here once more, so the test does not take them from the code it checks.
const listPaths: Record<Language, { allTasks: string; myTasks: string; cases: string; notifications: string }> = {
  en: { allTasks: '/tasks', myTasks: '/my-tasks', cases: '/workflows', notifications: '/notifications' },
  de: { allTasks: '/aufgaben', myTasks: '/meine-aufgaben', cases: '/vorgaenge', notifications: '/benachrichtigungen' },
  fr: { allTasks: '/taches', myTasks: '/mes-taches', cases: '/dossiers', notifications: '/notifications' },
  es: { allTasks: '/tareas', myTasks: '/mis-tareas', cases: '/casos', notifications: '/notificaciones' },
};

/** Every screen, its path in a language, and the text key of its heading. */
function screensIn(language: Language, userTaskId: string, workflowId: string) {
  const paths = listPaths[language];
  return [
    { path: paths.allTasks, heading: 'lists.allTasks' },
    { path: paths.myTasks, heading: 'lists.myTasks' },
    { path: paths.cases, heading: 'lists.cases' },
    { path: paths.notifications, heading: 'screens.notifications' },
    { path: `${paths.allTasks}/${userTaskId}`, heading: 'screens.task' },
    { path: `${paths.cases}/${workflowId}`, heading: 'screens.case' },
  ];
}

test.beforeEach(async ({ request, loginAs }) => {
  await forgetAllUserTasksAndCases(request);
  await registerModule(request, reactModule.id);
  await loginAs(moduleTester);
});

test.afterEach(async ({ request }) => {
  await forgetModule(request, reactModule.id);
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

/** Stores the language as the setting of the user, as the language switch does. */
async function storeTheLanguage(page: Page, language: Language) {
  const answer = await page.request.put('/gui/api/v1/app/current-user/settings/bc:language', {
    data: JSON.stringify(language),
    headers: { 'Content-Type': 'application/json' },
  });
  expect(answer.ok()).toBe(true);
}

/** Opens the menu, whatever the language of the user interface. */
async function openTheMenu(page: Page) {
  const labels = languages.map((language) => textsOf[language]['header.openMenu']);
  await page.getByRole('banner').getByRole('button', { name: new RegExp(`^(${labels.join('|')})$`) }).click();
}

/** Chooses a language in the menu and closes the menu again. */
async function chooseLanguage(page: Page, language: Language) {
  await openTheMenu(page);
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage[language] }).click();
  await page.keyboard.press('Escape');
}

/** A user task and a case of the React module, both visible to the tester. */
async function aTaskInACase(page: Page) {
  const workflowId = await reportWorkflow(page.request, {
    workflowModuleId: reactModule.id,
    accessibleToGroups: ['CUSTOMER_SERVICE'],
    bpmnProcessId: reactModule.process,
    title: { en: 'Loan of Ann' },
  });
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    workflowId,
    candidateGroups: ['CUSTOMER_SERVICE'],
    title: { en: 'Assess the risk' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  return { userTaskId, workflowId };
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });

test('NAV-014 the path of every language opens its screen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  const { userTaskId, workflowId } = await aTaskInACase(page);
  for (const languageOfTheUser of languages) {
    await storeTheLanguage(page, languageOfTheUser);
    for (const languageOfThePath of languages) {
      for (const { path, heading: key } of screensIn(languageOfThePath, userTaskId, workflowId)) {
        await page.goto(path);
        await expect(heading(page), `${path} in ${languageOfTheUser}`).toHaveText(textsOf[languageOfTheUser][key]);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('NAV-015 a foreign path is replaced without a history entry', async ({ page }) => {
  const errors = errorsOf(page);
  const { userTaskId } = await aTaskInACase(page);
  await storeTheLanguage(page, 'de');

  await page.goto('/meine-aufgaben');
  await expect(heading(page)).toHaveText(textsOf.de['lists.myTasks']);
  // An English link sent by a colleague opens the screen, and the address becomes German.
  await page.goto(`/tasks/${userTaskId}?from=mail`);
  await expect(page).toHaveURL(new RegExp(`/aufgaben/${userTaskId}\\?from=mail$`));
  await expect(heading(page)).toHaveText(textsOf.de['screens.task']);
  // The foreign path left no entry in the history: back leads to the screen before.
  await page.goBack();
  await expect(page).toHaveURL(/\/meine-aufgaben$/);
  await page.goto('/casos');
  await expect(page).toHaveURL(/\/vorgaenge$/);
  expect(errors).toEqual([]);
});

test('NAV-016 switching the language replaces the address', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/my-tasks');
  await page.getByRole('banner').getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveURL(/\/tasks$/);

  await chooseLanguage(page, 'de');
  await expect(page).toHaveURL(/\/aufgaben$/);
  await expect(heading(page)).toHaveText(textsOf.de['lists.allTasks']);
  await chooseLanguage(page, 'es');
  await expect(page).toHaveURL(/\/tareas$/);
  // Neither change added an entry: back leads to the list before, in the path of the language now.
  await page.goBack();
  await expect(page).toHaveURL(/\/mis-tareas$/);
  await expect(heading(page)).toHaveText(textsOf.es['lists.myTasks']);
  expect(errors).toEqual([]);
});

test('NAV-028 links use the current language and keep query parameters', async ({ page }) => {
  const errors = errorsOf(page);
  const { userTaskId, workflowId } = await aTaskInACase(page);
  await storeTheLanguage(page, 'fr');

  // The title of a row links to the path of the current language.
  await page.goto('/taches');
  await expect(listGrid(page).getByRole('link', { name: 'Assess the risk' })).toHaveAttribute('href', `/taches/${userTaskId}`);
  await page.goto('/dossiers');
  await expect(listGrid(page).getByRole('link', { name: 'Loan of Ann' })).toHaveAttribute('href', `/dossiers/${workflowId}`);

  // The entries of the menu and the title of the application link to the paths of the current language.
  await openTheMenu(page);
  const menu = page.getByRole('navigation');
  await expect(menu.getByRole('link', { name: textsOf.fr['lists.myTasks'] })).toHaveAttribute('href', '/mes-taches');
  await expect(menu.getByRole('link', { name: textsOf.fr['menu.notifications'] })).toHaveAttribute('href', '/notifications');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('banner').getByRole('link').first()).toHaveAttribute('href', '/mes-taches');

  // Replacing the address keeps the query parameters and the fragment.
  await page.goto('/workflows?search=Ann#top');
  await expect(page).toHaveURL(/\/dossiers\?search=Ann#top$/);
  // The start page is the own tasks, in the path of the current language.
  await page.goto('/');
  await expect(page).toHaveURL(/\/mes-taches$/);
  expect(errors).toEqual([]);
});

test('I18N-003 the menu offers the languages of app info and keeps the choice', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/tasks');
  await openTheMenu(page);
  const menu = page.getByRole('navigation');
  const switchOfTheLanguages = menu.getByRole('group', { name: textsOf.en['menu.languages'] });
  await expect(switchOfTheLanguages.getByRole('button')).toHaveText(['English', 'Deutsch', 'Français', 'Español']);
  // The switch lies below the entries of the menu.
  const lastEntry = await menu.getByRole('link', { name: textsOf.en['menu.notifications'] }).boundingBox();
  const theSwitch = await switchOfTheLanguages.boundingBox();
  expect(theSwitch!.y).toBeGreaterThan(lastEntry!.y + lastEntry!.height);

  await switchOfTheLanguages.getByRole('button', { name: 'Français' }).click();
  await page.keyboard.press('Escape');
  await expect(heading(page)).toHaveText(textsOf.fr['lists.allTasks']);
  await expect.poll(async () => (await (await page.request.get('/gui/api/v1/app/current-user/settings/bc:language')).json()) as string).toBe('fr');
  await page.reload();
  await expect(heading(page)).toHaveText(textsOf.fr['lists.allTasks']);

  // Another backend offers other languages, and the menu offers just those.
  await page.route('**/gui/api/v1/app/info', async (route) => {
    const answer = await route.fetch();
    const information = await answer.json();
    await route.fulfill({ response: answer, json: { ...information, additionalProperties: { ...information.additionalProperties, languages: 'en,de' } } });
  });
  await storeTheLanguage(page, 'en');
  await page.reload();
  await openTheMenu(page);
  await expect(page.getByRole('navigation').getByRole('group', { name: textsOf.en['menu.languages'] }).getByRole('button')).toHaveText(['English', 'Deutsch']);
  expect(errors).toEqual([]);
});

/** A second browser of the same user: its own context, so it shares no cookie and no storage with the first. */
async function aSecondBrowserOf(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  const answer = await page.request.post(`/dev-shell/user/${moduleTester}`);
  expect(answer.status()).toBe(200);
  return page;
}

async function widthOfTheBusinessId(page: Page) {
  return (await listGrid(page).locator('thead [data-column="businessId"]').boundingBox())!.width;
}

test('SET-003 a setting holds in another browser', async ({ page, browser, baseURL }) => {
  const errors = errorsOf(page);
  await aTaskInACase(page);
  await page.setViewportSize({ width: 1800, height: 900 });

  // The first browser: the primary filter, the width of a column and the language.
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await page.getByRole('group', { name: textsOf.en['primaryFilters.title'] }).getByRole('button', { name: /^All open/ }).click();
  const edge = (await listGrid(page).locator('thead [data-column="businessId"]').getByRole('separator').boundingBox())!;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + 70, edge.y + edge.height / 2, { steps: 10 });
  await page.mouse.up();
  const width = await widthOfTheBusinessId(page);
  await chooseLanguage(page, 'de');
  await expect(page).toHaveURL(/\/aufgaben$/);
  const settingOf = async (key: string) => (await page.request.get(`/gui/api/v1/app/current-user/settings/${key}`)).status();
  for (const key of ['bc:language', 'bc:all-tasks:primaryFilter', 'bc:columns:all-tasks:width:businessId']) {
    await expect.poll(() => settingOf(key), key).toBe(200);
  }

  // The second browser of the same user shows all three.
  const second = await aSecondBrowserOf(browser, baseURL!);
  const errorsOfTheSecond = errorsOf(second);
  await second.setViewportSize({ width: 1800, height: 900 });
  await second.goto('/tasks');
  await expect(second).toHaveURL(/\/aufgaben$/);
  await expect(heading(second)).toHaveText(textsOf.de['lists.allTasks']);
  await waitUntilEveryRowHasItsData(second);
  await expect(second.getByRole('group', { name: textsOf.de['primaryFilters.title'] }).getByRole('button', { pressed: true })).toHaveText(/^Alle offenen/);
  await expect.poll(() => widthOfTheBusinessId(second)).toBeCloseTo(width, 0);
  await second.context().close();
  expect(errors).toEqual([]);
  expect(errorsOfTheSecond).toEqual([]);
});

/** Sends a request of the event protocol from a web component, as the wrapper of a module does, and waits for its answer. */
function sendFrom(page: Page, selector: string, action: string, args: Record<string, unknown>) {
  return page.locator(selector).first().evaluate(
    (part, { action, args }) =>
      new Promise<{ ok: boolean }>((resolve) => {
        const requestId = `request-${Math.random()}`;
        part.addEventListener('bc-response', (event) => {
          const answer = (event as CustomEvent).detail;
          if (answer.requestId === requestId) resolve(answer);
        });
        part.dispatchEvent(new CustomEvent('bc-request', { detail: { requestId, action, args } }));
      }),
    { action, args },
  );
}

/** Fills the placeholders of a text of the language files, for example `{name}`. */
const filledIn = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_placeholder, name: string) => values[name]);

test('I18N-008 every toast is in the language of the user', async ({ page }) => {
  const errors = errorsOf(page);
  await storeTheLanguage(page, 'de');
  const userTaskId = await reportUserTask(page.request, {
    workflowModuleId: reactModule.id,
    candidateGroups: ['CUSTOMER_SERVICE'],
    candidateUsers: ['jane'],
    title: { en: 'Assess the risk' },
    bpmnProcessId: reactModule.process,
    taskDefinition: reactModule.task,
  });
  await page.goto(`/aufgaben/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText('Assess the risk');
  await page.waitForTimeout(500);
  const formOfTheModule = '[data-testid="task-form"] > section[data-bc-area="body"] > :not([data-bc-barrier])';

  // A module gets the language of the user and passes its text in that language. The cockpit shows it as it comes.
  expect(await page.locator(formOfTheModule).evaluate((part) => (part as unknown as { language: string }).language)).toBe('de');
  await sendFrom(page, formOfTheModule, 'cockpit.showNotification', { level: 'info', text: 'Der Zinssatz hat sich geändert.', sticky: true });
  const toastOfTheModule = page.locator('[data-module-notification="info"]');
  await expect(toastOfTheModule).toHaveText('Der Zinssatz hat sich geändert.');
  await toastOfTheModule.getByRole('button').click();

  // The cockpit's own toast about a change by somebody else comes from the German language file.
  const jane = await requestOfPlaywright.newContext({ baseURL: test.info().project.use.baseURL });
  expect((await jane.post('/dev-shell/user/jane')).status()).toBe(200);
  const nameOfJane = ((await (await page.request.get(`/gui/api/v1/usertask/${userTaskId}`)).json()) as { candidateUsers: Array<{ displayShort: string }> }).candidateUsers[0].displayShort;
  expect((await jane.patch(`/gui/api/v1/usertask/${userTaskId}/note`, { data: { text: 'Jane schaut auch' } })).status()).toBe(200);
  await jane.dispose();
  const toastOfTheCockpit = page.locator('[data-change-by-others]');
  await expect(toastOfTheCockpit).toHaveText(filledIn(textsOf.de['task.changedByOthers'], { name: nameOfJane }));
  await toastOfTheCockpit.getByRole('button').click();

  // The cockpit's note about a dialog it refuses to show is a toast in German as well.
  const wrongName = 'another-module--dialog';
  expect(await sendFrom(page, formOfTheModule, 'cockpit.openDialog', { element: wrongName, entry: 'SecondOpinionDialog' })).toEqual(expect.objectContaining({ ok: false }));
  await expect(page.locator('[data-module-notification="error"]')).toHaveText(
    filledIn(textsOf.de['parts.wrongName'], { module: reactModule.id, element: wrongName, prefix: elementPrefix(reactModule.id) }),
  );
  expect(errors.filter((error) => !error.includes(`'${wrongName}'`))).toEqual([]);
});

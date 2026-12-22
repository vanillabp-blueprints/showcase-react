import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatDate, formatDateTime, formatNumber } from '../packages/ui/src/i18n/format.ts';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import { reportUserTask, reportWorkflow } from './fixtures/reports.ts';

test('PKG-054 the end-to-end tests run against the one TypeScript simulator', async ({ page, loginAs }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, and Chromium logs that answer as an error. It is
    // the normal answer for a new user, so only this line is left out.
    const isASettingNobodyWrote = message.location().url.includes('/app/current-user/settings/') && message.text().includes('404');
    if (message.type() === 'error' && !isASettingNobodyWrote) {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  const appInformation = page.waitForResponse((response) => response.url().endsWith('/gui/api/v1/app/info'));

  // The browser opens the simulator, which passes the user interface through from the dev server.
  // The frame waits for the user, so the test logs in first.
  await loginAs('officer');
  await page.goto('/');

  expect((await appInformation).status()).toBe(200);
  await expect(page.getByRole('banner')).toContainText('ACME Business Cockpit');
  await expect(page).toHaveTitle('My tasks - Cockpit');
  expect(consoleErrors).toEqual([]);
});

test('PKG-071 the simulator offers the shared test users', async ({ page, request, loginAs, logout }) => {
  const userIds = await (await request.get('/dev-shell/user/all/id')).json();
  expect(userIds).toEqual(['visitor', 'officer', 'jane', 'mary', 'john']);

  // A module of the header blueprint: loan officers stand for its access group.
  const registration = await request.post('/bpms/api/v1_1/workflow-module/loan-approval', {
    data: {
      id: 'loan-approval',
      uri: 'http://localhost:9000/loan-approval',
      accessibleToGroups: ['LOAN_APPROVAL_USERS'],
      groupHierarchy: [{ group: 'LOAN_OFFICERS', targets: ['LOAN_APPROVAL_USERS'] }],
    },
  });
  expect(registration.status()).toBe(200);

  const groupsOf = async () => {
    const currentUser = await (await page.request.get('/gui/api/v1/app/current-user')).json();
    return (currentUser.groups as Array<{ id: string }>).map((group) => group.id);
  };
  const visibleModules = async () => {
    const answer = await (await page.request.get('/gui/api/v1/workflow-module')).json();
    return (answer.modules as Array<{ id: string }>).map((module) => module.id);
  };

  await loginAs('visitor');
  expect(await groupsOf()).toEqual([]);
  expect(await visibleModules()).toEqual([]);

  await loginAs('jane');
  expect(await groupsOf()).toEqual(
    expect.arrayContaining(['LOAN_OFFICERS', 'LOAN_APPROVAL_USERS', 'RISK_ASSESSMENT', 'LOAN_APPROVAL']));
  expect(await visibleModules()).toEqual(['loan-approval']);

  await loginAs('mary');
  expect(await groupsOf()).toEqual(['LOAN_APPROVAL_USERS']);
  expect(await visibleModules()).toEqual(['loan-approval']);

  await loginAs('john');
  expect(await groupsOf()).toEqual(['CUSTOMER_SERVICE']);
  expect(await visibleModules()).toEqual([]);

  await loginAs('officer');
  expect(await groupsOf()).toEqual(['LOAN_OFFICERS', 'LOAN_APPROVAL_USERS']);

  await logout();
  const nobody = await page.request.get('/gui/api/v1/app/current-user');
  expect(nobody.status()).toBe(200);
  expect(await nobody.text()).toBe('');
  expect((await page.request.get('/gui/api/v1/workflow-module')).status()).toBe(401);

  // The module has no web server, so its manifest answers 404. The header of every later test of
  // these users would ask it, and Chromium logs that answer as a console error.
  expect((await request.delete('/simulator-api/workflow-module/loan-approval')).status()).toBe(204);
});

// The counts the header toggle should show, asked straight from the simulator with the same
// conditions: the base path of each list and the default primary filter of the interview.
async function countsOfTheSimulator(request: APIRequestContext) {
  const count = async (path: string, mode: string) => {
    const answer = await request.post(path, { data: { filters: [{ key: 'expected', mode }] } });
    expect(answer.status()).toBe(200);
    return (await answer.json()).counts[0].count as number;
  };
  return {
    myTasks: await count('/gui/api/v1/current-user/usertask/count', 'OpenTasksWithoutFollowUp'),
    allTasks: await count('/gui/api/v1/usertask/count', 'OpenTasksWithoutFollowUp'),
    cases: await count('/gui/api/v1/workflow/count', 'InProgress'),
  };
}

function countRequestsOf(page: Page) {
  const requests: Array<{ path: string; body: unknown }> = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/count')) {
      requests.push({ path, body: request.postDataJSON() });
    }
  });
  return requests;
}

test('NAV-006 the header toggle shows the three lists with counts', async ({ page, loginAs }) => {
  await loginAs('mary');
  await reportUserTask(page.request, { candidateGroups: ['LOAN_APPROVAL_USERS'] });
  await reportUserTask(page.request, { assignee: 'mary' });
  await reportWorkflow(page.request, { accessibleToUsers: ['mary'] });
  const expected = await countsOfTheSimulator(page.request);
  expect(expected.allTasks).toBeGreaterThan(expected.myTasks);

  await page.goto('/');

  const toggle = page.getByRole('group', { name: 'Lists' });
  await expect(toggle.getByRole('button')).toHaveText([
    `My tasks (${expected.myTasks})`,
    `All tasks (${expected.allTasks})`,
    `Cases (${expected.cases})`,
  ]);
  // Each part opens its list without any narrowing.
  await toggle.getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveURL('/tasks');
  await toggle.getByRole('button', { name: /^Cases/ }).click();
  await expect(page).toHaveURL('/workflows');
  await toggle.getByRole('button', { name: /^My tasks/ }).click();
  await expect(page).toHaveURL('/my-tasks');
});

test('NAV-037 My tasks counts with the base path current-user', async ({ page, loginAs }) => {
  await loginAs('john');
  const countRequests = countRequestsOf(page);
  const before = await countsOfTheSimulator(page.request);
  // A task that names john as a candidate is his own, although nobody is assigned to it.
  await reportUserTask(page.request, { candidateUsers: ['john'] });

  await page.goto('/');

  await expect(page.getByRole('button', { name: /^My tasks/ })).toHaveText(`My tasks (${before.myTasks + 1})`);
  const myTasksRequests = countRequests.filter(({ path }) => path === '/gui/api/v1/current-user/usertask/count');
  expect(myTasksRequests.length).toBeGreaterThan(0);
  expect(JSON.stringify(countRequests.map(({ body }) => body))).not.toContain('assignee');
});

test('NAV-010 counts are asked again on open, on list open and on return to the tab', async ({ page, loginAs }) => {
  await loginAs('mary');
  const countRequests = countRequestsOf(page);
  const countPaths = ['/gui/api/v1/current-user/usertask/count', '/gui/api/v1/usertask/count', '/gui/api/v1/workflow/count'];
  const expectAllCountsAskedAgain = async () => {
    await expect.poll(() => countPaths.every((path) => countRequests.some((request) => request.path === path))).toBe(true);
    countRequests.length = 0;
  };

  // When the application opens.
  await page.goto('/');
  await expectAllCountsAskedAgain();

  // When the user opens a list.
  await page.getByRole('button', { name: /^All tasks/ }).click();
  await expectAllCountsAskedAgain();

  // When the user comes back to the tab.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expectAllCountsAskedAgain();

  // A new task shows after the return to the tab.
  const before = await countsOfTheSimulator(page.request);
  await reportUserTask(page.request, { assignee: 'mary' });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('button', { name: /^My tasks/ })).toHaveText(`My tasks (${before.myTasks + 1})`);
});

test('NAV-010 a count in the header toggle uses the default primary filter', async ({ page, loginAs }) => {
  await loginAs('mary');
  const countRequests = countRequestsOf(page);
  await page.goto('/');
  await expect.poll(() => countRequests.length).toBeGreaterThanOrEqual(3);

  // The status line of the list asks counts of its own; the header names its counts `toggle`.
  const modesOf = (path: string) => countRequests
    .filter((request) => request.path === path)
    .flatMap(({ body }) => (body as { filters: Array<{ key: string; mode: string }> }).filters)
    .filter(({ key }) => key === 'toggle')
    .map(({ mode }) => mode);
  expect(new Set(modesOf('/gui/api/v1/current-user/usertask/count'))).toEqual(new Set(['OpenTasksWithoutFollowUp']));
  expect(new Set(modesOf('/gui/api/v1/usertask/count'))).toEqual(new Set(['OpenTasksWithoutFollowUp']));
  expect(new Set(modesOf('/gui/api/v1/workflow/count'))).toEqual(new Set(['InProgress']));
});

test('NAV-009 every text uses the word Case and never mixes it', async ({ page, loginAs }) => {
  await loginAs('mary');
  await page.goto('/workflows');

  await expect(page.getByRole('button', { name: /^Cases \(\d+\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
  const allTexts = await page.locator('body').innerText();
  expect(allTexts).not.toMatch(/workflow|process|instance/i);

  // The English language file names a case with that word only.
  const englishTexts = Object.values(JSON.parse(readFileSync('packages/ui/src/i18n/en.json', 'utf8'))).join('\n');
  expect(englishTexts).not.toMatch(/workflow|process|instance/i);
});

test('NAV-011 the menu shows the user badge with initials and details on mouse-over', async ({ page, loginAs }) => {
  await loginAs('mary');
  await page.goto('/');

  await page.getByRole('button', { name: 'Open the menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });
  const badge = menu.getByLabel('MD');
  await expect(badge).toHaveText('MD');
  await expect(badge).toHaveCSS('border-radius', '50%');
  await expect(menu).toContainText('Mary');

  await badge.hover();
  // The mouse may cross another entry of the menu on its way, and that tooltip may still be
  // fading out. So the test picks the tooltip of the badge.
  const details = page.getByRole('tooltip').filter({ hasText: 'User id: mary' });
  await expect(details).toContainText('Mary Doe');
  await expect(details).toContainText('User id: mary');
  await expect(details).toContainText('Email: mary@doe.com');
});

test('NAV-011 without a long form of the name the initials come from the user id', async ({ page, loginAs }) => {
  await loginAs('john');
  await page.route('**/gui/api/v1/app/current-user', async (route) => {
    const answer = await route.fetch();
    const { display: _longForm, ...user } = await answer.json();
    await route.fulfill({ response: answer, json: user });
  });
  await page.goto('/');

  await page.getByRole('button', { name: 'Open the menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu' }).getByLabel('J', { exact: true })).toHaveText('J');
});

test('NAV-013 the header shows title, toggle, user and menu', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');

  const header = page.getByRole('banner');
  const title = header.getByRole('link', { name: 'ACME Business Cockpit' });
  const toggle = header.getByRole('group', { name: 'Lists' });
  const user = header.getByLabel('User logged in');
  const menu = header.getByRole('button', { name: 'Open the menu' });
  await expect(title).toBeVisible();
  await expect(toggle).toBeVisible();
  await expect(user).toHaveText('Jane');
  await expect(menu).toBeVisible();

  // From left to right in this order, the title at the very left.
  const leftOf = async (locator: Locator) => (await locator.boundingBox())!.x;
  const headerLeft = await leftOf(header);
  expect(await leftOf(title) - headerLeft).toBeLessThan(40);
  expect(await leftOf(title)).toBeLessThan(await leftOf(toggle));
  expect(await leftOf(toggle)).toBeLessThan(await leftOf(user));
  expect(await leftOf(user)).toBeLessThan(await leftOf(menu));
  // Nothing else in the header: no second bar and no other button.
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(header.getByRole('button')).toHaveCount(4);
});

async function openTheMenu(page: Page) {
  await page.getByRole('button', { name: 'Open the menu' }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });
  await expect(menu).toBeVisible();
  return menu;
}

test('NAV-029 the menu lists screens, notifications, languages and logout', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');

  const menu = await openTheMenu(page);
  await expect(menu.getByRole('link')).toHaveText(['My tasks', 'All tasks', 'Cases', 'Notifications']);
  const languageSwitch = menu.getByRole('group', { name: 'Language' });
  await expect(languageSwitch.getByRole('button')).toHaveText(['English', 'Deutsch', 'Français', 'Español']);
  await expect(menu.getByRole('button', { name: 'Log out' })).toBeVisible();

  // From top to bottom: the user, the entries, the language switch, the logout at the end.
  const topOf = async (locator: Locator) => (await locator.boundingBox())!.y;
  expect(await topOf(menu.getByLabel('JD'))).toBeLessThan(await topOf(menu.getByRole('link').first()));
  expect(await topOf(menu.getByRole('link').last())).toBeLessThan(await topOf(languageSwitch));
  expect(await topOf(languageSwitch)).toBeLessThan(await topOf(menu.getByRole('button', { name: 'Log out' })));

  // An entry opens its screen and closes the menu.
  await menu.getByRole('link', { name: 'Notifications' }).click();
  await expect(page).toHaveURL('/notifications');
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notifications');

  // The language switch changes every text at once.
  await (await openTheMenu(page)).getByRole('button', { name: 'Deutsch' }).click();
  const germanMenu = page.getByRole('navigation', { name: 'Menü' });
  await expect(germanMenu.getByRole('link')).toHaveText(['Meine Aufgaben', 'Alle Aufgaben', 'Vorgänge', 'Benachrichtigungen']);
  await expect(germanMenu.getByRole('group', { name: 'Sprache' })).toBeVisible();
  await expect(germanMenu.getByRole('button', { name: 'Abmelden' })).toBeVisible();
});

test('NAV-031 the title links to the start page in every view', async ({ page, loginAs }) => {
  await loginAs('jane');
  for (const screen of ['/tasks', '/workflows', '/notifications', '/my-tasks']) {
    await page.goto(screen);
    const title = page.getByRole('banner').getByRole('link', { name: 'ACME Business Cockpit' });
    await expect(title).toHaveAttribute('href', '/my-tasks');
    await title.click();
    await expect(page).toHaveURL('/my-tasks');
  }
  // The title is the text of GET /app/info and sits at the very left.
  const info = await (await page.request.get('/gui/api/v1/app/info')).json();
  await expect(page.getByRole('banner').getByRole('link').first()).toHaveText(info.titleLong);
});

test('NAV-038 every screen sets the title of the browser tab', async ({ page, loginAs }) => {
  await loginAs('jane');
  const expectedTitles: Array<[string, string]> = [
    ['/my-tasks', 'My tasks - Cockpit'],
    ['/tasks', 'All tasks - Cockpit'],
    ['/workflows', 'Cases - Cockpit'],
    ['/notifications', 'Notifications - Cockpit'],
  ];
  for (const [screen, title] of expectedTitles) {
    await page.goto(screen);
    await expect(page).toHaveTitle(title);
  }

  // Moving inside the application sets the title as well, and it has no count.
  await page.getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveTitle('All tasks - Cockpit');
  await expect(page.getByRole('button', { name: /^All tasks \(\d+\)$/ })).toBeVisible();
  expect(await page.title()).not.toMatch(/\d/);

  // The title follows a switch of the language.
  await (await openTheMenu(page)).getByRole('button', { name: 'Deutsch' }).click();
  await expect(page).toHaveTitle('Alle Aufgaben - Cockpit');

  // A part of a module that sets its own title is overruled at the next change of the screen.
  await page.evaluate(() => { document.title = 'set by a module'; });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Vorgänge/ }).click();
  await expect(page).toHaveTitle('Vorgänge - Cockpit');

  // A task and a case show their title in the language of the user once their data is there.
  const userTaskId = await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Check order 4711', de: 'Bestellung 4711 prüfen' } });
  const workflowId = await reportWorkflow(page.request, { accessibleToUsers: ['jane'], title: { en: 'Order 4711', de: 'Bestellung 4711' } });
  await page.goto(`/aufgaben/${userTaskId}`);
  await expect(page).toHaveTitle('Bestellung 4711 prüfen - Cockpit');
  await page.goto(`/vorgaenge/${workflowId}`);
  await expect(page).toHaveTitle('Bestellung 4711 - Cockpit');

  // Until the data of the case is there, the tab shows the word for a case.
  await page.route(`**/gui/api/v1/workflow/${workflowId}`, () => {});
  await page.goto(`/vorgaenge/${workflowId}`);
  await expect(page.getByRole('main').getByRole('progressbar')).toBeVisible();
  await expect(page).toHaveTitle('Fall - Cockpit');
});

test('NAV-032 every control is a component of MUI', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Cases \(\d+\)$/ })).toBeVisible();

  const plainControls = () => page.evaluate(() => [...document.querySelectorAll(
    'button, a, input, select, textarea, [role=button], [role=link], [role=menuitem], [role=checkbox]')]
    // The input inside a checkbox or a switch of MUI has no class of its own; the component around it has.
    .filter((control) => ![control, control.parentElement].some((element) => [...(element?.classList ?? [])].some((name) => name.startsWith('Mui'))))
    .map((control) => control.outerHTML.slice(0, 120)));

  expect(await plainControls()).toEqual([]);
  await openTheMenu(page);
  expect(await plainControls()).toEqual([]);
  // No native select: a choice is a component of MUI as well.
  await expect(page.locator('select')).toHaveCount(0);
});

test('NAV-034 moving between screens loads no page', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Cases/ })).toBeVisible();
  const pageLoads: string[] = [];
  page.on('request', (request) => request.resourceType() === 'document' && pageLoads.push(request.url()));
  // A mark on the window object is gone as soon as the browser loads a page.
  await page.evaluate(() => { (window as unknown as { stillTheSamePage: boolean }).stillTheSamePage = true; });

  await page.getByRole('button', { name: /^All tasks/ }).click();
  await expect(page).toHaveURL('/tasks');
  await page.getByRole('button', { name: /^Cases/ }).click();
  await expect(page).toHaveURL('/workflows');
  await (await openTheMenu(page)).getByRole('link', { name: 'Notifications' }).click();
  await expect(page).toHaveURL('/notifications');
  await page.getByRole('banner').getByRole('link', { name: 'ACME Business Cockpit' }).click();
  await expect(page).toHaveURL('/my-tasks');
  await page.goBack();
  await expect(page).toHaveURL('/notifications');
  await page.goBack();
  await expect(page).toHaveURL('/workflows');
  await page.goForward();
  await expect(page).toHaveURL('/notifications');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notifications');

  expect(pageLoads).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { stillTheSamePage?: boolean }).stillTheSamePage)).toBe(true);
});

const languageFiles = ['en', 'de', 'fr', 'es'].map((language) => `packages/ui/src/i18n/${language}.json`);

function sourcesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : sourcesOf(path);
    }
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('I18N-001 all texts are in one file per language', async ({ page, loginAs }) => {
  // One file per language of the interview, each with the same keys.
  const keysOf = (file: string) => Object.keys(JSON.parse(readFileSync(file, 'utf8'))).sort();
  for (const file of languageFiles) {
    expect(keysOf(file), file).toEqual(keysOf(languageFiles[0]));
  }

  // No text written into the code: no words between the tags of JSX, and no words in a label.
  for (const source of sourcesOf('packages/ui/src').filter((path) => path.endsWith('.tsx'))) {
    const code = readFileSync(source, 'utf8');
    expect(code, source).not.toMatch(/>\s*[A-Za-zÄÖÜäöü][^<>{}=;()]*<\//);
    expect(code, source).not.toMatch(/(aria-label|title|label|placeholder)="[A-Za-z][^"]*"/);
  }

  // Each language shows its own texts.
  await loginAs('jane');
  await page.goto('/workflows');
  for (const [language, heading] of [['Français', 'Dossiers'], ['Español', 'Casos'], ['Deutsch', 'Vorgänge'], ['English', 'Cases']]) {
    // The burger icon is the last button of the header, whatever its label in the language.
    await page.getByRole('banner').getByRole('button').last().click();
    await page.getByRole('navigation').getByRole('button', { name: language }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
});

test.describe('in a browser set to German', () => {
  test.use({ locale: 'de-DE' });

  test('I18N-002 the user interface starts in English', async ({ page, loginAs }) => {
    await loginAs('jane');
    await page.goto('/workflows');

    // The default language of the interview, not the language of the browser.
    expect(await page.evaluate(() => navigator.language)).toBe('de-DE');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');
    await expect(page.getByRole('button', { name: /^My tasks/ })).toBeVisible();
    await expect(page).toHaveTitle('Cases - Cockpit');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

// Chooses a language in the menu and closes the menu again.
async function chooseLanguage(page: Page, nameOfTheLanguage: string) {
  // The burger icon is the last button of the header, whatever its label in the language.
  await page.getByRole('banner').getByRole('button').last().click();
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage }).click();
  await page.keyboard.press('Escape');
}

// Serves a language file of the dev server without the given key, as if a translation was missing.
async function leaveOutText(page: Page, language: string, key: string) {
  await page.route(`**/src/i18n/${language}.json?import*`, async (route) => {
    const answer = await route.fetch();
    const module = await answer.text();
    const withoutTheKey = module.split('\n').filter((line) => !line.trim().startsWith(`"${key}":`)).join('\n');
    expect(withoutTheKey).not.toBe(module);
    await route.fulfill({ response: answer, body: withoutTheKey });
  });
}

test('I18N-004 a missing translation falls back to the default language', async ({ page, loginAs }) => {
  await loginAs('jane');
  await leaveOutText(page, 'de', 'lists.cases');
  await page.goto('/workflows');

  await chooseLanguage(page, 'Deutsch');

  // German where there is a text, English where the German one is missing.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');
  await expect(page.getByRole('button', { name: /^Meine Aufgaben/ })).toBeVisible();
});

test('I18N-004 without the default language it falls back to the first language there is', async ({ page, loginAs }) => {
  await loginAs('jane');
  await leaveOutText(page, 'es', 'lists.cases');
  await leaveOutText(page, 'en', 'lists.cases');
  await page.goto('/workflows');

  await chooseLanguage(page, 'Español');

  // English is missing as well, so the first file that has the text, German, gives it.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vorgänge');
  await expect(page.getByRole('button', { name: /^Mis tareas/ })).toBeVisible();
});

test('I18N-005 numbers and dates follow the chosen language', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.route('**/gui/api/v1/current-user/usertask/count', async (route) => {
    await route.fulfill({ json: { serverTimestamp: new Date().toISOString(), counts: [{ key: 'toggle', count: 1234567 }] } });
  });
  await page.goto('/');

  await expect(page.getByRole('button', { name: /^My tasks/ })).toHaveText('My tasks (1,234,567)');
  await chooseLanguage(page, 'Deutsch');
  await expect(page.getByRole('button', { name: /^Meine Aufgaben/ })).toHaveText('Meine Aufgaben (1.234.567)');
  await chooseLanguage(page, 'Français');
  // French groups the digits with a narrow no-break space.
  await expect(page.getByRole('button', { name: /^Mes tâches/ })).toHaveText('Mes tâches (1\u202f234\u202f567)');

  // The dates the lists show come from the same formatters of the user interface.
  const christmasEve = '2026-12-24T18:30:00';
  expect(formatDate('en', christmasEve)).toBe('Dec 24, 2026');
  expect(formatDate('de', christmasEve)).toBe('24.12.2026');
  expect(formatDate('fr', christmasEve)).toBe('24 déc. 2026');
  expect(formatDate('es', christmasEve)).toBe('24 dic 2026');
  // A date with a time is the date, a space and the time (COL-019).
  expect(formatDateTime('en', christmasEve)).toMatch(/^Dec 24, 2026 6:30\sPM$/);
  expect(formatDateTime('de', christmasEve)).toBe('24.12.2026 18:30');
  expect(formatNumber('es', 1234567)).toBe('1.234.567');
});

test('I18N-006 the build fails for a missing key and names file and key', () => {
  const copyOfTheTexts = mkdtempSync(join(tmpdir(), 'texts-'));
  for (const file of languageFiles) {
    copyFileSync(file, join(copyOfTheTexts, file.split('/').at(-1)!));
  }
  const frenchFile = join(copyOfTheTexts, 'fr.json');
  const { 'menu.logout': _left, ...frenchWithoutLogout } = JSON.parse(readFileSync(frenchFile, 'utf8'));
  writeFileSync(frenchFile, JSON.stringify(frenchWithoutLogout, null, 2));

  // The check is part of the build: `npm run build` runs it in `prebuild`, before anything else.
  const build = spawnSync('npm', ['run', 'build', '--workspace', 'packages/ui'], {
    encoding: 'utf8',
    env: { ...process.env, BC_TEXTS_FOLDER: copyOfTheTexts },
  });
  expect(build.status).not.toBe(0);
  expect(build.stderr).toContain('fr.json misses the key "menu.logout"');
  expect(build.stdout).not.toContain('vite build');

  // The files of the repository are complete.
  const check = spawnSync('npm', ['run', 'check:texts', '--workspace', 'packages/ui'], { encoding: 'utf8' });
  expect(check.status, check.stderr).toBe(0);
});

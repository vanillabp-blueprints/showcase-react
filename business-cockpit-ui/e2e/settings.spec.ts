import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { columnWidthSetting, primaryFilterSetting } from '../packages/ui/src/settings/settingKeys.ts';
import { expect, test } from './fixtures/login.ts';

const settingsPath = '/gui/api/v1/app/current-user/settings/';

function settingsRequestsOf(page: Page) {
  const requests: Array<{ method: string; key: string; body: unknown }> = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith(settingsPath)) {
      requests.push({ method: request.method(), key: decodeURIComponent(path.slice(settingsPath.length)), body: request.postDataJSON() });
    }
  });
  return requests;
}

// Chooses a language in the menu and closes the menu again.
async function chooseLanguage(page: Page, nameOfTheLanguage: string) {
  // The burger icon is the last button of the header, whatever its label in the language.
  await page.getByRole('banner').getByRole('button').last().click();
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage }).click();
  await page.keyboard.press('Escape');
}

function sourcesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : sourcesOf(path);
    }
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

const fileOfTheSettingsService = join('packages', 'ui', 'src', 'settings', 'settingsService.ts');
const fileOfTheClients = join('packages', 'ui', 'src', 'api', 'clients.ts');

test('SET-001 one settings service makes every settings call', async ({ page, loginAs }) => {
  // No other code of the user interface reaches the settings endpoints.
  for (const source of sourcesOf(join('packages', 'ui', 'src')).filter((path) => path !== fileOfTheSettingsService && path !== fileOfTheClients)) {
    const code = readFileSync(source, 'utf8');
    expect(code, source).not.toMatch(/UserSettingsApi|SettingOfCurrentUser|current-user\/settings/);
  }

  // The language of the menu is a setting, written through the service.
  await loginAs('jane');
  const requests = settingsRequestsOf(page);
  await page.goto('/workflows');
  await chooseLanguage(page, 'Deutsch');

  await expect.poll(() => requests.filter(({ method }) => method === 'PUT')).toEqual([
    { method: 'PUT', key: 'bc:language', body: 'de' },
  ]);
  // It follows the user into another browser.
  const otherBrowser = await page.context().browser()!.newContext({ baseURL: 'http://127.0.0.1:8079' });
  const otherPage = await otherBrowser.newPage();
  await otherPage.request.post('/dev-shell/user/jane');
  await otherPage.goto('/workflows');
  await expect(otherPage.getByRole('heading', { level: 1 })).toHaveText('Vorgänge');
  await otherBrowser.close();
});

test('SET-002 a setting read once comes from the cache', async ({ page, loginAs }) => {
  await loginAs('mary');
  const requests = settingsRequestsOf(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^My tasks/ })).toBeVisible();

  await chooseLanguage(page, 'Español');
  await chooseLanguage(page, 'English');
  await page.getByRole('button', { name: /^Cases/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');
  await page.getByRole('button', { name: /^My tasks/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My tasks');

  // One read of the language and one of the look when the application opens, although strict mode
  // starts the frame twice, and one read of the primary filter of each list, also when My tasks
  // opens again. The widths of the columns are settings as well, one per column and list, and each
  // is read once too. No read after the changes.
  const reads = requests.filter(({ method }) => method === 'GET').map(({ key }) => key);
  const settingsOfTheFrame = ['bc:language', 'bc:theme'];
  const settingsOfTheLists = ['bc:my-tasks:primaryFilter', 'bc:cases:primaryFilter'];
  expect(reads).toEqual(expect.arrayContaining([...settingsOfTheFrame, ...settingsOfTheLists]));
  const isTheWidthOfAColumn = (key: string) => key.startsWith('bc:columns:my-tasks:width:') || key.startsWith('bc:columns:cases:width:');
  expect(reads.filter((key) => !settingsOfTheFrame.includes(key) && !settingsOfTheLists.includes(key)).every(isTheWidthOfAColumn)).toBe(true);
  expect(new Set(reads).size).toBe(reads.length);
});

test('SET-004 no setting in localStorage, sessionStorage or a cookie', async ({ page, loginAs }) => {
  for (const source of sourcesOf(join('packages', 'ui', 'src'))) {
    const codeWithoutComments = readFileSync(source, 'utf8').replace(/\/\/.*$/gm, '');
    expect(codeWithoutComments, source).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB/);
  }

  await loginAs('john');
  const cookiesBefore = (await page.context().cookies()).map(({ name }) => name);
  await page.goto('/');
  await chooseLanguage(page, 'Français');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes tâches');

  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect((await page.context().cookies()).map(({ name }) => name)).toEqual(cookiesBefore);
});

test('SET-005 keys use the colon and no dot', async ({ page, loginAs }) => {
  await loginAs('jane');
  const requests = settingsRequestsOf(page);
  await page.goto('/');
  await chooseLanguage(page, 'Deutsch');
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(2);

  for (const { key } of requests) {
    expect(key).toMatch(/^bc(:[A-Za-z0-9_-]+)+$/);
  }
  // The keys of the lists follow the same scheme, a path in a key included.
  expect(primaryFilterSetting('my-tasks')).toBe('bc:my-tasks:primaryFilter');
  expect(columnWidthSetting('cases', 'details.customer.name')).toBe('bc:columns:cases:width:details:customer:name');

  // The server refuses a dot, so a key with a dot would lose the setting.
  const withADot = await page.request.put(`${settingsPath}bc:columns:cases:width:details.customer`, { data: 120 });
  expect(withADot.status()).toBe(400);
});

test('SET-006 a change is written at once, a fast change after a pause', async ({ page, loginAs }) => {
  await loginAs('mary');
  await page.goto('/workflows');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cases');

  // The server answers slowly. The page changes at once and does not wait for it.
  let writeArrived: () => void = () => {};
  const theWriteArrived = new Promise<void>((arrived) => { writeArrived = arrived; });
  let answerTheWrite: () => void = () => {};
  const theWriteMayBeAnswered = new Promise<void>((answer) => { answerTheWrite = answer; });
  // The client encodes the colons of the key in the path.
  await page.route((url) => decodeURIComponent(url.pathname) === `${settingsPath}bc:language`, async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    writeArrived();
    await theWriteMayBeAnswered;
    await route.continue();
  });
  await chooseLanguage(page, 'Deutsch');

  await theWriteArrived;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vorgänge');
  answerTheWrite();
  // A fast change, such as dragging the border of a column, waits for a pause. The unit test of
  // the settings service proves it with a fake clock, because no list can be resized yet.
});

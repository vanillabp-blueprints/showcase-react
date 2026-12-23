import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';

const loginPathOfTheBackend = '/oauth2/authorization/keycloak';

// The login ends while the page works: the simulator forgets the login, and the next request of
// the GUI API, the information about the application, answers 401. It waits for the answer about
// the current user, so that answer still names the user, as it would just before the end.
async function endTheLoginAtTheNextRequest(page: Page, logout: () => Promise<void>) {
  const currentUserAnswered = page.waitForResponse((response) => response.url().endsWith('/gui/api/v1/app/current-user'));
  await page.route(
    '**/gui/api/v1/app/info',
    async (route) => {
      await currentUserAnswered;
      await logout();
      await route.fulfill({ status: 401 });
    },
    { times: 1 },
  );
}

function sourcesOfTheUserInterface(folder = 'packages/ui/src'): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : sourcesOfTheUserInterface(path);
    }
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('AUTH-002 without a body of current-user the browser goes to the login', async ({ page, loginAs }) => {
  // The backend sends a page without a login to the login itself. So the page is opened with a
  // login, and the answer about the current user comes without a body, as after a login that has
  // not reached the cookie yet.
  await loginAs('jane');
  await page.route('**/gui/api/v1/app/current-user', (route) => route.fulfill({ status: 200, body: '' }), { times: 1 });

  await page.goto('/');

  await expect(page).toHaveURL(loginPathOfTheBackend);
});

test('AUTH-002 after a 401 of current-user the browser goes to the login', async ({ page, loginAs, logout }) => {
  await loginAs('jane');
  // The login ends after the page has loaded and before the user interface asks for the user.
  let statusOfCurrentUser: number | undefined;
  await page.route('**/gui/api/v1/app/current-user', async (route) => {
    await logout();
    const answer = await route.fetch({ headers: { ...route.request().headers(), cookie: '' } });
    statusOfCurrentUser = answer.status();
    await route.fulfill({ response: answer });
  }, { times: 1 });

  await page.goto('/');

  await expect(page).toHaveURL(loginPathOfTheBackend);
  expect(statusOfCurrentUser).toBe(401);
});

test('without a chosen user the simulator for the dev shells answers 200 without a body', async ({ request }) => {
  const answer = await request.get('/official-api/gui/api/v1/app/current-user');

  expect(answer.status()).toBe(200);
  expect(await answer.text()).toBe('');
});

test('AUTH-003 after the login the user interface shows the user', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(loginPathOfTheBackend);

  await page.getByRole('button', { name: 'jane' }).click();

  // Back on the start page, the list of the user's own tasks.
  await expect(page).toHaveURL('/my-tasks');
  await expect(page.getByRole('banner')).toContainText('ACME Business Cockpit');
  await expect(page.getByLabel('User logged in')).toHaveText('Jane');
});

test('AUTH-004 a later 401 sends the browser to the login', async ({ page, loginAs, logout }) => {
  await loginAs('jane');
  await endTheLoginAtTheNextRequest(page, logout);

  await page.goto('/');

  await expect(page).toHaveURL(loginPathOfTheBackend);
  await expect(page.getByRole('heading', { name: 'Simulated login' })).toBeVisible();
  await expect(page.getByText(/error/i)).toHaveCount(0);
});

test('AUTH-005 the user interface has no login form and no rights check', async ({ page, loginAs }) => {
  // A user in no group sees the same frame: the server decides what a user sees.
  await loginAs('visitor');
  await page.goto('/');

  await expect(page.getByLabel('User logged in')).toHaveText('Vera');
  await expect(page.locator('input[type=password]')).toHaveCount(0);
  for (const source of sourcesOfTheUserInterface()) {
    const text = readFileSync(source, 'utf8');
    expect(text, source).not.toMatch(/type=["']password["']|password/i);
    expect(text, source).not.toMatch(/groupIdsOf\([^)]*\)\.(includes|some|indexOf)/);
  }
});

test('AUTH-006 no request runs in the background only to stay logged in', async ({ page, loginAs }) => {
  await page.clock.install();
  await loginAs('jane');
  await page.goto('/');
  await expect(page.getByLabel('User logged in')).toHaveText('Jane');
  // The counts of the header and the first page of the list belong to the opening of the
  // application. The count of the chosen primary filter comes with that page.
  await expect(page.getByRole('button', { name: /^Cases \(\d+\)$/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { pressed: true })).toHaveText(/\(\d+\)$/);

  const laterRequests: string[] = [];
  page.on('request', (request) => laterRequests.push(request.url()));
  // Longer than the lifetime of the login cookie, twelve hours.
  await page.clock.runFor('13:00:00');

  expect(laterRequests).toEqual([]);
});

test('AUTH-008 the groups come from current-user, not from the token', async ({ page, context, loginAs }) => {
  await loginAs('mary');
  // The login cookie of the simulator names only the user, as the token names no groups. So every
  // group the menu shows comes from an answer of the backend, which asks the user directory.
  const cookies = await context.cookies();
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) {
    expect(decodeURIComponent(cookie.value), cookie.name).not.toContain('LOAN_APPROVAL_USERS');
  }
  const currentUser = await (await page.request.get('/gui/api/v1/app/current-user')).json();
  const groupsOfTheUserDirectory = (currentUser.groups as Array<{ id: string }>).map((group) => group.id);
  expect(groupsOfTheUserDirectory).toEqual(['LOAN_APPROVAL_USERS']);

  await page.goto('/');

  // The overview of roles and rights opens on mouse-over of the name in the menu. The roles the
  // organisation gives are the groups of current-user.
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation', { name: 'Menu' }).getByText('Mary', { exact: true }).hover();
  const overview = page.getByRole('dialog', { name: 'Roles and rights' });
  const rowsGivenByTheOrganisation = overview.locator('tbody tr').filter({ has: page.getByRole('cell', { name: 'Organisation', exact: true }) });
  await expect(rowsGivenByTheOrganisation.first()).toBeVisible();
  const namesGivenByTheOrganisation = new Set(await rowsGivenByTheOrganisation.locator('td:first-child').allTextContents());
  expect([...namesGivenByTheOrganisation].sort()).toEqual(groupsOfTheUserDirectory);
});

/** Collects every console error and every uncaught error of the page, but the normal 404 answers. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

// The task 4711 of the deep links does not exist. Its page says so, and that is no error.
const theTaskDoesNotExist = 'This task does not exist, or you may not see it.';

test('AUTH-009 a deep link without a login gets the login before index.html', async ({ page, loginAs, logout }) => {
  // An earlier test may have left another language for john. Signing him in once resets his
  // settings, and the test then starts without a login.
  await loginAs('john');
  await logout();
  const errors = errorsOf(page);
  const filesOfTheUserInterface: string[] = [];
  page.on('request', (request) => {
    if (!request.url().includes(loginPathOfTheBackend) && request.resourceType() !== 'document') {
      filesOfTheUserInterface.push(request.url());
    }
  });
  const deepLink = await page.request.get('/tasks/4711', { headers: { accept: 'text/html' }, maxRedirects: 0 });
  expect(deepLink.status()).toBe(302);
  expect(deepLink.headers().location).toBe(loginPathOfTheBackend);

  await page.goto('/tasks/4711');
  await expect(page).toHaveURL(loginPathOfTheBackend);
  expect(filesOfTheUserInterface).toEqual([]);

  await page.getByRole('button', { name: 'john' }).click();
  await expect(page).toHaveURL('/tasks/4711');
  await expect(page.getByLabel('User logged in')).toHaveText('John');
  await expect(page.getByRole('main')).toContainText(theTaskDoesNotExist);
  expect(errors).toEqual([]);
});

test('AUTH-010 after a 401 the user is back on the same screen', async ({ page, loginAs, logout }) => {
  await loginAs('jane');
  const errors = errorsOf(page);
  await endTheLoginAtTheNextRequest(page, logout);

  await page.goto('/tasks/4711');

  await expect(page).toHaveURL(loginPathOfTheBackend);
  await page.getByRole('button', { name: 'jane' }).click();
  await expect(page).toHaveURL('/tasks/4711');
  await expect(page.getByLabel('User logged in')).toHaveText('Jane');
  await expect(page.getByRole('main')).toContainText(theTaskDoesNotExist);
  // Chromium logs each answer 401 of the ended login, which the test causes on purpose.
  expect(errors.filter((text) => !text.includes('status of 401'))).toEqual([]);
});

test('AUTH-007 the logout ends the session and a reload asks for a new login', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/');
  await expect(page.getByLabel('User logged in')).toHaveText('Jane');

  const logoutRequest = page.waitForRequest((request) => request.url().endsWith('/logout'));
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();

  expect((await logoutRequest).resourceType()).toBe('document');
  await expect(page).toHaveURL(loginPathOfTheBackend);
  await page.reload();
  await expect(page).toHaveURL(loginPathOfTheBackend);
  await page.goto('/');
  await expect(page).toHaveURL(loginPathOfTheBackend);
});

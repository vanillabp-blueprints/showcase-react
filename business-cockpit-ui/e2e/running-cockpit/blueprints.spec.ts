// The user interface against a running cockpit backend, with the Business Cockpit blueprints as
// workflow modules. It runs only when BC_COCKPIT_URL names the backend, for example
// http://localhost:8080. Before, start the backend with the profile local and the nginx image, as
// the README of the backend repository says, and build the blueprints once:
//
//   sh e2e/running-cockpit/start-blueprints.sh build
//   node scripts/build-conformance.mjs
//   BC_COCKPIT_URL=http://localhost:8080 npx playwright test e2e/running-cockpit
//
// The three blueprint applications share the workflow module id loan-approval, so the test starts
// them one after the other on port 8081 and stops each afterwards.

import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, expect, test, type Page, type PlaywrightWorkerArgs } from '@playwright/test';
import { elementPrefix } from '@acme/bc-module-kit';
import { setUpTheConformanceModules } from '../conformance/setup.ts';
import { groupOfNobody } from '../fixtures/target.ts';

const cockpitUrl = process.env.BC_COCKPIT_URL;
const startScript = resolve('e2e', 'running-cockpit', 'start-blueprints.sh');
const addressOfTheBlueprint = 'http://localhost:8081/loan-approval';
const conformanceFolder = resolve('dist', 'conformance');
const portOfTheConformanceModules = 4173;
const storageStateFile = resolve('test-results', 'running-cockpit-user.json');

// jane works in all three blueprints: the header extension, the user task and the case details.
const blueprintUser = { id: 'jane', password: 'jane', group: 'LOAN_OFFICERS' };
// The user the blueprint applications and the conformance setup report with, of the profile local.
const bpmsApiUser = { username: 'local', password: 'local' };

test.skip(!cockpitUrl, 'runs only against a running cockpit; set BC_COCKPIT_URL');
test.describe.configure({ mode: 'serial' });
test.use({ baseURL: cockpitUrl });

function startBlueprint(name: string) {
  execFileSync('sh', [startScript, 'start', name], { stdio: 'inherit', env: { ...process.env, BC_COCKPIT_URL: cockpitUrl } });
}

function stopBlueprint() {
  execFileSync('sh', [startScript, 'stop'], { stdio: 'inherit' });
}

// Answers the id of the loan request, the business id of its case and user tasks. The cockpit keeps
// the rows of earlier runs, while the application forgets its loans when it stops, so the test
// looks for the rows of this loan only.
async function startALoanApproval(page: Page) {
  const answer = await page.request.get(`${addressOfTheBlueprint}/api/loan-requests/start?applicant=Jane%20Doe&amount=5000`);
  expect(answer.ok(), await answer.text()).toBe(true);
  return (await answer.text()).trim();
}

// The login of the backend goes through Keycloak and ends on the page the browser asked for.
async function logIn(page: Page) {
  await page.goto('/');
  await page.locator('#username').fill(blueprintUser.id);
  await page.locator('#password').fill(blueprintUser.password);
  await page.locator('#kc-login').click();
  await expect(page.getByLabel('User logged in')).toBeVisible();
}

function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The console names no address for a failed load, so the answers name it.
  page.on('response', (response) => {
    // The GUI API answers 404 for a setting the user never changed; the default applies then.
    const settingNeverChanged = response.status() === 404 && new URL(response.url()).pathname.includes('/app/current-user/settings/');
    if (response.status() >= 400 && !settingNeverChanged) {
      errors.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(message.text());
    }
  });
  return errors;
}

test('EXT-058 against a running cockpit the user task of the blueprint shows in the list and its page loads', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchForErrors(page);
  startBlueprint('user-task');
  try {
    const loanRequestId = await startALoanApproval(page);
    await logIn(page);
    await page.goto('/tasks');
    const row = page.getByRole('table', { name: 'All tasks' }).locator('tbody tr').filter({ hasText: loanRequestId });
    await expect(row).toBeVisible({ timeout: 60_000 });
    // The list part of the blueprint brings columns of its own.
    await expect(row.locator('[data-column^="module:"]').first()).toBeVisible();
    // A click opens the task in a tab of its own; the test opens its address in this page.
    await page.goto((await row.locator('[data-column="title"] a').getAttribute('href'))!);
    await expect(page.locator('[data-testid="task-form"] section[data-bc-area] > :not([data-bc-barrier])').first()).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    stopBlueprint();
  }
});

/** Moves to another screen the way a link of the cockpit does, without loading the page again. */
async function moveWithoutReload(page: Page, path: string) {
  await page.evaluate((path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

/** The names of every web component in the areas of the task page, also inside open shadow roots. */
function namesOfTheWebComponentsOnTheTaskPage(page: Page) {
  return page.locator('[data-testid="task-form"]').evaluate((form) => {
    const names = new Set<string>();
    const visit = (root: Element | ShadowRoot) => {
      for (const element of root.querySelectorAll('*')) {
        if (element.localName.includes('-') && customElements.get(element.localName)) names.add(element.localName);
        if (element.shadowRoot) visit(element.shadowRoot);
      }
    };
    visit(form);
    return [...names];
  });
}

test('EXT-044 EXT-045 against a running cockpit the parts of the blueprint carry the prefix of their module and load once', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchForErrors(page);
  const filesOfTheModule: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/wm/loan-approval/')) filesOfTheModule.push(path);
  });
  startBlueprint('user-task');
  try {
    const loanRequestIds = [await startALoanApproval(page), await startALoanApproval(page)];
    await logIn(page);
    await page.goto('/tasks');
    const rows = page.getByRole('table', { name: 'All tasks' }).locator('tbody tr');
    const addresses: string[] = [];
    for (const loanRequestId of loanRequestIds) {
      const row = rows.filter({ hasText: loanRequestId });
      await expect(row).toBeVisible({ timeout: 60_000 });
      addresses.push((await row.locator('[data-column="title"] a').getAttribute('href'))!);
    }
    const firstPart = page.locator('[data-testid="task-form"] section[data-bc-area] > :not([data-bc-barrier])').first();

    // The first task loads the parts, the second one of the same kind takes them from the registry.
    await moveWithoutReload(page, addresses[0]);
    await expect(firstPart).toBeVisible();
    const filesAfterTheFirstTask = [...filesOfTheModule];
    await moveWithoutReload(page, addresses[1]);
    await expect(page).toHaveURL(new RegExp(`${addresses[1]}$`));
    await expect(firstPart).toBeVisible();
    // The manifest may be read again once a minute (EXT-047). Every file of an entry comes once.
    for (const path of new Set(filesOfTheModule.filter((path) => path.endsWith('.js')))) {
      expect(filesOfTheModule.filter((each) => each === path), `${path} is fetched once`).toHaveLength(1);
    }
    expect(filesOfTheModule.filter((path) => path.endsWith('.js') && !filesAfterTheFirstTask.includes(path))).toEqual([]);

    const names = await namesOfTheWebComponentsOnTheTaskPage(page);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name.startsWith(`${elementPrefix('loan-approval')}-`), name).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    stopBlueprint();
  }
});

test('EXT-058 against a running cockpit the case of the blueprint shows in the list and its page loads', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchForErrors(page);
  startBlueprint('workflow-details');
  try {
    const loanRequestId = await startALoanApproval(page);
    await logIn(page);
    await page.goto('/workflows');
    const row = page.getByRole('table', { name: 'Cases' }).locator('tbody tr').filter({ hasText: loanRequestId });
    await expect(row).toBeVisible({ timeout: 60_000 });
    await page.goto((await row.locator('[data-column="title"] a').getAttribute('href'))!);
    await expect(page.locator('[data-testid="workflow-page"] section[data-bc-area] > *').first()).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    stopBlueprint();
  }
});

test('EXT-058 against a running cockpit the header shows the extension of the blueprint', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchForErrors(page);
  startBlueprint('header-extension');
  try {
    await logIn(page);
    await expect(page.locator('header [data-testid="header-parts"] > section > *').first()).toBeVisible({ timeout: 60_000 });
    expect(errors).toEqual([]);
  } finally {
    stopBlueprint();
  }
});

const idsOfTheConformanceModules = () =>
  readdirSync(join(conformanceFolder, 'wm'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

// The cockpit keeps a module once it registered, and has no way to remove it. The conformance
// modules are served only while their test runs. So afterwards they get a group nobody has, or the
// header of jane would ask them for their parts in the other tests and get 500.
async function hideTheConformanceModules(playwright: PlaywrightWorkerArgs['playwright']) {
  const requests = await playwright.request.newContext({ baseURL: cockpitUrl, httpCredentials: { ...bpmsApiUser, send: 'always' } });
  for (const moduleId of idsOfTheConformanceModules()) {
    const answer = await requests.post(`/bpms/api/v1_1/workflow-module/${encodeURIComponent(moduleId)}`, {
      data: { id: moduleId, uri: `http://localhost:${portOfTheConformanceModules}/wm/${moduleId}`, accessibleToGroups: [groupOfNobody] },
    });
    expect(answer.status(), await answer.text()).toBe(200);
  }
  await requests.dispose();
}

test.beforeAll(async ({ playwright }) => {
  if (cockpitUrl) await hideTheConformanceModules(playwright);
});

function serveTheConformanceModules(): ChildProcess {
  return spawn(process.execPath, ['serve.mjs'], {
    cwd: conformanceFolder,
    env: { ...process.env, PORT: String(portOfTheConformanceModules) },
    stdio: 'ignore',
  });
}

function runTheTestOfTheKit(pages: { moduleId: string; path: string }[]) {
  return new Promise<{ exitCode: number | null; output: string }>((done) => {
    const output: string[] = [];
    const kitTest = spawn(process.execPath, ['--test', 'cockpit.test.js'], {
      cwd: conformanceFolder,
      env: {
        ...process.env,
        BC_COCKPIT_URL: cockpitUrl,
        BC_USER_TASK_PAGES: pages.map(({ moduleId, path }) => `${moduleId}=${path}`).join(' '),
        BC_STORAGE_STATE: storageStateFile,
        BC_CHROMIUM_PATH: chromium.executablePath(),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    kitTest.stdout.on('data', (chunk: Buffer) => output.push(chunk.toString('utf8')));
    kitTest.stderr.on('data', (chunk: Buffer) => output.push(chunk.toString('utf8')));
    kitTest.on('close', (exitCode) => done({ exitCode, output: output.join('') }));
  });
}

test('EXT-058 against a running cockpit the conformance test passes with serve.mjs serving the modules', async ({ page, playwright }) => {
  test.setTimeout(300_000);
  const server = serveTheConformanceModules();
  try {
    await logIn(page);
    await page.context().storageState({ path: storageStateFile });
    const moduleIds = idsOfTheConformanceModules();
    const requestsOfTheReportingUser = await playwright.request.newContext({ baseURL: cockpitUrl, httpCredentials: { ...bpmsApiUser, send: 'always' } });
    const pages = await setUpTheConformanceModules(requestsOfTheReportingUser, `http://localhost:${portOfTheConformanceModules}`, moduleIds, blueprintUser);
    await requestsOfTheReportingUser.dispose();

    const { exitCode, output } = await runTheTestOfTheKit(pages);
    await test.info().attach('output of cockpit.test.js', { body: output, contentType: 'text/plain' });
    expect(exitCode, output).toBe(0);
  } finally {
    server.kill();
    await hideTheConformanceModules(playwright);
  }
});

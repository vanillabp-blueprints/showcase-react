// The browser tests of the button and the dialog "Start portfolio review": the host of the module
// kit loads the built micro-frontends in Chromium, the way a cockpit loads them. The cockpit has a
// header, which asks the entry Header of every module the user may see.
//
// The module API is answered in the browser, at the level of the network, so the button and the
// dialog run unchanged. What the module does with a request is proven by the Java tests of the
// module, and by dev-shell.test.js, which runs the dialog against the application.
//
// `npm test` builds before it runs these tests; they read dist/micro-frontends.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { findFrameworkCode } from '@acme/bc-module-kit/check';
import { startServer } from './server.js';

const projectDir = resolve(import.meta.dirname, '..', '..');
const microFrontends = join(projectDir, 'dist', 'micro-frontends');
const hostBundle = join(projectDir, 'build', 'test-host.js');

/** The cockpit asks the entry Header with the user who is logged in, with the groups the cockpit answers for that user. */
const grace = { id: 'grace', groups: [{ id: 'RISK_MANAGERS' }] };
const bob = { id: 'bob', groups: [{ id: 'RISK_TEAM' }] };
const john = { id: 'john', groups: [] };

/** The id of the build, which the last `npm run build` wrote into src/bc-build.js. Every name carries it. */
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const BUTTON = `loan-maintenance-${BUILD_ID}-start-review-button`;

let server;
let browser;

before(async () => {
  if (!existsSync(join(microFrontends, 'bc-manifest.json'))) {
    throw new Error('dist/micro-frontends/bc-manifest.json is missing. Run `npm run build` before these tests.');
  }
  await build({ entryPoints: [join(import.meta.dirname, 'page.js')], bundle: true, format: 'esm', outfile: hostBundle, logLevel: 'warning' });
  server = await startServer({
    files: { '/': join(import.meta.dirname, 'index.html'), '/host.js': hostBundle },
    folders: { '/wm/loan-maintenance/': microFrontends },
  });
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  await server?.close();
});

/**
 * Answers the module API in the browser. POST /api/portfolio-reviews answers `status`: 201 with a
 * new number by default, 400 with `problems`, 409 for a review which runs. It keeps every body it got.
 */
async function mockApi(page, { status = 201, problems = [] } = {}) {
  const received = [];
  await page.route('**/wm/loan-maintenance/api/portfolio-reviews', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fulfill({ status: 405 });
    received.push(request.postDataJSON());
    if (status === 400) return route.fulfill({ status, json: { problems } });
    if (status === 409) return route.fulfill({ status, json: { problems: [{ field: 'review', code: 'STILL_RUNNING' }] } });
    if (status !== 201) return route.fulfill({ status });
    return route.fulfill({ status: 201, json: { reviewNumber: `PR-2026-00000${received.length}` } });
  });
  return received;
}

async function openPage(query, api) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const received = await mockApi(page, api);
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, received };
}

const showHeader = (page) => page.evaluate(() => window.bcTest.showHeader());

/** The paths below /wm/ the page has loaded so far. */
const loadedFiles = (page) => page.evaluate(() => performance.getEntriesByType('resource')
  .map(({ name }) => new URL(name).pathname)
  .filter((path) => path.startsWith('/wm/')));

const manifest = () => JSON.parse(readFileSync(join(microFrontends, 'bc-manifest.json'), 'utf8'));

const dialogs = (page) => page.locator('dialog[data-bc-dialog]');

/** Opens the dialog with the button in the header, and waits for it. */
async function openDialog(page) {
  await page.getByTestId('start-review').click();
  await page.getByTestId('start-review-form').waitFor();
}

describe('the data entry Header', () => {
  it('AC-43 names the button for a risk manager, and for nobody else', async () => {
    const { page } = await openPage('?header');
    const answers = await page.evaluate(async (users) => [
      await window.bcTest.host.ask('loan-maintenance', 'Header', users.grace),
      await window.bcTest.host.ask('loan-maintenance', 'Header', users.bob),
      await window.bcTest.host.ask('loan-maintenance', 'Header', users.john),
      await window.bcTest.host.ask('loan-maintenance', 'Header', undefined),
    ], { grace, bob, john });
    assert.deepEqual(answers, [[{ entry: 'StartReview', element: BUTTON }], undefined, undefined, undefined]);
    await page.close();
  });

  it('asking it loads neither the dialog nor Vue', async () => {
    const { page } = await openPage('?header');
    await page.evaluate((user) => window.bcTest.host.ask('loan-maintenance', 'Header', user), grace);
    const loaded = await loadedFiles(page);
    assert.ok(loaded.includes(`/wm/loan-maintenance/${manifest().entries.Header}`), loaded.join(', '));
    assert.ok(!loaded.some((path) => /\/StartReview-/.test(path)), loaded.join(', '));
    for (const path of loaded.filter((loadedPath) => loadedPath.endsWith('.js'))) {
      const source = readFileSync(join(microFrontends, path.slice('/wm/loan-maintenance/'.length)), 'utf8');
      assert.deepEqual(findFrameworkCode(source), [], path);
    }
    await page.close();
  });
});

describe('a cockpit with a header', () => {
  it('AC-43 shows the button "Start portfolio review" to a risk manager, in a shadow root of its own', async () => {
    const { page, pageErrors } = await openPage('?header');
    assert.deepEqual(await showHeader(page), [{ moduleId: 'loan-maintenance', element: BUTTON }]);
    const button = page.getByTestId('start-review');
    assert.equal(await button.textContent(), 'Start portfolio review');
    // The style of the page does not reach the shadow root: the button of the page is green, this one is not.
    assert.notEqual(await button.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(0, 128, 0)');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-43 shows no button to a risk analyst, who sees the module, and none to a user without a group', async () => {
    for (const user of ['bob', 'john']) {
      const { page } = await openPage(`?header&user=${user}`);
      assert.deepEqual(await showHeader(page), []);
      assert.equal(await page.getByTestId('start-review').count(), 0, user);
      await page.close();
    }
  });

  it('AC-43 opens the dialog, sends the reason and says the number of the review in a notification', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openDialog(page);
    assert.equal(await dialogs(page).count(), 1);

    await page.getByTestId('review-reason').fill('  The market for real estate changed  ');
    await page.getByTestId('review-start').click();

    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received, [{ reason: 'The market for real estate changed' }]);
    const notifications = await page.evaluate(() => window.bcTest.notifications);
    assert.deepEqual(notifications.map(({ level, text }) => ({ level, text })), [{ level: 'success', text: 'The portfolio review was started. Its number is PR-2026-000001' }]);
    await page.close();
  });

  it('AC-43 needs a reason: an empty one and one of 201 characters are explained and nothing is sent', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openDialog(page);

    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'This field is required.');
    await page.getByTestId('review-reason').fill('x'.repeat(201));
    assert.equal(await page.getByTestId('review-reason-count').textContent(), '201 / 200');
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'The reason has at most 200 characters.');

    assert.deepEqual(received, []);
    assert.equal(await dialogs(page).count(), 1, 'the dialog stays open');
    await page.close();
  });

  it('AC-43 a second press while a requested review runs is refused with the message of the requirement', async () => {
    const { page } = await openPage('?header', { status: 409 });
    await showHeader(page);
    await openDialog(page);

    await page.getByTestId('review-reason').fill('Again');
    await page.getByTestId('review-start').click();

    assert.equal(await page.getByTestId('review-running').textContent(), 'A requested portfolio review is still running.');
    assert.equal(await dialogs(page).count(), 1, 'the dialog stays open');
    await page.close();
  });

  it('shows what the module found wrong, and says so when the module does not answer', async () => {
    const refused = await openPage('?header', { status: 400, problems: [{ field: 'reason', code: 'TOO_LONG' }] });
    await showHeader(refused.page);
    await openDialog(refused.page);
    await refused.page.getByTestId('review-reason').fill('A reason');
    await refused.page.getByTestId('review-start').click();
    assert.equal(await refused.page.getByTestId('problem-review-reason').textContent(), 'The reason has at most 200 characters.');
    await refused.page.getByTestId('review-refused').waitFor();
    await refused.page.close();

    const down = await openPage('?header', { status: 500 });
    await showHeader(down.page);
    await openDialog(down.page);
    await down.page.getByTestId('review-reason').fill('A reason');
    await down.page.getByTestId('review-start').click();
    await down.page.getByTestId('review-failed').waitFor();
    assert.equal(await dialogs(down.page).count(), 1, 'the advisor can try again');
    await down.page.close();
  });

  it('closes the dialog with "Cancel" and sends nothing', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openDialog(page);
    await page.getByTestId('review-cancel').click();
    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received, []);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), []);
    await page.close();
  });

  it('shows the button and the dialog in German when the cockpit says German', async () => {
    const { page } = await openPage('?header&language=de');
    await showHeader(page);
    assert.equal(await page.getByTestId('start-review').textContent(), 'Portfolioprüfung starten');
    await openDialog(page);
    assert.equal(await page.getByTestId('review-cancel').textContent(), 'Abbrechen');
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'Dieses Feld ist erforderlich.');
    await page.close();
  });
});

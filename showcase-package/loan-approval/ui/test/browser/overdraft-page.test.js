// The browser tests of the case page of an overdraft request: the host of the module kit loads the
// built micro-frontends in Chromium, the way a cockpit loads them. The data entry WorkflowPage names
// the page, the areas are drawn, and they work against a module API which the test answers in the
// browser. What the module reports and who may see it is proven by OtherCasePagesIT; the dev shell
// test runs the page against the real application.
//
// `npm test` builds before it runs these tests; they read dist/micro-frontends.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { startServer } from './server.js';

const projectDir = resolve(import.meta.dirname, '..', '..');
const microFrontends = join(projectDir, 'dist', 'micro-frontends');
const hostBundle = join(projectDir, 'build', 'test-host-overdraft-page.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENTS = {
  all: `loan-approval-${BUILD_ID}-overdraft-request--page`,
  information: `loan-approval-${BUILD_ID}-overdraft-request--information`,
};
const WORKFLOW = { id: 'wf-3', businessId: 'OD-2026-000001', bpmnProcessId: 'overdraft_request' };
const CASE_PATH = '/wm/loan-approval/api/overdraft-requests/OD-2026-000001';
const RUNNING = {
  overdraftRequestNumber: 'OD-2026-000001',
  customerName: 'John Signing',
  customerNumber: 'C-100002',
  currentAccount: 'AT611904300234573202',
  requestedLimit: 1500,
  status: { en: 'Credit check', de: 'Bonitätsprüfung' },
};
const GRANTED = { ...RUNNING, creditScore: 680, grantedLimit: 700, status: { en: 'Limit set', de: 'Limit gesetzt' } };
const REJECTED = { ...RUNNING, requestedLimit: 600, creditScore: 450, status: { en: 'Rejected', de: 'Abgelehnt' } };

let server;
let browser;

before(async () => {
  if (!existsSync(join(microFrontends, 'bc-manifest.json'))) {
    throw new Error('dist/micro-frontends/bc-manifest.json is missing. Run `npm run build` before these tests.');
  }
  await build({ entryPoints: [join(import.meta.dirname, 'page.js')], bundle: true, format: 'esm', outfile: hostBundle, logLevel: 'warning' });
  server = await startServer({
    files: { '/': join(import.meta.dirname, 'index.html'), '/host.js': hostBundle },
    folders: { '/wm/loan-approval/': microFrontends },
  });
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  await server?.close();
});

/** Answers the module API of the overdraft request in the browser: GET returns `found` with `status`. */
async function openPage({ found = RUNNING, status = 200, query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route(`**${CASE_PATH}`, (route) => (status === 200 ? route.fulfill({ json: found }) : route.fulfill({ status })));
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors };
}

const show = (page, workflow = WORKFLOW) => page.evaluate((data) => window.bcTest.showCasePage('loan-approval', data), workflow);
const text = async (page, testId) => page.getByTestId(testId).first().textContent();

describe('the data entry WorkflowPage', () => {
  it('names the page and the two web components for an overdraft request', async () => {
    const { page } = await openPage();
    const answer = await page.evaluate((workflow) => window.bcTest.host.ask('loan-approval', 'WorkflowPage', workflow), WORKFLOW);
    assert.deepEqual(answer, { entry: 'OverdraftPage', element: ELEMENTS });
    await page.close();
  });
});

describe('the case page of an overdraft request in the host of the module kit', () => {
  it('11.5 shows number, customer, current account, requested limit and status while the request runs', async () => {
    const { page, pageErrors } = await openPage();
    const shown = await show(page);
    assert.deepEqual(shown.areas, ['information'], 'the host draws the areas, and the page has none for actions');
    await page.getByTestId('overdraft-number').first().waitFor();
    assert.equal(await text(page, 'overdraft-number'), 'OD-2026-000001');
    assert.equal(await text(page, 'overdraft-customer'), 'John Signing');
    assert.equal(await text(page, 'overdraft-current-account'), 'AT611904300234573202');
    assert.match(await text(page, 'overdraft-requested-limit'), /1,500\.00/);
    assert.equal(await text(page, 'overdraft-credit-score'), 'not known yet');
    assert.equal(await text(page, 'overdraft-granted-limit'), 'not known yet');
    assert.equal(await text(page, 'overdraft-status'), 'Credit check');
    assert.equal(await page.getByTestId('overdraft-ended-at').count(), 0);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-39 an overdraft request with a limit set shows score, granted limit, end time and the final status', async () => {
    const { page } = await openPage({ found: GRANTED });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-27T10:30:00Z' });
    await page.getByTestId('overdraft-ended-at').first().waitFor();
    assert.match(await text(page, 'overdraft-ended-at'), /2026/);
    assert.equal(await text(page, 'overdraft-status'), 'Limit set');
    assert.equal(await text(page, 'overdraft-credit-score'), '680');
    assert.match(await text(page, 'overdraft-granted-limit'), /700\.00/);
    assert.equal(await page.locator('dt', { hasText: 'Final status' }).count() > 0, true);
    await page.close();
  });

  it('AC-39 a rejected overdraft request shows the final status Rejected and no granted limit, in German too', async () => {
    const { page } = await openPage({ found: REJECTED, query: '?language=de' });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-27T10:30:00Z' });
    await page.getByTestId('overdraft-status').first().waitFor();
    assert.equal(await text(page, 'overdraft-status'), 'Abgelehnt');
    assert.equal(await text(page, 'overdraft-granted-limit'), 'keiner');
    assert.equal(await text(page, 'overdraft-credit-score'), '450');
    assert.equal(await page.locator('dt', { hasText: 'Endstatus' }).count() > 0, true);
    assert.equal(await page.locator('dt', { hasText: 'Beendet am' }).count() > 0, true);
    await page.close();
  });

  it('11.5 the page has no action and says so', async () => {
    const { page } = await openPage();
    await show(page);
    await page.getByTestId('overdraft-no-actions').waitFor();
    assert.equal(await page.locator('#page button').count(), 0, 'no button on the page');
    await page.close();
  });

  const refused = [
    ['403', 403, 'overdraft-problem-notAllowed', 'Only advisors, team leads and the risk team see overdraft requests.'],
    ['404', 404, 'overdraft-problem-notFound', 'There is no such overdraft request.'],
    ['503', 503, 'overdraft-problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, message] of refused) {
    it(`says so when the module answers ${name}`, async () => {
      const { page } = await openPage({ status });
      await show(page);
      await page.getByTestId(testId).first().waitFor();
      assert.equal(await text(page, testId), message);
      assert.equal(await page.getByTestId('overdraft-number').count(), 0);
      await page.close();
    });
  }
});

// The browser tests of the case page of a credit check: the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry WorkflowPage names the
// page, the areas are drawn, and they work against a module API which the test answers in the
// browser. What the module reports and who may see it is proven by ManualRatingIT; the dev shell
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
const hostBundle = join(projectDir, 'build', 'test-host-credit-check-page.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENTS = {
  all: `loan-approval-${BUILD_ID}-credit-check--page`,
  information: `loan-approval-${BUILD_ID}-credit-check--information`,
};
const WORKFLOW = { id: 'wf-2', businessId: 'CC-2026-000001', bpmnProcessId: 'credit_check' };
const CASE_PATH = '/wm/loan-approval/api/credit-checks/CC-2026-000001';
const WAITING = {
  creditCheckNumber: 'CC-2026-000001',
  customerName: 'Paula Slow',
  customerNumber: 'C-100005',
  askedBy: 'LOAN_REQUEST',
  askingCaseNumber: 'LR-2026-000001',
  status: { en: 'Manual rating', de: 'Manuelle Bewertung' },
  agencyReference: 'AG-0001',
};
const RATED = { ...WAITING, status: { en: 'Finished', de: 'Abgeschlossen' }, score: 710, scoreSource: 'MANUAL', ratedBy: 'bob' };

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

/** Answers the module API of the credit check in the browser: GET returns `found` with `status`. */
async function openPage({ found = WAITING, status = 200, query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route(`**${CASE_PATH}`, (route) => (status === 200 ? route.fulfill({ json: found }) : route.fulfill({ status })));
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors };
}

const show = (page, workflow = WORKFLOW) => page.evaluate((data) => window.bcTest.showCasePage('loan-approval', data), workflow);

describe('the data entry WorkflowPage', () => {
  it('names the page and the two web components for a credit check', async () => {
    const { page } = await openPage();
    const answer = await page.evaluate((workflow) => window.bcTest.host.ask('loan-approval', 'WorkflowPage', workflow), WORKFLOW);
    assert.deepEqual(answer, { entry: 'CreditCheckPage', element: ELEMENTS });
    await page.close();
  });
});

describe('the case page of a credit check in the host of the module kit', () => {
  it('7 shows number, customer, who asked for which case, status and agency reference while the risk team rates', async () => {
    const { page, pageErrors } = await openPage();
    const shown = await show(page);
    assert.deepEqual(shown.areas, ['information'], 'the host draws the areas, and the page has none for actions');
    await page.getByTestId('credit-check-number').first().waitFor();
    assert.equal(await page.getByTestId('credit-check-number').first().textContent(), 'CC-2026-000001');
    assert.equal(await page.getByTestId('credit-check-customer').first().textContent(), 'Paula Slow');
    assert.equal(await page.getByTestId('credit-check-asked-by').first().textContent(), 'Loan request');
    assert.equal(await page.getByTestId('credit-check-asking-case').first().textContent(), 'LR-2026-000001');
    assert.equal(await page.getByTestId('credit-check-status').first().textContent(), 'Manual rating');
    assert.equal(await page.getByTestId('credit-check-agency-reference').first().textContent(), 'AG-0001');
    assert.equal(await page.getByTestId('credit-check-score').first().textContent(), 'not known yet');
    assert.equal(await page.getByTestId('credit-check-score-source').count(), 0);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('7 shows the score, its source and who rated it by hand, in the language of the user', async () => {
    const { page } = await openPage({ found: RATED, query: '?language=de' });
    await show(page);
    await page.getByTestId('credit-check-score').first().waitFor();
    assert.equal(await page.getByTestId('credit-check-score').first().textContent(), '710');
    assert.equal(await page.getByTestId('credit-check-score-source').first().textContent(), 'Manuell');
    assert.equal(await page.getByTestId('credit-check-rated-by').first().textContent(), 'bob');
    assert.equal(await page.getByTestId('credit-check-status').first().textContent(), 'Abgeschlossen');
    assert.equal(await page.getByTestId('credit-check-asked-by').first().textContent(), 'Kreditantrag');
    await page.close();
  });

  it('7 the case which asked is a link to its page when the module names it, and a plain number when it does not', async () => {
    const { page } = await openPage({ found: { ...WAITING, askingCaseWorkflowId: 'wf-1' } });
    await show(page);
    const link = page.getByTestId('credit-check-asking-case-link').first();
    await link.waitFor();
    assert.equal(await link.textContent(), 'LR-2026-000001');
    await link.click();
    await page.waitForFunction(() => window.bcTest.caseTasks.navigated.length === 1);
    assert.deepEqual(await page.evaluate(() => window.bcTest.caseTasks.navigated), ['wf-1']);
    await page.close();

    const without = await openPage();
    await show(without.page);
    await without.page.getByTestId('credit-check-asking-case').first().waitFor();
    assert.equal(await without.page.getByTestId('credit-check-asking-case-link').count(), 0);
    assert.equal(await without.page.getByTestId('credit-check-asking-case').first().textContent(), 'LR-2026-000001');
    await without.page.close();
  });

  it('AC-39 a credit check which ended shows its end time and the final status', async () => {
    const { page } = await openPage({ found: RATED });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-27T10:30:00Z' });
    await page.getByTestId('credit-check-ended-at').first().waitFor();
    assert.match(await page.getByTestId('credit-check-ended-at').first().textContent(), /2026/);
    assert.equal(await page.getByTestId('credit-check-status').first().textContent(), 'Finished');
    assert.equal(await page.locator('dt', { hasText: 'Final status' }).count() > 0, true);
    await page.close();
  });

  it('7 a credit check which runs shows no end time', async () => {
    const { page } = await openPage();
    await show(page);
    await page.getByTestId('credit-check-number').first().waitFor();
    assert.equal(await page.getByTestId('credit-check-ended-at').count(), 0);
    await page.close();
  });

  it('7 the page has no action and says so', async () => {
    const { page } = await openPage();
    await show(page);
    await page.getByTestId('credit-check-no-actions').waitFor();
    assert.equal(await page.locator('#page button').count(), 0, 'no button on the page');
    await page.close();
  });

  const refused = [
    ['403', 403, 'credit-check-problem-notAllowed', 'Only the risk team and the risk managers see credit checks.'],
    ['404', 404, 'credit-check-problem-notFound', 'There is no such credit check.'],
    ['503', 503, 'credit-check-problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, text] of refused) {
    it(`says so when the module answers ${name}`, async () => {
      const { page } = await openPage({ status });
      await show(page);
      await page.getByTestId(testId).first().waitFor();
      assert.equal(await page.getByTestId(testId).first().textContent(), text);
      assert.equal(await page.getByTestId('credit-check-number').count(), 0);
      await page.close();
    });
  }
});

// The browser tests of the case page of a portfolio review: the host of the module kit loads the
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
const hostBundle = join(projectDir, 'build', 'test-host-portfolio-review-page.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENTS = {
  all: `loan-maintenance-${BUILD_ID}-portfolio-review--page`,
  information: `loan-maintenance-${BUILD_ID}-portfolio-review--information`,
};
const WORKFLOW = { id: 'wf-4', businessId: 'PR-2026-000001', bpmnProcessId: 'portfolio_review' };
const CASE_PATH = '/wm/loan-maintenance/api/portfolio-reviews/PR-2026-000001';
const RUNNING = {
  reviewNumber: 'PR-2026-000001',
  kind: { en: 'Requested', de: 'Angefordert' },
  status: { en: 'Running', de: 'Läuft' },
  requestedBy: 'grace',
  reason: 'Check the big ones',
  startedAt: '2026-11-27T09:00:00Z',
  loans: [{ loanAccountNumber: 'LA-1', customerName: 'Jane Roe', oldScore: 820, atRisk: false }],
};
const FINISHED = {
  ...RUNNING,
  status: { en: 'Finished', de: 'Abgeschlossen' },
  finishedAt: '2026-11-27T10:30:00Z',
  loans: [
    { loanAccountNumber: 'LA-1', customerName: 'Jane Roe', oldScore: 820, newScore: 480, atRisk: true, decision: 'PUT_ON_WATCH_LIST', decidedBy: 'bob' },
    { loanAccountNumber: 'LA-2', customerName: 'John Signing', oldScore: 700, newScore: 690, atRisk: false },
  ],
};
const SCHEDULED = { ...RUNNING, kind: { en: 'Scheduled', de: 'Geplant' }, requestedBy: 'system', reason: undefined };
const NOTHING = { ...RUNNING, status: { en: 'Nothing to review', de: 'Nichts zu prüfen' }, finishedAt: '2026-11-27T09:00:01Z', loans: [] };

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

/** Answers the module API of the portfolio review in the browser: GET returns `found` with `status`. */
async function openPage({ found = RUNNING, status = 200, query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route(`**${CASE_PATH}`, (route) => (status === 200 ? route.fulfill({ json: found }) : route.fulfill({ status })));
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors };
}

const show = (page, workflow = WORKFLOW) => page.evaluate((data) => window.bcTest.showCasePage('loan-maintenance', data), workflow);
const text = async (page, testId) => page.getByTestId(testId).first().textContent();
const cell = (page, account, column) => page.locator(`[data-testid="review-loan-${account}"] [data-column="${column}"]`).first().textContent();

describe('the data entry WorkflowPage', () => {
  it('names the page and the two web components for a portfolio review', async () => {
    const { page } = await openPage();
    const answer = await page.evaluate((workflow) => window.bcTest.host.ask('loan-maintenance', 'WorkflowPage', workflow), WORKFLOW);
    assert.deepEqual(answer, { entry: 'PortfolioReviewPage', element: ELEMENTS });
    await page.close();
  });

  it('names nothing for the case of another process', async () => {
    const { page } = await openPage();
    const answer = await page.evaluate((workflow) => window.bcTest.host.ask('loan-maintenance', 'WorkflowPage', workflow), { ...WORKFLOW, bpmnProcessId: 'loan_approval' });
    assert.equal(answer, undefined);
    await page.close();
  });
});

describe('the case page of a portfolio review in the host of the module kit', () => {
  it('9.3 shows number, kind, requested by, reason and start while the review runs, with the loans without a new score', async () => {
    const { page, pageErrors } = await openPage();
    const shown = await show(page);
    assert.deepEqual(shown.areas, ['information'], 'the host draws the areas, and the page has none for actions');
    await page.getByTestId('review-number').first().waitFor();
    assert.equal(await text(page, 'review-number'), 'PR-2026-000001');
    assert.equal(await text(page, 'review-kind'), 'Requested');
    assert.equal(await text(page, 'review-requested-by'), 'grace');
    assert.equal(await text(page, 'review-reason'), 'Check the big ones');
    assert.match(await text(page, 'review-started-at'), /2026/);
    assert.equal(await text(page, 'review-status'), 'Running');
    assert.equal(await page.getByTestId('review-ended-at').count(), 0);
    assert.equal(await cell(page, 'LA-1', 'old-score'), '820');
    assert.equal(await cell(page, 'LA-1', 'new-score'), '–');
    assert.equal(await cell(page, 'LA-1', 'at-risk'), 'no');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-39 a review which finished shows its end time, the final status and a row per loan', async () => {
    const { page } = await openPage({ found: FINISHED });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-27T10:30:00Z' });
    await page.getByTestId('review-ended-at').first().waitFor();
    assert.match(await text(page, 'review-ended-at'), /2026/);
    assert.equal(await text(page, 'review-status'), 'Finished');
    assert.equal(await page.locator('dt', { hasText: 'Final status' }).count() > 0, true);
    assert.equal(await page.locator('[data-testid^="review-loan-"]').count(), 2);
    assert.equal(await cell(page, 'LA-1', 'customer'), 'Jane Roe');
    assert.equal(await cell(page, 'LA-1', 'old-score'), '820');
    assert.equal(await cell(page, 'LA-1', 'new-score'), '480');
    assert.equal(await cell(page, 'LA-1', 'at-risk'), 'yes');
    assert.equal(await cell(page, 'LA-1', 'decision'), 'Put on watch list');
    assert.equal(await cell(page, 'LA-1', 'decided-by'), 'bob');
    assert.equal(await cell(page, 'LA-2', 'at-risk'), 'no');
    assert.equal(await cell(page, 'LA-2', 'decision'), '–');
    assert.equal(await cell(page, 'LA-2', 'decided-by'), '–');
    await page.close();
  });

  it('AC-39 a review with nothing to review shows the final status and says it took no loan', async () => {
    const { page } = await openPage({ found: NOTHING });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-27T09:00:01Z' });
    await page.getByTestId('review-no-loans').first().waitFor();
    assert.equal(await text(page, 'review-status'), 'Nothing to review');
    assert.equal(await page.getByTestId('review-ended-at').count(), 1);
    assert.equal(await page.getByTestId('review-loans').count(), 0);
    await page.close();
  });

  it('9.3 a scheduled review names the system and has no reason, in German too', async () => {
    const { page } = await openPage({ found: SCHEDULED, query: '?language=de' });
    await show(page);
    await page.getByTestId('review-kind').first().waitFor();
    assert.equal(await text(page, 'review-kind'), 'Geplant');
    assert.equal(await text(page, 'review-requested-by'), 'das System');
    assert.equal(await page.getByTestId('review-reason').count(), 0);
    assert.equal(await text(page, 'review-status'), 'Läuft');
    assert.equal(await page.locator('dt', { hasText: 'Angefordert von' }).count() > 0, true);
    await page.close();
  });

  it('9.3 a decision is named in German', async () => {
    const { page } = await openPage({ found: FINISHED, query: '?language=de' });
    await show(page);
    await page.getByTestId('review-loans').first().waitFor();
    assert.equal(await cell(page, 'LA-1', 'decision'), 'Auf die Beobachtungsliste setzen');
    assert.equal(await cell(page, 'LA-1', 'at-risk'), 'ja');
    await page.close();
  });

  it('11.5 the page has no action and says so', async () => {
    const { page } = await openPage();
    await show(page);
    await page.getByTestId('review-no-actions').waitFor();
    assert.equal(await page.locator('#page button').count(), 0, 'no button on the page');
    await page.close();
  });

  const refused = [
    ['403', 403, 'review-problem-notAllowed', 'Only the risk managers and the risk team see portfolio reviews.'],
    ['404', 404, 'review-problem-notFound', 'There is no such portfolio review.'],
    ['503', 503, 'review-problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, message] of refused) {
    it(`says so when the module answers ${name}`, async () => {
      const { page } = await openPage({ status });
      await show(page);
      await page.getByTestId(testId).first().waitFor();
      assert.equal(await text(page, testId), message);
      assert.equal(await page.getByTestId('review-number').count(), 0);
      await page.close();
    });
  }
});

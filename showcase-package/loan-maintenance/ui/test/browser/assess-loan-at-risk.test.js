// The browser tests of the form of "Assess loan at risk": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with the entries, and who may assess, is proven by LoanReviewIT; the dev
// shell test runs the form against the real application.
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
const hostBundle = join(projectDir, 'build', 'test-host-assess-loan-at-risk.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-maintenance-${BUILD_ID}-portfolio-review--assess-loan-at-risk--form`;
const TASK = { id: 'task-7', businessId: 'PR-2026-000007', bpmnProcessId: 'portfolio_review', taskDefinition: 'assessLoanAtRisk' };
const API = '/wm/loan-maintenance/api/portfolio-reviews/PR-2026-000007/assess-loan-at-risk/task-7';

const FORM = {
  reviewNumber: 'PR-2026-000007',
  loanAccountNumber: 'LA-100001',
  customerNumber: 'C-100001',
  customerName: 'Jane Roe',
  amount: 25000,
  payoutDate: '2025-04-03',
  oldScore: 820,
  newScore: 480,
  onWatchList: false,
  history: [],
};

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
 * Answers the module API of the task in the browser. `form` is what GET returns, `statusOf` gives
 * the status for a method (200 or 204 by default), `problems` is the body of a 400, and every body
 * sent by PUT and POST is kept.
 */
async function openPage({ form = FORM, statusOf = () => undefined, problems = [], query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const sent = [];
  await page.route('**/wm/loan-maintenance/api/portfolio-reviews/*/assess-loan-at-risk/*', async (route) => {
    const request = route.request();
    const method = request.method();
    if (method !== 'GET') sent.push({ method, body: request.postDataJSON(), path: new URL(request.url()).pathname });
    const status = statusOf(method);
    if (status !== undefined && status !== 200 && status !== 204) return route.fulfill({ status, json: status === 400 ? { problems } : undefined });
    return method === 'GET' ? route.fulfill({ status: 200, json: form }) : route.fulfill({ status: 204 });
  });
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, sent };
}

const showForm = (page, task = TASK) => page.evaluate((userTask) => window.bcTest.showTaskForm('loan-maintenance', userTask), task);

describe('the data entries UserTaskForm and UserTaskList', () => {
  it('UserTaskForm names the form of "Assess loan at risk", and nothing for another task', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-maintenance', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-maintenance', 'UserTaskForm', { ...task, taskDefinition: 'somethingElse' }),
      await window.bcTest.host.ask('loan-maintenance', 'UserTaskForm', { ...task, bpmnProcessId: 'loan_approval' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'AssessLoanAtRiskForm', element: ELEMENT }, undefined, undefined]);
    await page.close();
  });

  it('11.2 UserTaskList names customer, loan account number, old score and new score', async () => {
    const { page } = await openPage();
    const columns = await page.evaluate((task) => window.bcTest.host.ask('loan-maintenance', 'UserTaskList', task), TASK);
    assert.deepEqual(columns.map(({ path }) => path), ['details.customer', 'details.loanAccountNumber', 'details.oldScore', 'details.newScore']);
    await page.close();
  });
});

describe('the form of "Assess loan at risk" in the host of the module kit', () => {
  it('11.3 shows customer, loan account, amount, payout date, both scores and the watch list, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('loan-account').textContent(), 'LA-100001');
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('old-score').textContent(), '820');
    assert.equal(await page.getByTestId('new-score').textContent(), '480');
    assert.equal(await page.getByTestId('watch-list').textContent(), 'Nein');
    assert.equal(await page.getByTestId('no-history').textContent(), 'Dieser Kredit wurde noch nie geprüft.');
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.equal(await page.getByTestId('decision-take-off').count(), 0, 'a loan which is not on the list cannot be taken off it');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 shows the earlier reviews of the loan with the decision and who decided', async () => {
    const history = [
      { reviewNumber: 'PR-2026-000003', reviewedAt: '2026-03-01T06:00:00Z', oldScore: 820, newScore: 700 },
      { reviewNumber: 'PR-2026-000005', reviewedAt: '2026-06-01T06:00:00Z', oldScore: 700, newScore: 480, decision: 'PUT_ON_WATCH_LIST', decidedBy: 'bob' },
    ];
    const { page } = await openPage({ form: { ...FORM, history, onWatchList: true } });
    await showForm(page);
    await page.getByTestId('history').waitFor();
    assert.equal(await page.getByTestId('history-entry').count(), 2);
    assert.deepEqual(await page.getByTestId('history-decision').allTextContents(), ['no decision needed', 'Put on watch list (bob)']);
    assert.equal(await page.getByTestId('watch-list').textContent(), 'Yes');
    assert.equal(await page.getByTestId('decision-take-off').count(), 1);
    await page.close();
  });

  it('11.3 "Complete" needs a decision, and a comment unless there is no action', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('complete').waitFor();
    assert.equal(await page.getByTestId('complete').isDisabled(), true);
    await page.getByTestId('decision-put-on').check();
    assert.equal(await page.getByTestId('complete').isDisabled(), true, 'a comment is needed as well');
    await page.getByTestId('comment').fill('Score fell below 500');
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { decision: 'PUT_ON_WATCH_LIST', comment: 'Score fell below 500' }, path: API }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-maintenance', level: 'success', text: 'The decision about the loan is recorded.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('comment').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "No action" completes without a comment', async () => {
    const { page, sent } = await openPage();
    await showForm(page);
    await page.getByTestId('decision-no-action').check();
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();
    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent.map(({ body }) => body), [{ decision: 'NO_ACTION' }]);
    await page.close();
  });

  it('11.3 shows what the module names wrong when it refuses the entries, and the task stays open', async () => {
    const { page } = await openPage({
      form: { ...FORM, onWatchList: true },
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'decision', code: 'NOT_ON_WATCH_LIST' }, { field: 'comment', code: 'TOO_LONG' }],
    });
    await showForm(page);
    await page.getByTestId('decision-take-off').check();
    await page.getByTestId('comment').fill('y');
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-decision').waitFor();
    assert.equal(await page.getByTestId('problem-decision').textContent(), 'This loan is not on the watch list.');
    assert.equal(await page.getByTestId('problem-comment').textContent(), 'The comment is too long.');
    assert.equal(await page.getByTestId('completed').count(), 0);
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.close();
  });

  it('11.3 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, onWatchList: true, decision: 'TAKE_OFF_WATCH_LIST', comment: 'Paid the arrears' } });
    await showForm(page);
    await page.getByTestId('comment').waitFor();
    assert.equal(await page.getByTestId('decision-take-off').isChecked(), true, 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('comment').inputValue(), 'Paid the arrears');

    await page.getByTestId('comment').fill('Paid the arrears in full');
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { decision: 'TAKE_OFF_WATCH_LIST', comment: 'Paid the arrears in full' }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  const refused = [
    ['403', 403, 'problem-notAllowed', 'Only the risk team works on this task.'],
    ['404', 404, 'problem-notOpen', 'This task is not open any more.'],
    ['503', 503, 'problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, text] of refused) {
    it(`says so when the module answers ${name} to "Complete", and the task stays open`, async () => {
      const { page } = await openPage({ statusOf: (method) => (method === 'POST' ? status : undefined) });
      await showForm(page);
      await page.getByTestId('decision-no-action').check();
      await page.getByTestId('complete').click();
      await page.getByTestId(testId).waitFor();
      assert.equal(await page.getByTestId(testId).textContent(), text);
      assert.equal(await page.getByTestId('completed').count(), 0);
      await page.close();
    });
  }

  it('shows only the note when the module refuses to show the form', async () => {
    const { page } = await openPage({ statusOf: (method) => (method === 'GET' ? 403 : undefined) });
    await showForm(page);
    await page.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await page.getByTestId('customer-name').count(), 0);
    await page.close();
  });
});

describe('a task which is done, or which the user only reads', () => {
  it('AC-47 shows everything and no working buttons when the module says read only', async () => {
    const { page, sent, pageErrors } = await openPage({ form: { ...FORM, readOnly: true } });
    await showForm(page);
    await page.getByTestId('comment').waitFor();
    for (const id of ['comment', 'save', 'complete']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

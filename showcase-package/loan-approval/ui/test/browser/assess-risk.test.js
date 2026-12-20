// The browser tests of the form of "Assess risk": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with the entries, and who may assess, is proven by AssessRiskIT; the dev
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
const hostBundle = join(projectDir, 'build', 'test-host-assess-risk.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-loan-approval--assess-risk--form`;
const TASK = { id: 'task-7', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval', taskDefinition: 'assessRisk' };
const API = '/wm/loan-approval/api/loan-requests/LR-2026-000001/assess-risk/task-7';

const FORM = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Mark Medium',
  amount: 25000,
  termMonths: 60,
  purpose: 'A new kitchen',
  score: 520,
  riskClass: 'MEDIUM',
  documents: [
    { documentType: 'IDENTITY_DOCUMENT', archiveReference: 'ARC-1', decision: 'ACCEPT' },
    { documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-2', decision: 'REJECT', reason: 'EXPIRED', note: 'Valid until June' },
    { documentType: 'BANK_STATEMENTS', archiveReference: 'ARC-3' },
  ],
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
    folders: { '/wm/loan-approval/': microFrontends },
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
  await page.route('**/wm/loan-approval/api/loan-requests/*/assess-risk/*', async (route) => {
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

const showForm = (page, task = TASK) => page.evaluate((userTask) => window.bcTest.showTaskForm('loan-approval', userTask), task);

describe('the data entry UserTaskForm', () => {
  it('names the form of "Assess risk" for the tasks of the loan request', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, taskDefinition: 'somethingElse' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'AssessRiskForm', element: ELEMENT }, undefined]);
    await page.close();
  });
});

describe('the form of "Assess risk" in the host of the module kit', () => {
  it('11.3 shows customer, amount, term, purpose, score, risk class and the documents with their results, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Mark Medium');
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await page.getByTestId('purpose').textContent(), 'A new kitchen');
    assert.equal(await page.getByTestId('score').textContent(), '520');
    assert.equal(await page.getByTestId('risk-class').textContent(), 'Mittel');
    assert.deepEqual(await page.getByTestId('document-result').allTextContents(), ['Angenommen', 'Abgelehnt, Abgelaufen, Valid until June', 'Nicht geprüft']);
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "Complete" needs a recommendation and a comment; collateral only for the risk class High', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('complete').waitFor();
    assert.equal(await page.getByTestId('collateral-required').count(), 0);
    assert.equal(await page.getByTestId('complete').isDisabled(), true);
    await page.getByTestId('recommendation-approve').check();
    assert.equal(await page.getByTestId('complete').isDisabled(), true, 'a comment is needed as well');
    await page.getByTestId('comment').fill('Stable income');
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { recommendation: 'APPROVE', comment: 'Stable income' }, path: API }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The risk assessment is recorded.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('comment').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-19 a loan of the risk class High shows that collateral is required, and "Complete" waits for it', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, riskClass: 'HIGH' } });
    await showForm(page);
    await page.getByTestId('collateral-required').waitFor();
    await page.getByTestId('recommendation-reject').check();
    await page.getByTestId('comment').fill('Thin income');
    assert.equal(await page.getByTestId('complete').isDisabled(), true, 'collateral is needed for High');
    await page.getByTestId('collateral').fill('A mortgage on the flat');
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();
    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent.map(({ body }) => body), [{ recommendation: 'REJECT', collateral: 'A mortgage on the flat', comment: 'Thin income' }]);
    await page.close();
  });

  it('AC-19 shows what the module names wrong when it refuses the collateral, and the task stays open', async () => {
    const { page } = await openPage({
      form: { ...FORM, riskClass: 'HIGH' },
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'collateral', code: 'MISSING' }, { field: 'comment', code: 'TOO_LONG' }],
    });
    await showForm(page);
    await page.getByTestId('recommendation-approve').check();
    await page.getByTestId('collateral').fill('x');
    await page.getByTestId('comment').fill('y');
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-collateral').waitFor();
    assert.equal(await page.getByTestId('problem-collateral').textContent(), 'A loan of the risk class High needs collateral.');
    assert.equal(await page.getByTestId('problem-comment').textContent(), 'The comment is too long.');
    assert.equal(await page.getByTestId('completed').count(), 0);
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.close();
  });

  it('11.3 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, recommendation: 'REJECT', comment: 'Thin income' } });
    await showForm(page);
    await page.getByTestId('comment').waitFor();
    assert.equal(await page.getByTestId('recommendation-reject').isChecked(), true, 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('comment').inputValue(), 'Thin income');

    await page.getByTestId('collateral').fill('House');
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { recommendation: 'REJECT', collateral: 'House', comment: 'Thin income' }]]);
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
      await page.getByTestId('recommendation-approve').check();
      await page.getByTestId('comment').fill('Fine');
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
    for (const id of ['comment', 'save', 'complete', 'recommendation-approve']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

// The browser tests of the form of "Approve loan": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with the entries, and who may approve, is proven by ApprovalIT; the dev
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
const hostBundle = join(projectDir, 'build', 'test-host-approve-loan.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-loan-approval--approve-loan--form`;
const TASK = { id: 'task-9', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval', taskDefinition: 'approveLoan' };
const API = '/wm/loan-approval/api/loan-requests/LR-2026-000001/approve-loan/task-9';

const FORM = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Mark Medium',
  amount: 25000,
  termMonths: 60,
  purpose: 'A new kitchen',
  score: 520,
  riskClass: 'HIGH',
  documents: [
    { documentType: 'IDENTITY_DOCUMENT', archiveReference: 'ARC-1', decision: 'ACCEPT' },
    { documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-2', decision: 'REJECT', reason: 'EXPIRED', note: 'Valid until June' },
  ],
  recommendation: 'APPROVE',
  collateral: 'A mortgage on the flat',
  comment: 'Stable income',
  assessedBy: 'carol',
  readOnly: false,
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
  await page.route('**/wm/loan-approval/api/loan-requests/*/approve-loan/*', async (route) => {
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
  it('names the form of "Approve loan" for the tasks of the loan request', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, taskDefinition: 'somethingElse' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'ApproveLoanForm', element: ELEMENT }, undefined]);
    await page.close();
  });
});

describe('the form of "Approve loan" in the host of the module kit', () => {
  it('11.3 shows the case data and the risk assessment with who did it, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await page.getByTestId('risk-class').textContent(), 'Hoch');
    assert.deepEqual(await page.getByTestId('document-result').allTextContents(), ['Angenommen', 'Abgelehnt, Abgelaufen, Valid until June']);
    assert.equal(await page.getByTestId('assessed-by').textContent(), 'carol');
    assert.equal(await page.getByTestId('recommendation').textContent(), 'Genehmigen');
    assert.equal(await page.getByTestId('collateral').textContent(), 'A mortgage on the flat');
    assert.equal(await page.getByTestId('assessment-comment').textContent(), 'Stable income');
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.equal(await page.getByTestId('four-eyes').count(), 0);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "Complete" needs a decision; an approval needs no reason', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('complete').waitFor();
    assert.equal(await page.getByTestId('complete').isDisabled(), true);
    await page.getByTestId('decision-approve').check();
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { decision: 'APPROVE' }, path: API }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The decision is recorded.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('reason').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 a rejection needs a reason, and "Complete" waits for it', async () => {
    const { page, sent } = await openPage();
    await showForm(page);
    await page.getByTestId('decision-reject').check();
    await page.getByTestId('decision-reject').waitFor();
    assert.equal(await page.getByTestId('complete').isDisabled(), true, 'a rejection needs a reason');
    await page.getByTestId('reason').fill('Too risky');
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();
    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent.map(({ body }) => body), [{ decision: 'REJECT', reason: 'Too risky' }]);
    await page.close();
  });

  it('AC-22 shows everything read only, a note and no buttons to the person who must not decide (four eyes)', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, readOnly: true } });
    await showForm(page);
    await page.getByTestId('four-eyes').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Mark Medium');
    assert.equal(await page.getByTestId('assessed-by').textContent(), 'carol');
    assert.equal(await page.getByTestId('decision-approve').isDisabled(), true);
    assert.equal(await page.getByTestId('decision-reject').isDisabled(), true);
    assert.equal(await page.getByTestId('reason').isDisabled(), true);
    assert.equal(await page.getByTestId('save').count(), 0);
    assert.equal(await page.getByTestId('complete').count(), 0);
    assert.deepEqual(sent, []);
    await page.close();
  });

  it('11.3 shows what the module names wrong when it refuses the reason, and the task stays open', async () => {
    const { page } = await openPage({
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'reason', code: 'TOO_LONG' }],
    });
    await showForm(page);
    await page.getByTestId('decision-approve').check();
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-reason').waitFor();
    assert.equal(await page.getByTestId('problem-reason').textContent(), 'The reason is too long.');
    assert.equal(await page.getByTestId('completed').count(), 0);
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.close();
  });

  it('11.3 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, decision: 'REJECT', reason: 'Too risky' } });
    await showForm(page);
    await page.getByTestId('reason').waitFor();
    assert.equal(await page.getByTestId('decision-reject').isChecked(), true, 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('reason').inputValue(), 'Too risky');

    await page.getByTestId('reason').fill('Too risky and too large');
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { decision: 'REJECT', reason: 'Too risky and too large' }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  const refused = [
    ['403', 403, 'problem-notAllowed', 'Only approvers work on this task, and not the person who assessed the risk or requested the loan.'],
    ['404', 404, 'problem-notOpen', 'This task is not open any more.'],
    ['503', 503, 'problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, text] of refused) {
    it(`says so when the module answers ${name} to "Complete", and the task stays open`, async () => {
      const { page } = await openPage({ statusOf: (method) => (method === 'POST' ? status : undefined) });
      await showForm(page);
      await page.getByTestId('decision-approve').check();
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

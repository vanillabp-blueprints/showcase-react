// The browser tests of the form of "Check contract": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with the checks, and who may check, is proven by ContractCopiesIT; the dev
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
const hostBundle = join(projectDir, 'build', 'test-host-check-contract.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-loan-approval--check-contract--form`;
const TASK = { id: 'task-9', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval', taskDefinition: 'checkContract' };
const API = '/wm/loan-approval/api/loan-requests/LR-2026-000001/check-contract/task-9';

const FORM = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Jane Roe',
  amount: 25000,
  termMonths: 60,
  interestRatePercent: 5.5,
  monthlyInstalment: 477.53,
  signingDate: '2026-11-20',
  signatureMatches: false,
  allPagesSigned: false,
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
  await page.route('**/wm/loan-approval/api/loan-requests/*/check-contract/*', async (route) => {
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
  it('names the form of "Check contract" for the tasks of the loan request', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, taskDefinition: 'somethingElse' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'CheckContractForm', element: ELEMENT }, undefined]);
    await page.close();
  });
});

describe('the form of "Check contract" in the host of the module kit', () => {
  it('11.3 shows customer, amount, term, rate, instalment, partner bank and signing date to read, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de', form: { ...FORM, partnerBankId: 'PB-SOUTH' } });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await page.getByTestId('interest-rate').textContent(), '5,50 %');
    assert.equal(await page.getByTestId('monthly-instalment').textContent(), '477,53 EUR');
    assert.equal(await page.getByTestId('partner-bank').textContent(), 'PB-SOUTH');
    assert.match(await page.getByTestId('signing-date').textContent(), /20\.11\.2026/);
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.equal(await page.getByTestId('signature-matches').locator('xpath=..').textContent().then((text) => text.trim()), 'Unterschrift stimmt mit dem Ausweis überein');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 says there is no partner bank when the loan has none', async () => {
    const { page } = await openPage();
    await showForm(page);
    await page.getByTestId('partner-bank').waitFor();
    assert.equal(await page.getByTestId('partner-bank').textContent(), 'none');
    await page.close();
  });

  it('11.3 "Complete" needs both checkboxes; then it sends them and completes the task', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('complete').waitFor();
    assert.equal(await page.getByTestId('complete').isDisabled(), true);

    await page.getByTestId('signature-matches').check();
    assert.equal(await page.getByTestId('complete').isDisabled(), true, 'one checkbox is not enough');
    await page.getByTestId('all-pages-signed').check();
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { signatureMatches: true, allPagesSigned: true }, path: API }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The check is recorded. The copies are sent.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('signature-matches').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, signatureMatches: true } });
    await showForm(page);
    await page.getByTestId('signature-matches').waitFor();
    assert.equal(await page.getByTestId('signature-matches').isChecked(), true, 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('all-pages-signed').isChecked(), false);

    await page.getByTestId('all-pages-signed').check();
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { signatureMatches: true, allPagesSigned: true }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  it('11.3 shows what the module names wrong when it refuses the checks, and the task stays open', async () => {
    const { page } = await openPage({
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'allPagesSigned', code: 'MISSING' }],
    });
    await showForm(page);
    await page.getByTestId('signature-matches').check();
    await page.getByTestId('all-pages-signed').check();
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-allPagesSigned').waitFor();
    assert.equal(await page.getByTestId('problem-allPagesSigned').textContent(), 'All pages must be signed.');
    assert.equal(await page.getByTestId('completed').count(), 0);
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.close();
  });

  const refused = [
    ['403', 403, 'problem-notAllowed', 'Only the back office works on this task.'],
    ['404', 404, 'problem-notOpen', 'This task is not open any more.'],
    ['503', 503, 'problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, text] of refused) {
    it(`says so when the module answers ${name} to "Complete", and the task stays open`, async () => {
      const { page } = await openPage({ statusOf: (method) => (method === 'POST' ? status : undefined) });
      await showForm(page);
      await page.getByTestId('signature-matches').check();
      await page.getByTestId('all-pages-signed').check();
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
    await page.getByTestId('complete').waitFor();
    for (const id of ['complete', 'signature-matches']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

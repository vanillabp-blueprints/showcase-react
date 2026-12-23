// The browser tests of the form of "Call customer": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with a call, and who may call, is proven by CallCustomerIT; the dev shell
// test runs the form against the real application.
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
const hostBundle = join(projectDir, 'build', 'test-host-call-customer.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-loan-approval--call-customer--form`;
const TASK = { id: 'task-1', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval', taskDefinition: 'callCustomer' };

const FORM = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Jane Roe',
  customerPhone: '+43 660 1234567',
  customerPreferredLanguage: 'de',
  amount: 25000,
  termMonths: 60,
  purpose: 'A new kitchen',
  promisedAnswerDate: '2026-12-02',
  attempts: 2,
  creditCheckConsent: false,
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
 * the status for a method (200 or 204 by default), and every body sent by PUT and POST is kept.
 */
async function openPage({ form = FORM, statusOf = () => undefined, query = '', notReached = undefined } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const sent = [];
  await page.route('**/wm/loan-approval/api/loan-requests/*/call-customer/*', async (route) => {
    const request = route.request();
    const method = request.method();
    if (method !== 'GET') sent.push({ method, body: request.postDataJSON(), path: new URL(request.url()).pathname });
    const status = statusOf(method);
    if (status !== undefined && status !== 200 && status !== 204) return route.fulfill({ status, json: status === 400 ? { problems: [{ field: 'creditCheckConsent', code: 'MISSING' }] } : undefined });
    return method === 'GET' ? route.fulfill({ status: 200, json: form }) : route.fulfill({ status: 204 });
  });
  await page.route('**/wm/loan-approval/api/loan-requests/*/withdrawal', async (route) => {
    const status = statusOf('WITHDRAW');
    sent.push({ method: 'POST', body: route.request().postDataJSON(), path: new URL(route.request().url()).pathname });
    if (status === 400) return route.fulfill({ status, json: { problems: [{ field: 'reason', code: 'MISSING' }] } });
    return route.fulfill({ status: status ?? 204 });
  });
  await page.route('**/wm/loan-approval/api/loan-requests/*/call-customer/*/not-reached', async (route) => {
    const status = statusOf('NOT_REACHED');
    sent.push({ method: 'POST', path: new URL(route.request().url()).pathname });
    if (status !== undefined) return route.fulfill({ status });
    return route.fulfill({ status: 200, json: notReached ?? { attempts: FORM.attempts + 1, followUpDate: '2026-11-30T09:00:00+01:00' } });
  });
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, sent };
}

const showForm = (page, task = TASK) => page.evaluate((userTask) => window.bcTest.showTaskForm('loan-approval', userTask), task);

describe('the data entry UserTaskForm', () => {
  it('names the form of "Call customer", and no form for any other task', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, taskDefinition: 'checkDocument' }),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, bpmnProcessId: 'overdraft_request' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'CallCustomerForm', element: ELEMENT }, undefined, undefined]);
    await page.close();
  });

  it('is plain data: asking it loads neither the form nor Vue', async () => {
    const { page } = await openPage();
    await page.evaluate((task) => window.bcTest.host.ask('loan-approval', 'UserTaskForm', task), TASK);
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(({ name }) => new URL(name).pathname)
      .filter((path) => path.startsWith('/wm/')));
    assert.ok(!loaded.some((path) => path.includes('CallCustomerForm-')), loaded.join(', '));
    for (const path of loaded.filter((loadedPath) => loadedPath.endsWith('.js'))) {
      const source = readFileSync(join(microFrontends, path.slice('/wm/loan-approval/'.length)), 'utf8');
      assert.deepEqual(findFrameworkCode(source), [], path);
    }
    await page.close();
  });
});

describe('the form of "Call customer" in the host of the module kit', () => {
  it('AC-01 shows the case data to read in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('customer-phone').textContent(), '+43 660 1234567');
    assert.equal(await page.getByTestId('customer-language').textContent(), 'Deutsch');
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await page.getByTestId('purpose').textContent(), 'A new kitchen');
    assert.equal(await page.getByTestId('attempts').textContent(), '2');
    assert.equal(await page.getByTestId('promised-answer-date').textContent(), '02.12.2026');
    assert.equal(await page.getByTestId('customer-confirmed').textContent(), 'Kunde hat bestätigt');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-01 "Customer confirmed" needs the checkbox, then sends the consent and completes the task', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('customer-confirmed').waitFor();
    assert.equal(await page.getByTestId('customer-confirmed').isDisabled(), true);

    await page.getByTestId('credit-check-consent').check();
    await page.getByTestId('customer-confirmed').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { creditCheckConsent: true }, path: '/wm/loan-approval/api/loan-requests/LR-2026-000001/call-customer/task-1' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The call is recorded. The loan request goes on.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('credit-check-consent').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-01 "Save" sends the draft and completes nothing; a saved draft comes back checked', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, creditCheckConsent: true } });
    await showForm(page);
    await page.getByTestId('credit-check-consent').waitFor();
    assert.equal(await page.getByTestId('credit-check-consent').isChecked(), true, 'the draft the module sends is shown');

    await page.getByTestId('credit-check-consent').uncheck();
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { creditCheckConsent: false }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  it('AC-04 "Not reached" counts the attempt, shows the follow-up date and keeps the task open', async () => {
    const { page, sent, pageErrors } = await openPage({ query: '?language=en' });
    await showForm(page);
    await page.getByTestId('not-reached').waitFor();
    assert.equal(await page.getByTestId('not-reached').textContent(), 'Not reached');
    assert.equal(await page.getByTestId('not-reached').isEnabled(), true, 'it needs no checkbox');
    assert.equal(await page.getByTestId('follow-up-date').count(), 0, 'no follow-up date before a call did not reach the customer');

    await page.getByTestId('not-reached').click();

    await page.getByTestId('not-reached-done').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', path: '/wm/loan-approval/api/loan-requests/LR-2026-000001/call-customer/task-1/not-reached' }]);
    assert.equal(await page.getByTestId('attempts').textContent(), '3');
    assert.match(await page.getByTestId('follow-up-date').textContent(), /30 Nov 2026/);
    assert.equal(await page.getByTestId('completed').count(), 0, 'the task is not completed');
    assert.equal(await page.getByTestId('not-reached').isEnabled(), true, 'the advisor may call again');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-04 shows the button in German', async () => {
    const { page } = await openPage({ query: '?language=de' });
    await showForm(page);
    await page.getByTestId('not-reached').waitFor();
    assert.equal(await page.getByTestId('not-reached').textContent(), 'Nicht erreicht');
    await page.close();
  });

  it('AC-04 says so when the module answers 403 to "Not reached"', async () => {
    const { page } = await openPage({ statusOf: (method) => (method === 'NOT_REACHED' ? 403 : undefined) });
    await showForm(page);
    await page.getByTestId('not-reached').click();
    await page.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await page.getByTestId('not-reached-done').count(), 0);
    await page.close();
  });

  const refused = [
    ['403', 403, 'problem-notAllowed', 'Only advisors work on this task.'],
    ['404', 404, 'problem-notOpen', 'This task is not open any more.'],
    ['503', 503, 'problem-failed', 'The loan service did not answer. Please try again.'],
  ];
  for (const [name, status, testId, text] of refused) {
    it(`says so when the module answers ${name} to "Customer confirmed", and the task stays open`, async () => {
      const { page } = await openPage({ statusOf: (method) => (method === 'POST' ? status : undefined) });
      await showForm(page);
      await page.getByTestId('credit-check-consent').check();
      await page.getByTestId('customer-confirmed').click();
      await page.getByTestId(testId).waitFor();
      assert.equal(await page.getByTestId(testId).textContent(), text);
      assert.equal(await page.getByTestId('completed').count(), 0);
      assert.equal(await page.getByTestId('customer-confirmed').isEnabled(), true);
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

describe('the button "Customer withdraws"', () => {
  it('AC-37 asks for a reason, withdraws the loan request and closes the form', async () => {
    const { page, sent, pageErrors } = await openPage({ query: '?language=en' });
    await showForm(page);
    await page.getByTestId('withdraws').waitFor();
    assert.equal(await page.getByTestId('withdraws').textContent(), 'Customer withdraws');
    assert.equal(await page.getByTestId('withdraw-form').count(), 0, 'no reason form before the button is pressed');

    await page.getByTestId('withdraws').click();
    await page.getByTestId('withdraw-reason').fill('The customer found a cheaper loan');
    await page.getByTestId('withdraw-submit').click();

    await page.getByTestId('withdrawn').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { reason: 'The customer found a cheaper loan' }, path: '/wm/loan-approval/api/loan-requests/LR-2026-000001/withdrawal' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The loan request is withdrawn.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('withdraw-form').count(), 0);
    assert.equal(await page.getByTestId('customer-confirmed').isEnabled(), false, 'the task is closed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-37 the reason is required: the form names it and stays open', async () => {
    const { page } = await openPage({ statusOf: (method) => (method === 'WITHDRAW' ? 400 : undefined) });
    await showForm(page);
    await page.getByTestId('withdraws').click();
    await page.getByTestId('withdraw-submit').click();
    await page.getByTestId('withdraw-problem').waitFor();
    assert.equal(await page.getByTestId('withdraw-problem').textContent(), 'Enter the reason of the withdrawal.');
    assert.equal(await page.getByTestId('withdrawn').count(), 0);
    await page.close();
  });

  it('AC-38 says that the loan request can no longer be withdrawn when the module refuses', async () => {
    const { page } = await openPage({ statusOf: (method) => (method === 'WITHDRAW' ? 409 : undefined) });
    await showForm(page);
    await page.getByTestId('withdraws').click();
    await page.getByTestId('withdraw-reason').fill('Too late');
    await page.getByTestId('withdraw-submit').click();
    await page.getByTestId('withdraw-failure-tooLate').waitFor();
    assert.equal(await page.getByTestId('withdraw-failure-tooLate').textContent(), 'This loan request can no longer be withdrawn.');
    assert.equal(await page.getByTestId('withdrawn').count(), 0);
    await page.close();
  });

  it('AC-37 speaks German and cancels without sending anything', async () => {
    const { page, sent } = await openPage({ query: '?language=de' });
    await showForm(page);
    await page.getByTestId('withdraws').waitFor();
    assert.equal(await page.getByTestId('withdraws').textContent(), 'Kunde zieht zurück');
    await page.getByTestId('withdraws').click();
    assert.equal(await page.getByTestId('withdraw-submit').textContent(), 'Zurückziehen');
    await page.getByTestId('withdraw-cancel').click();
    assert.equal(await page.getByTestId('withdraw-form').count(), 0);
    assert.deepEqual(sent, []);
    await page.close();
  });
});

describe('a task which is done, or which the user only reads', () => {
  it('AC-47 shows everything and no working buttons when the module says read only', async () => {
    const { page, sent, pageErrors } = await openPage({ form: { ...FORM, readOnly: true } });
    await showForm(page);
    await page.getByTestId('save').waitFor();
    for (const id of ['save', 'customer-confirmed', 'credit-check-consent']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

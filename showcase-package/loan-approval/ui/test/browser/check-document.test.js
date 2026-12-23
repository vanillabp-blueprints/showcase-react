// The browser tests of the form of "Check document": the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names the
// form, the form is drawn, and it works against a module API which the test answers in the browser.
// What the module does with a decision, and who may decide, is proven by CheckDocumentsIT; the dev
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
const hostBundle = join(projectDir, 'build', 'test-host-check-document.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-document-check--check-document--form`;
const TASK = { id: 'task-7', businessId: 'LR-2026-000001', bpmnProcessId: 'document_check', taskDefinition: 'checkDocument' };

const FORM = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Jane Roe',
  documentType: 'PROOF_OF_INCOME',
  archiveReference: 'ARC-1002',
  amount: 25000,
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
  await page.route('**/wm/loan-approval/api/loan-requests/*/check-documents/*', async (route) => {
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
  it('names the form of "Check document" for the tasks of the document check', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, taskDefinition: 'somethingElse' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'CheckDocumentForm', element: ELEMENT }, undefined]);
    await page.close();
  });
});

describe('the form of "Check document" in the host of the module kit', () => {
  it('AC-08 shows customer, document type, archive reference and amount to read, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('document-type').textContent(), 'Einkommensnachweis');
    assert.equal(await page.getByTestId('archive-reference').textContent(), 'ARC-1002');
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-08 "Complete" needs a decision; accepting sends it and completes the task', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('complete').waitFor();
    assert.equal(await page.getByTestId('complete').isDisabled(), true);
    assert.equal(await page.getByTestId('reason').count(), 0, 'no reason before a rejection');

    await page.getByTestId('decision-accept').check();
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { decision: 'ACCEPT' }, path: '/wm/loan-approval/api/loan-requests/LR-2026-000001/check-documents/task-7' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The check is recorded.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('decision-accept').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-08 a rejection shows the reason and sends reason and note', async () => {
    const { page, sent } = await openPage();
    await showForm(page);
    await page.getByTestId('decision-reject').check();
    await page.getByTestId('reason').selectOption('OTHER');
    await page.getByTestId('note').fill('Coffee stain');
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['POST', { decision: 'REJECT', reason: 'OTHER', note: 'Coffee stain' }]]);
    await page.close();
  });

  it('11.3 the note hint says the reason Other needs a note, and only for that reason', async () => {
    const { page } = await openPage();
    await showForm(page);
    await page.getByTestId('decision-reject').check();
    await page.getByTestId('reason').selectOption('EXPIRED');
    assert.equal(await page.getByTestId('note-required').count(), 0);
    await page.getByTestId('reason').selectOption('OTHER');
    assert.equal(await page.getByTestId('note-required').textContent(), 'The reason "Other" needs a note.');
    await page.close();
  });

  it('AC-08 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, decision: 'REJECT', reason: 'EXPIRED', note: 'Old' } });
    await showForm(page);
    await page.getByTestId('decision-reject').waitFor();
    assert.equal(await page.getByTestId('decision-reject').isChecked(), true, 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('reason').inputValue(), 'EXPIRED');
    assert.equal(await page.getByTestId('note').inputValue(), 'Old');

    await page.getByTestId('note').fill('Older');
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { decision: 'REJECT', reason: 'EXPIRED', note: 'Older' }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  it('AC-08 shows what the module names wrong when it refuses the entries, and the task stays open', async () => {
    const { page } = await openPage({ statusOf: (method) => (method === 'POST' ? 400 : undefined), problems: [{ field: 'reason', code: 'MISSING' }] });
    await showForm(page);
    await page.getByTestId('decision-reject').check();
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-reason').waitFor();
    assert.equal(await page.getByTestId('problem-reason').textContent(), 'A rejection needs a reason.');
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
      await page.getByTestId('decision-accept').check();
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
    for (const id of ['save', 'complete', 'decision-accept']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

// The browser tests of the form of "Rate customer manually": the host of the module kit loads the
// built micro-frontends in Chromium, the way a cockpit loads them. The data entry UserTaskForm names
// the form, the form is drawn, and it works against a module API which the test answers in the
// browser. What the module does with the score, and who may rate, is proven by ManualRatingIT; the
// dev shell test runs the form against the real application.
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
const hostBundle = join(projectDir, 'build', 'test-host-rate-manually.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENT = `loan-approval-${BUILD_ID}-credit-check--rate-customer-manually--form`;
const TASK = { id: 'task-7', businessId: 'CC-2026-000001', bpmnProcessId: 'credit_check', taskDefinition: 'rateCustomerManually' };
const API = '/wm/loan-approval/api/credit-checks/CC-2026-000001/rate-manually/task-7';

const FORM = {
  creditCheckNumber: 'CC-2026-000001',
  customerName: 'Paula Slow',
  askedBy: 'LOAN_REQUEST',
  askingCaseNumber: 'LR-2026-000001',
  agencyAskedAt: '2026-11-20T09:30:00Z',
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
  await page.route('**/wm/loan-approval/api/credit-checks/*/rate-manually/*', async (route) => {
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
  it('names the form of "Rate customer manually" for the tasks of the credit check', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (task) => [
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', task),
      await window.bcTest.host.ask('loan-approval', 'UserTaskForm', { ...task, bpmnProcessId: 'loan_approval' }),
    ], TASK);
    assert.deepEqual(answers, [{ entry: 'RateManuallyForm', element: ELEMENT }, undefined]);
    await page.close();
  });
});

describe('the form of "Rate customer manually" in the host of the module kit', () => {
  it('11.3 shows customer, who asked for which case and when the agency was asked, to read, in the language of the user', async () => {
    const { page, pageErrors } = await openPage({ query: '?language=de' });
    assert.equal((await showForm(page)).element, ELEMENT);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Paula Slow');
    assert.equal(await page.getByTestId('asked-by').textContent(), 'Kreditantrag');
    assert.equal(await page.getByTestId('asking-case').textContent(), 'LR-2026-000001');
    assert.match(await page.getByTestId('agency-asked-at').textContent(), /20\.11\.2026/);
    assert.equal(await page.getByTestId('complete').textContent(), 'Abschließen');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "Complete" sends score and source and completes the task', async () => {
    const { page, sent, pageErrors } = await openPage();
    await showForm(page);
    await page.getByTestId('score').waitFor();
    await page.getByTestId('score').fill('710');
    await page.getByTestId('source').fill('second agency, report of 19 Nov');
    await page.getByTestId('complete').click();

    await page.getByTestId('completed').waitFor();
    assert.deepEqual(sent, [{ method: 'POST', body: { score: 710, source: 'second agency, report of 19 Nov' }, path: API }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The score is recorded and goes to the case which asked.', sticky: false },
    ]);
    assert.equal(await page.getByTestId('score').isDisabled(), true, 'a completed task cannot be changed');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.3 "Save" sends the draft and completes nothing; a saved draft comes back', async () => {
    const { page, sent } = await openPage({ form: { ...FORM, score: 640, source: 'draft source' } });
    await showForm(page);
    await page.getByTestId('score').waitFor();
    assert.equal(await page.getByTestId('score').inputValue(), '640', 'the draft the module sends is shown');
    assert.equal(await page.getByTestId('source').inputValue(), 'draft source');

    await page.getByTestId('score').fill('650');
    await page.getByTestId('save').click();

    await page.getByTestId('saved').waitFor();
    assert.deepEqual(sent.map(({ method, body }) => [method, body]), [['PUT', { score: 650, source: 'draft source' }]]);
    assert.equal(await page.getByTestId('completed').count(), 0);
    await page.close();
  });

  it('11.3 sends nothing for an empty field, so the module names it missing, and shows what the module names wrong', async () => {
    const { page, sent } = await openPage({
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'score', code: 'MISSING' }, { field: 'source', code: 'MISSING' }],
    });
    await showForm(page);
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-score').waitFor();
    assert.deepEqual(sent.map(({ body }) => body), [{}]);
    assert.equal(await page.getByTestId('problem-score').textContent(), 'Enter the score.');
    assert.equal(await page.getByTestId('problem-source').textContent(), 'Say where the score comes from.');
    assert.equal(await page.getByTestId('completed').count(), 0);
    assert.equal(await page.getByTestId('complete').isEnabled(), true);
    await page.close();
  });

  it('11.3 explains a score out of range', async () => {
    const { page } = await openPage({
      statusOf: (method) => (method === 'POST' ? 400 : undefined),
      problems: [{ field: 'score', code: 'OUT_OF_RANGE' }],
    });
    await showForm(page);
    await page.getByTestId('score').fill('1001');
    await page.getByTestId('source').fill('x');
    await page.getByTestId('complete').click();
    await page.getByTestId('problem-score').waitFor();
    assert.equal(await page.getByTestId('problem-score').textContent(), 'The score is a whole number from 0 to 1000.');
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
      await page.getByTestId('score').fill('500');
      await page.getByTestId('source').fill('x');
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
    await page.getByTestId('score').waitFor();
    for (const id of ['score', 'save', 'complete']) {
      assert.equal(await page.getByTestId(id).isDisabled(), true, `${id} cannot be used on a task which is only read`);
    }
    assert.deepEqual(sent, []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

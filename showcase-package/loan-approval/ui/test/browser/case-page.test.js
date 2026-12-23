// The browser tests of the case page of a loan request: the host of the module kit loads the built
// micro-frontends in Chromium, the way a cockpit loads them. The data entry WorkflowPage names the
// page, the areas are drawn, and they work against a module API which the test answers in the
// browser. What the module does when the advisor is changed, who may do it and what it records is
// proven by ChangeAdvisorIT; the dev shell test runs the page against the real application.
//
// `npm test` builds before it runs these tests; they read dist/micro-frontends.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { startServer } from './server.js';

const projectDir = resolve(import.meta.dirname, '..', '..');
const microFrontends = join(projectDir, 'dist', 'micro-frontends');
const hostBundle = join(projectDir, 'build', 'test-host-case-page.js');
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const ELEMENTS = {
  all: `loan-approval-${BUILD_ID}-loan-approval--page`,
  information: `loan-approval-${BUILD_ID}-loan-approval--information`,
  body: `loan-approval-${BUILD_ID}-loan-approval--body`,
  actions: `loan-approval-${BUILD_ID}-loan-approval--actions`,
};
// The model of the module itself, as the process engine hands it out.
const BPMN = readFileSync(join(projectDir, '..', 'workflow-module', 'src', 'main', 'resources', 'loan-approval', 'processes', 'camunda7', 'loan_approval.bpmn'), 'utf8');
const HISTORY = {
  processDefinitionId: 'loan_approval:1:1',
  startTime: '2026-11-28T09:00:00Z',
  elements: [
    { elementId: 'Start_LoanRequested', elementType: 'START_EVENT', startTime: '2026-11-28T09:00:00Z', endTime: '2026-11-28T09:00:01Z' },
    { elementId: 'Task_CallCustomer', elementType: 'USER_TASK', startTime: '2026-11-28T09:00:01Z' },
  ],
};
const WORKFLOW = { id: 'wf-1', businessId: 'LR-2026-000001', bpmnProcessId: 'loan_approval' };
const CASE_PATH = '/wm/loan-approval/api/loan-requests/LR-2026-000001';
const CASE = {
  loanRequestNumber: 'LR-2026-000001',
  customerName: 'Jane Roe',
  customerNumber: 'C-100001',
  customerPhone: '+43 660 1234567',
  advisor: 'alice',
  amount: 25000,
  termMonths: 60,
  purpose: 'A new kitchen',
  status: { en: 'Requested', de: 'Angefragt' },
  promisedAnswerDate: '2026-12-01',
  documents: [],
  partnerAnswers: [],
  allowedActions: ['CHANGE_ADVISOR', 'WITHDRAW_LOAN_REQUEST'],
};
const CHANGES = [
  {
    revision: 1,
    at: '2026-11-28T09:00:00Z',
    by: 'alice',
    bySystem: false,
    changes: [
      { field: 'status', to: { en: 'Requested', de: 'Angefragt' } },
      { field: 'amount', to: { en: '25000.00', de: '25000.00' } },
    ],
  },
  {
    revision: 2,
    at: '2026-11-28T09:05:00Z',
    bySystem: true,
    changes: [{ field: 'creditScore', to: { en: '820', de: '820' } }],
  },
  {
    revision: 3,
    at: '2026-11-28T09:10:00Z',
    by: 'lea',
    bySystem: false,
    changes: [{ field: 'advisor', from: { en: 'alice', de: 'alice' }, to: { en: 'erin', de: 'erin' } }],
  },
];
const WAITING = {
  ...CASE,
  status: { en: 'Waiting for documents', de: 'Warten auf Unterlagen' },
  documents: [
    { documentType: 'IDENTITY_DOCUMENT', archiveReference: 'ARC-1', decision: 'ACCEPT' },
    { documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-2', decision: 'REJECT', reason: 'OTHER', note: 'Coffee stain' },
    { documentType: 'BANK_STATEMENTS', archiveReference: 'ARC-3' },
  ],
  allowedActions: ['REGISTER_MISSING_DOCUMENTS'],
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
 * Answers the module API of the case in the browser. GET returns `cases[0]`, and `cases[1]` once
 * the advisor was changed or the loan request withdrawn. PUT answers `changeStatus` (204 by default) with `problems` as the body
 * of a 400, and keeps every body sent.
 */
async function openPage({ changeList = CHANGES, changesStatus = 200, cases = [CASE, { ...CASE, advisor: 'erin' }], history = HISTORY, historyStatus = 200, getStatus = 200, changeStatus = 204, registerStatus = 204, withdrawStatus = 204, problems = [], query = '' } = {}) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const sent = [];
  await page.route(`**${CASE_PATH}`, (route) => (getStatus === 200
    ? route.fulfill({ json: sent.length === 0 || changeStatus !== 204 ? cases[0] : cases[1] })
    : route.fulfill({ status: getStatus })));
  await page.route(`**${CASE_PATH}/diagram`, (route) => route.fulfill({ contentType: 'application/xml', body: BPMN }));
  await page.route(`**${CASE_PATH}/history`, (route) => (historyStatus === 200 ? route.fulfill({ json: history }) : route.fulfill({ status: historyStatus })));
  await page.route(`**${CASE_PATH}/changes`, (route) => (changesStatus === 200 ? route.fulfill({ json: changeList }) : route.fulfill({ status: changesStatus })));
  await page.route(`**${CASE_PATH}/advisor`, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(changeStatus === 400 ? { status: 400, json: { problems } } : { status: changeStatus });
  });
  await page.route(`**${CASE_PATH}/withdrawal`, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(withdrawStatus === 400 ? { status: 400, json: { problems } } : { status: withdrawStatus });
  });
  await page.route(`**${CASE_PATH}/documents`, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(registerStatus === 204 ? { status: 204 } : { status: registerStatus, json: { problems } });
  });
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, sent };
}

const show = (page, workflow = WORKFLOW) => page.evaluate((data) => window.bcTest.showCasePage('loan-approval', data), workflow);

describe('the data entry WorkflowPage', () => {
  it('names the page and the web components for a loan request, and nothing for another process', async () => {
    const { page } = await openPage();
    const answers = await page.evaluate(async (workflow) => [
      await window.bcTest.host.ask('loan-approval', 'WorkflowPage', workflow),
      await window.bcTest.host.ask('loan-approval', 'WorkflowPage', { ...workflow, bpmnProcessId: 'portfolio_review' }),
    ], WORKFLOW);
    assert.deepEqual(answers, [{ entry: 'LoanApprovalPage', element: ELEMENTS }, undefined]);
    await page.close();
  });
});

describe('the case page in the host of the module kit', () => {
  it('AC-10 lists the documents with the result of their check and offers "Register missing documents" while the case waits for them', async () => {
    const { page, pageErrors } = await openPage({ cases: [WAITING, WAITING] });
    await show(page);
    await page.getByTestId('case-document').first().waitFor();
    assert.deepEqual(await page.getByTestId('case-document-result').allTextContents(), ['Accepted', 'Rejected, Other, Coffee stain', 'not checked yet']);
    assert.equal(await page.getByTestId('case-status').textContent(), 'Waiting for documents');
    assert.equal(await page.getByTestId('register-documents').textContent(), 'Register missing documents');
    assert.equal(await page.getByTestId('change-advisor').count(), 0);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-10 sends one row per document, tells the user, and loads the case again', async () => {
    const after = { ...WAITING, status: { en: 'Checking documents', de: 'Dokumente werden geprüft' }, allowedActions: [] };
    const { page, sent, pageErrors } = await openPage({ cases: [WAITING, after] });
    await show(page);
    await page.getByTestId('register-documents').click();
    await page.getByTestId('register-type').selectOption('PROOF_OF_INCOME');
    await page.getByTestId('register-reference').fill(' ARC-9 ');
    await page.getByTestId('register-add').click();
    await page.getByTestId('register-type').nth(1).selectOption('BANK_STATEMENTS');
    await page.getByTestId('register-reference').nth(1).fill('ARC-10');
    await page.getByTestId('register-submit').click();

    await page.getByTestId('no-actions').waitFor();
    assert.deepEqual(sent, [{ documents: [{ documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-9' }, { documentType: 'BANK_STATEMENTS', archiveReference: 'ARC-10' }] }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The documents are registered. The back office checks them.', sticky: false },
    ]);
    await page.getByTestId('case-status').and(page.getByText('Checking documents')).waitFor();
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-10 a row can be removed, and the form shows what the module names wrong and stays open', async () => {
    const { page } = await openPage({ cases: [WAITING, WAITING], registerStatus: 400, problems: [{ field: 'documents', code: 'DUPLICATE' }] });
    await show(page);
    await page.getByTestId('register-documents').click();
    assert.equal(await page.getByTestId('register-remove').count(), 0, 'one row cannot be removed');
    await page.getByTestId('register-add').click();
    assert.equal(await page.getByTestId('register-row').count(), 2);
    await page.getByTestId('register-remove').first().click();
    assert.equal(await page.getByTestId('register-row').count(), 1);
    await page.getByTestId('register-type').selectOption('PROOF_OF_INCOME');
    await page.getByTestId('register-reference').fill('ARC-1');
    await page.getByTestId('register-submit').click();
    await page.getByTestId('register-problem').waitFor();
    assert.equal(await page.getByTestId('register-problem').textContent(), 'A reference is there twice, or the case has it already.');
    assert.equal(await page.getByTestId('register-submit').isEnabled(), true);
    await page.close();
  });

  it('AC-10 says why when the case does not wait for documents any more, and loads the case again', async () => {
    const { page } = await openPage({ cases: [WAITING, { ...WAITING, allowedActions: [] }], registerStatus: 409 });
    await show(page);
    await page.getByTestId('register-documents').click();
    await page.getByTestId('register-type').selectOption('PROOF_OF_INCOME');
    await page.getByTestId('register-reference').fill('ARC-9');
    await page.getByTestId('register-submit').click();
    await page.getByTestId('no-actions').waitFor();
    await page.close();
  });

  it('AC-10 speaks German and cancels without sending anything', async () => {
    const { page, sent } = await openPage({ cases: [WAITING, WAITING], query: '?language=de' });
    await show(page);
    await page.getByTestId('register-documents').click();
    assert.equal(await page.getByTestId('register-documents-form').getByText('Unterlage hinzufügen').count(), 1);
    assert.equal(await page.getByTestId('register-submit').textContent(), 'Erfassen');
    assert.deepEqual(await page.getByTestId('case-document-result').allTextContents(), ['Akzeptiert', 'Abgelehnt, Sonstiges, Coffee stain', 'noch nicht geprüft']);
    await page.getByTestId('register-cancel').click();
    await page.getByTestId('register-documents').waitFor();
    assert.deepEqual(sent, []);
    await page.close();
  });

  it('11.5 shows the details of the loan request in the area information and the action in the area actions', async () => {
    const { page, pageErrors } = await openPage();
    const drawn = await show(page);
    assert.deepEqual(drawn.areas.sort(), ['actions', 'body', 'information']);
    await page.getByTestId('case-number').waitFor();
    assert.equal(await page.getByTestId('case-number').textContent(), 'LR-2026-000001');
    assert.equal(await page.getByTestId('case-customer').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('case-customer-number').textContent(), 'C-100001');
    assert.equal(await page.getByTestId('case-phone').textContent(), '+43 660 1234567');
    assert.equal(await page.getByTestId('case-advisor').textContent(), 'alice');
    assert.equal(await page.getByTestId('case-amount').textContent(), '25,000.00 EUR');
    assert.equal(await page.getByTestId('case-term').textContent(), '60 months');
    assert.equal(await page.getByTestId('case-purpose').textContent(), 'A new kitchen');
    assert.equal(await page.getByTestId('case-status').textContent(), 'Requested');
    assert.equal(await page.getByTestId('case-credit-score').count(), 0, 'the score is not there before it is known');
    assert.equal(await page.getByTestId('case-risk-class').count(), 0);
    await page.getByTestId('change-advisor').waitFor();
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 shows score and risk class once the module gives them, in the language of the user', async () => {
    const known = { ...CASE, creditScore: 640, riskClass: { en: 'Low', de: 'Niedrig' }, status: { en: 'Credit check', de: 'Bonitätsprüfung' } };
    const { page } = await openPage({ cases: [known, known], query: '?language=de' });
    await show(page);
    await page.getByTestId('case-credit-score').waitFor();
    assert.equal(await page.getByTestId('case-credit-score').textContent(), '640');
    assert.equal(await page.getByTestId('case-risk-class').textContent(), 'Niedrig');
    assert.equal(await page.getByTestId('case-status').textContent(), 'Bonitätsprüfung');
    assert.equal(await page.getByTestId('case-amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('change-advisor').textContent(), 'Berater ändern');
    await page.close();
  });

  it('11.5 does not show "Change advisor" when the module does not list it', async () => {
    const { page } = await openPage({ cases: [{ ...CASE, allowedActions: [] }, CASE] });
    await show(page);
    await page.getByTestId('no-actions').waitFor();
    assert.equal(await page.getByTestId('change-advisor').count(), 0);
    await page.close();
  });

  it('AC-06 "Change advisor" sends the user name, tells the user, and the details show the new advisor', async () => {
    const { page, sent, pageErrors } = await openPage();
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('erin');
    await page.getByTestId('change-advisor-submit').click();

    await page.getByTestId('change-advisor').waitFor();
    assert.deepEqual(sent, [{ advisor: 'erin' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The advisor is changed.', sticky: false },
    ]);
    await page.getByTestId('case-advisor').and(page.getByText('erin')).waitFor();
    assert.deepEqual(await page.evaluate(() => window.bcTest.errors), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 shows what the module names wrong, and the form stays open', async () => {
    const { page } = await openPage({ changeStatus: 400, problems: [{ field: 'advisor', code: 'SAME' }] });
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('alice');
    await page.getByTestId('change-advisor-submit').click();
    await page.getByTestId('new-advisor-problem').waitFor();
    assert.equal(await page.getByTestId('new-advisor-problem').textContent(), 'This advisor has the case already.');
    assert.equal(await page.getByTestId('change-advisor-submit').isEnabled(), true);
    await page.close();
  });

  it('11.5 says why when the case ended meanwhile, and loads the case again', async () => {
    const { page } = await openPage({ changeStatus: 409, cases: [CASE, { ...CASE, allowedActions: [] }] });
    await show(page);
    await page.getByTestId('change-advisor').click();
    await page.getByTestId('new-advisor').fill('erin');
    await page.getByTestId('change-advisor-submit').click();
    await page.getByTestId('case-problem-hasEnded').waitFor();
    assert.equal(await page.getByTestId('case-problem-hasEnded').textContent(), 'The case has ended meanwhile. The advisor cannot be changed any more.');
    await page.close();
  });

  it('11.5 says so when the module does not know the case', async () => {
    const { page } = await openPage({ getStatus: 404 });
    await show(page);
    await page.getByTestId('case-problem-notFound').waitFor();
    assert.equal(await page.getByTestId('case-details').count(), 0);
    await page.close();
  });
});

describe('the process and the open tasks of the case', () => {
  const TASK = {
    id: 'task-1',
    title: { en: 'Call customer Jane Roe', de: 'Kunde Jane Roe anrufen' },
    assignee: { id: 'alice', display: 'Alice Advisor' },
    candidateGroups: [{ id: 'ADVISORS' }],
    dueDate: '2026-12-01T10:00:00Z',
  };

  it('11.5 draws the process with bpmn-js, marks the passed step and the current one, and keeps the bpmn.io logo visible', async () => {
    const { page, pageErrors } = await openPage();
    await show(page);
    await page.locator('[data-element-id="Task_CallCustomer"].bc-current').waitFor();
    assert.equal(await page.locator('[data-element-id="Start_LoanRequested"].bc-passed').count(), 1, 'the start event is passed');
    assert.equal(await page.locator('[data-element-id="Task_CallCustomer"].bc-passed').count(), 0, 'the step where the case stands is not passed');
    assert.equal(await page.locator('[data-element-id="Task_DetermineRiskClass"].bc-passed, [data-element-id="Task_DetermineRiskClass"].bc-current').count(), 0, 'a step the case did not reach is not marked');
    assert.ok(await page.locator('[data-testid="process-diagram"] svg').count() >= 1, 'the diagram is SVG drawn by bpmn-js');
    const logo = page.locator('.bjs-powered-by').first();
    assert.equal(await logo.isVisible(), true, 'the license asks to keep the bpmn.io logo visible');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 lists the steps the case went through with start and end time, and the current one runs', async () => {
    const { page } = await openPage();
    await show(page);
    await page.getByTestId('process-steps').waitFor();
    const steps = page.getByTestId('process-step');
    assert.equal(await steps.count(), 2);
    assert.match(await steps.nth(0).textContent(), /^Loan requested/);
    assert.notEqual(await steps.nth(0).getByTestId('process-step-start').textContent(), '');
    assert.notEqual(await steps.nth(0).getByTestId('process-step-end').textContent(), 'running');
    assert.match(await steps.nth(1).textContent(), /^Call customer/);
    assert.equal(await steps.nth(1).getByTestId('process-step-end').textContent(), 'running');
    assert.equal(await steps.nth(1).getAttribute('data-current'), 'true');
    await page.close();
  });

  it('11.5 loads bpmn-js only when a case page draws a process, and asking the data entry loads nothing of the page', async () => {
    const { page } = await openPage();
    const requested = [];
    page.on('request', (request) => requested.push(request.url()));
    await page.evaluate(async (workflow) => { await window.bcTest.host.ask('loan-approval', 'WorkflowPage', workflow); }, WORKFLOW);
    assert.deepEqual(requested.filter((url) => /LoanApprovalPage|draw-process/.test(url)), [], 'the data entry names the page and loads neither the page nor bpmn-js');
    await show(page);
    await page.locator('[data-element-id="Task_CallCustomer"].bc-current').waitFor();
    assert.equal(requested.filter((url) => /draw-process/.test(url)).length, 1, 'bpmn-js is its own file, loaded once by the page');
    await page.close();
  });

  it('11.5 says so when the process cannot be read, and the rest of the page still works', async () => {
    const { page } = await openPage({ historyStatus: 500 });
    await show(page);
    await page.getByTestId('process-error').waitFor();
    assert.equal(await page.getByTestId('process-error').textContent(), 'The loan service did not answer. Please try again.');
    await page.getByTestId('case-number').waitFor();
    await page.close();
  });

  it('11.5 lists the open tasks of the case from the cockpit, and "Open" lets the cockpit open the task', async () => {
    const { page, pageErrors } = await openPage();
    await page.evaluate((task) => { window.bcTest.caseTasks.list = [task]; }, TASK);
    await show(page);
    await page.getByTestId('open-task').waitFor();
    assert.equal(await page.getByTestId('open-task-title').textContent(), 'Call customer Jane Roe');
    assert.match(await page.getByTestId('open-task').textContent(), /Alice Advisor/);
    assert.match(await page.getByTestId('open-task').textContent(), /ADVISORS/);
    await page.getByTestId('open-task-button').click();
    await page.waitForFunction(() => window.bcTest.caseTasks.opened.length === 1);
    assert.deepEqual(await page.evaluate(() => window.bcTest.caseTasks.opened), ['task-1']);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('11.5 says that the case has no open task, in German as well', async () => {
    const { page } = await openPage({ query: '?language=de' });
    await show(page);
    await page.getByTestId('no-open-tasks').waitFor();
    assert.equal(await page.getByTestId('no-open-tasks').textContent(), 'Der Fall hat keine offene Aufgabe.');
    await page.getByTestId('process-steps').waitFor();
    assert.match(await page.getByTestId('process-view').textContent(), /Prozess/);
    assert.match(await page.getByTestId('process-step-end').last().textContent(), /läuft/);
    await page.close();
  });

  it('AC-39 shows the end time and the final status of a case which ended, and not for one which goes on', async () => {
    const ended = { ...CASE, status: { en: 'Withdrawn', de: 'Zurückgezogen' }, allowedActions: [] };
    const { page } = await openPage({ cases: [ended, ended] });
    await show(page, { ...WORKFLOW, endedAt: '2026-11-28T10:30:00Z' });
    await page.getByTestId('case-ended-at').waitFor();
    assert.match(await page.getByTestId('case-ended-at').textContent(), /28 Nov 2026/);
    assert.equal(await page.getByTestId('case-status').textContent(), 'Withdrawn');
    assert.match(await page.getByTestId('case-details').textContent(), /Final status/);
    await page.close();

    const open = await openPage();
    await show(open.page);
    await open.page.getByTestId('case-status').waitFor();
    assert.equal(await open.page.getByTestId('case-ended-at').count(), 0);
    await open.page.close();
  });

  it('11.5 shows rate, instalment, signing, withdrawal period and loan account, assessment, approval and partner answers once the module gives them', async () => {
    const full = {
      ...CASE,
      status: { en: 'Paid out', de: 'Ausgezahlt' },
      allowedActions: [],
      interestRatePercent: 4.5,
      monthlyInstalment: 465.74,
      signedOn: '2026-11-20',
      withdrawalPeriodEndsAt: '2026-12-04T09:00:00Z',
      loanAccountNumber: 'LA-000001',
      paidOutAt: '2026-12-05T09:00:00Z',
      riskAssessment: { assessedBy: 'grace', recommendation: 'APPROVE', collateral: 'A mortgage', comment: 'Solid income' },
      approval: { decidedBy: 'frank', decision: 'APPROVE', reason: 'Fine' },
      partnerAnswers: [
        { partnerBankId: 'PB-NORTH', status: 'OFFERED', shareAmount: 75000, fundingMarginPercent: 0.8, validUntil: '2026-12-10', chosen: true },
        { partnerBankId: 'PB-SOUTH', status: 'REFUSED', refusalReason: 'No capacity', chosen: false },
        { partnerBankId: 'PB-EAST', status: 'MISSING', chosen: false },
      ],
    };
    const { page } = await openPage({ cases: [full, full] });
    await show(page);
    await page.getByTestId('case-loan-account').waitFor();
    assert.equal(await page.getByTestId('case-interest-rate').textContent(), '4.50 %');
    assert.equal(await page.getByTestId('case-instalment').textContent(), '465.74 EUR');
    assert.match(await page.getByTestId('case-signed-on').textContent(), /20 Nov 2026/);
    assert.match(await page.getByTestId('case-withdrawal-period-end').textContent(), /4 Dec 2026/);
    assert.equal(await page.getByTestId('case-loan-account').textContent(), 'LA-000001');
    assert.match(await page.getByTestId('case-paid-out-at').textContent(), /5 Dec 2026/);
    assert.equal(await page.getByTestId('case-assessed-by').textContent(), 'grace');
    assert.equal(await page.getByTestId('case-recommendation').textContent(), 'Approve');
    assert.equal(await page.getByTestId('case-collateral').textContent(), 'A mortgage');
    assert.equal(await page.getByTestId('case-assessment-comment').textContent(), 'Solid income');
    assert.equal(await page.getByTestId('case-decided-by').textContent(), 'frank');
    assert.equal(await page.getByTestId('case-decision').textContent(), 'Approve');
    assert.equal(await page.getByTestId('case-approval-reason').textContent(), 'Fine');
    assert.deepEqual(await page.getByTestId('case-partner-result').allTextContents(), [
      'Offer: 75,000.00 EUR, margin 0.80 %, valid until 10 Dec 2026',
      'Refused: No capacity',
      'No answer',
    ]);
    assert.equal(await page.getByTestId('case-partner-answer').first().getAttribute('data-chosen'), 'true');
    await page.close();
  });
});

describe('the action "Withdraw loan request"', () => {
  const ENDED = { ...CASE, status: { en: 'Withdrawn', de: 'Zurückgezogen' }, allowedActions: [] };

  it('AC-37 asks for the reason, sends it, tells the user, and the case page shows the status Withdrawn without the action', async () => {
    const { page, sent, pageErrors } = await openPage({ cases: [CASE, ENDED] });
    await show(page);
    assert.equal(await page.getByTestId('withdraw-loan-request').textContent(), 'Withdraw loan request');
    await page.getByTestId('withdraw-loan-request').click();
    await page.getByTestId('withdraw-reason').fill('  The customer found a cheaper loan ');
    await page.getByTestId('withdraw-submit').click();

    await page.getByTestId('no-actions').waitFor();
    assert.deepEqual(sent, [{ reason: '  The customer found a cheaper loan ' }]);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The loan request is withdrawn.', sticky: false },
    ]);
    await page.getByTestId('case-status').and(page.getByText('Withdrawn')).waitFor();
    assert.equal(await page.getByTestId('withdraw-loan-request').count(), 0);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-37 does not offer the action when the module does not list it, and AC-38 not for a paid-out loan', async () => {
    const paidOut = { ...CASE, status: { en: 'Paid out', de: 'Ausgezahlt' }, allowedActions: [] };
    const { page } = await openPage({ cases: [paidOut, paidOut] });
    await show(page);
    await page.getByTestId('no-actions').waitFor();
    assert.equal(await page.getByTestId('withdraw-loan-request').count(), 0);
    await page.close();
  });

  it('AC-37 the reason is required: the module names it, the form stays open and shows it', async () => {
    const { page } = await openPage({ withdrawStatus: 400, problems: [{ field: 'reason', code: 'MISSING' }] });
    await show(page);
    await page.getByTestId('withdraw-loan-request').click();
    await page.getByTestId('withdraw-submit').click();
    await page.getByTestId('withdraw-problem').waitFor();
    assert.equal(await page.getByTestId('withdraw-problem').textContent(), 'Enter the reason of the withdrawal.');
    assert.equal(await page.getByTestId('withdraw-submit').isEnabled(), true);
    await page.close();
  });

  it('AC-38 says that the loan request can no longer be withdrawn when the module refuses, and loads the case again', async () => {
    const { page } = await openPage({ withdrawStatus: 409, cases: [CASE, { ...CASE, status: { en: 'Paid out', de: 'Ausgezahlt' }, allowedActions: [] }] });
    await show(page);
    await page.getByTestId('withdraw-loan-request').click();
    await page.getByTestId('withdraw-reason').fill('Too late');
    await page.getByTestId('withdraw-submit').click();
    await page.getByTestId('withdraw-problem-tooLate').waitFor();
    assert.equal(await page.getByTestId('withdraw-problem-tooLate').textContent(), 'This loan request can no longer be withdrawn.');
    await page.getByTestId('case-status').and(page.getByText('Paid out')).waitFor();
    assert.equal(await page.getByTestId('withdraw-loan-request').count(), 0);
    await page.close();
  });

  it('AC-37 speaks German and cancels without sending anything', async () => {
    const { page, sent } = await openPage({ query: '?language=de' });
    await show(page);
    assert.equal(await page.getByTestId('withdraw-loan-request').textContent(), 'Kreditantrag zurückziehen');
    await page.getByTestId('withdraw-loan-request').click();
    assert.equal(await page.getByTestId('withdraw-submit').textContent(), 'Zurückziehen');
    assert.equal(await page.getByTestId('withdraw-form').getByText('Grund').count(), 1);
    await page.getByTestId('withdraw-cancel').click();
    await page.getByTestId('withdraw-loan-request').waitFor();
    assert.deepEqual(sent, []);
    await page.close();
  });
});

describe('the part "Changes"', () => {
  it('AC-52 lists every change with the moment, the person and what differs, and names the system for what no person caused', async () => {
    const { page, pageErrors } = await openPage();
    await show(page);
    await page.getByTestId('change').first().waitFor();
    assert.equal(await page.getByTestId('change').count(), 3);
    assert.deepEqual(await page.getByTestId('change-by').allTextContents(), ['alice', 'the system', 'lea']);
    assert.match(await page.getByTestId('change-at').first().textContent(), /28 Nov 2026/);
    assert.deepEqual(await page.getByTestId('change-field').evaluateAll((items) => items.map((item) => item.textContent.replace(/\s+/g, ' ').trim())), [
      'Status: Requested',
      'Amount: 25000.00',
      'Credit score: 820',
      'Advisor: alice \u2192 erin',
    ]);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-52 shows the part in German, with the values in German as well', async () => {
    const { page } = await openPage({ query: '?language=de' });
    await show(page);
    await page.getByTestId('change').first().waitFor();
    assert.match(await page.getByTestId('changes').textContent(), /Änderungen/);
    assert.deepEqual(await page.getByTestId('change-by').allTextContents(), ['alice', 'das System', 'lea']);
    assert.match(await page.getByTestId('change-field').first().textContent(), /Status: Angefragt/);
    assert.match(await page.getByTestId('change-field').nth(2).textContent(), /Bonitätsscore/);
    await page.close();
  });

  it('says so when nothing is recorded, and when the part may not be read', async () => {
    const empty = await openPage({ changeList: [] });
    await show(empty.page);
    await empty.page.getByTestId('no-changes').waitFor();
    await empty.page.close();
    const forbidden = await openPage({ changesStatus: 403 });
    await show(forbidden.page);
    await forbidden.page.getByTestId('changes-error').waitFor();
    assert.equal(await forbidden.page.getByTestId('changes-error').textContent(), 'The changes could not be read. Please try again.');
    await forbidden.page.close();
  });
});

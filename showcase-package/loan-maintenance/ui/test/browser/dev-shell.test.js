// The button and the dialog "Start portfolio review" in the dev shell, against the real application
// and the simulator. Nothing of the module is mocked: the dialog calls the API of the module, the
// module asks the simulated cockpit who is logged in, starts the review and reports the case to the
// simulated cockpit, and the test reads the case from that cockpit.
//
// The test starts what it needs and stops it at the end, also when a test fails: the simulator,
// the application (the jars of `mvn verify`), and the dev server of the dev shell. Each one gets a
// free port. Run `mvn verify` before, it builds the two jars.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';

const projectDir = resolve(import.meta.dirname, '..', '..');
const root = resolve(projectDir, '..', '..');
const simulatorJar = join(root, 'simulator', 'application', 'target', 'simulator-application-0.1.0-SNAPSHOT-runnable.jar');
const applicationJar = join(root, 'application', 'target', 'showcase-application.jar');
const logs = mkdtempSync(join(tmpdir(), 'dev-shell-test-maintenance-'));

const started = [];
let browser;
let simulator;
let devShell;
let applicationUrl;

const freePort = () => new Promise((done, fail) => {
  const probe = createServer();
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
  probe.on('error', fail);
});

/** Starts a process of its own group, so the end of the test can stop it with everything it started. */
function start(name, command, args, options = {}) {
  const log = openSync(join(logs, `${name}.log`), 'w');
  const child = spawn(command, args, { ...options, detached: true, stdio: ['ignore', log, log] });
  started.push(child);
  return child;
}

const stopAll = () => {
  for (const child of started) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // It ended already.
    }
  }
};
process.on('exit', stopAll);

async function waitFor(name, url, seconds) {
  const giveUpAt = Date.now() + seconds * 1000;
  while (Date.now() < giveUpAt) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not there yet.
    }
    await new Promise((later) => setTimeout(later, 500));
  }
  const log = existsSync(join(logs, `${name}.log`)) ? readFileSync(join(logs, `${name}.log`), 'utf8').split('\n').slice(-30).join('\n') : '';
  throw new Error(`${name} does not answer at ${url} within ${seconds} seconds. The end of its log:\n${log}`);
}

before(async () => {
  for (const jar of [simulatorJar, applicationJar]) {
    if (!existsSync(jar)) throw new Error(`${jar} is missing. Run \`mvn verify\` in the root of the project before these tests.`);
  }
  const [simulatorPort, applicationPort, devShellPort] = [await freePort(), await freePort(), await freePort()];
  simulator = `http://127.0.0.1:${simulatorPort}`;
  applicationUrl = `http://127.0.0.1:${applicationPort}`;
  start('simulator', 'java', ['-jar', simulatorJar, `--server.port=${simulatorPort}`]);
  await waitFor('simulator', `${simulator}/simulator/test-api/status`, 90);
  start('application', 'java', [
    '-jar', applicationJar,
    `--server.port=${applicationPort}`,
    `--vanillabp.cockpit.rest.base-url=${simulator}`,
    // The module asks the cockpit who sent a request, and the simulator is the cockpit here.
    `--spring.http.serviceclient.official-gui-api.base-url=${simulator}/official-api`,
    `--core-banking.client.base-url=${simulator}/core-banking`,
    `--credit-agency.client.base-url=${simulator}/credit-agency`,
    // The simulated agency calls this application back with the score.
    `--credit-agency.callback-url=http://127.0.0.1:${applicationPort}/callbacks/credit-agency/`,
    `--e-signature.client.base-url=${simulator}/e-signature`,
    // The simulated e-signature service calls this application back when the customer signs.
    `--e-signature.callback-url=http://127.0.0.1:${applicationPort}/callbacks/e-signature/`,
    `--correspondence.client.base-url=${simulator}/correspondence`,
    // The withdrawal period and the payout run in seconds, so a case reaches its end within a test.
    '--loan-approval.withdrawal-period=PT2S',
    '--loan-approval.large-loan-withdrawal-period=PT6S',
    '--loan-approval.payout-run-cron=*/2 * * * * *',
    // The deadline for missing documents in seconds, so a case closes within a test.
    '--loan-approval.missing-documents-within=PT40S',
    // The agency has 2 days to answer in the bank. A customer it never answers is rated by hand after seconds.
    '--loan-approval.agency-answer-within=PT10S',
    `--vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-approval`,
    `--vanillabp.workflow-modules.loan-maintenance.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-maintenance`,
  ]);
  await waitFor('application', `http://127.0.0.1:${applicationPort}/loan-approval/api/status`, 180);
  start('dev-shell', process.execPath, [join(projectDir, 'node_modules', 'vite', 'bin', 'vite.js')], {
    cwd: projectDir,
    env: { ...process.env, DEV_SHELL_PORT: String(devShellPort), SIMULATOR_ADDRESS: simulator, WORKFLOW_MODULE_ADDRESS: `http://127.0.0.1:${applicationPort}` },
  });
  devShell = `http://127.0.0.1:${devShellPort}`;
  await waitFor('dev-shell', devShell, 60);
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  stopAll();
  rmSync(logs, { recursive: true, force: true });
});

/**
 * Opens the dev shell as a user. The simulator plays the login: a request to it chooses the user and
 * sets the login cookie, which the dev shell and its simulator read like the cockpit reads the
 * cookie of a login. The dev shell asks for the user when it opens, so the cookie comes first.
 */
async function openAs(user) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const chosen = await page.request.post(`${devShell}/dev-shell/user/${user}`);
  assert.ok(chosen.ok(), `the simulator knows the user ${user}`);
  await page.goto(devShell);
  await page.locator('.dev-shell-user').getByText(user, { exact: true }).waitFor();
  return page;
}

/** The case of a portfolio review as the simulated cockpit lists it, once it is there. */
async function caseOf(reviewNumber) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await fetch(`${simulator}/official-api/gui/api/v1/workflow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'All', businessIds: [reviewNumber], pageNumber: 0, pageSize: 10 }),
    });
    const found = (await answer.json()).workflows?.[0];
    if (found?.endedAt) return found;
    await new Promise((later) => setTimeout(later, 500));
  }
  throw new Error(`the cockpit does not list the ended case ${reviewNumber}`);
}

describe('the dev shell shows the button "Start portfolio review"', () => {
  it('AC-43 grace, a risk manager, sees it', async () => {
    const grace = await openAs('grace');
    await grace.getByTestId('start-review').waitFor();
    assert.equal(await grace.getByTestId('start-review').textContent(), 'Start portfolio review');
    await grace.close();
  });

  it('AC-43 bob, a risk analyst who works with the module, and john, who has no group, see no button', async () => {
    for (const user of ['bob', 'john']) {
      const page = await openAs(user);
      // The header is drawn after the dev shell asked the simulator for the user. Give it the time.
      await page.waitForTimeout(1000);
      assert.equal(await page.locator('.dev-shell-user').getByText(user).count(), 1, `the dev shell works as ${user}`);
      assert.equal(await page.getByTestId('start-review').count(), 0, user);
      await page.close();
    }
  });
});

describe('the dialog "Start portfolio review" in the dev shell', () => {
  it('AC-43 AC-46 starts a requested review which ends at once, as the register is empty', async () => {
    const page = await openAs('grace');
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();

    await page.getByTestId('review-reason').fill('Quarterly check of the portfolio');
    await page.getByTestId('review-start').click();

    const toast = page.locator('.v-snackbar', { hasText: 'The portfolio review was started. Its number is' });
    await toast.waitFor();
    const number = /PR-\d{4}-\d{6}/.exec(await toast.textContent())?.[0];
    assert.ok(number, 'the notification names the number of the review');
    assert.equal(await page.getByTestId('start-review-form').count(), 0, 'the dialog is closed');

    const shown = await caseOf(number);
    assert.equal(shown.title.en, `Portfolio review ${number}, requested`);
    assert.equal(shown.title.de, `Portfolioprüfung ${number}, angefordert`);
    assert.equal(shown.details.kind.en, 'Requested');
    assert.equal(shown.details.status.en, 'Nothing to review');
    assert.equal(shown.details.status.de, 'Nichts zu prüfen');
    assert.equal(shown.initiator.id, 'grace');
    assert.equal(shown.details.loansAtRisk, 0);

    // AC-39: the review ended, so its page shows when, and the final status.
    await page.goto(`${devShell}/workflows/${shown.id}`);
    await page.getByTestId('review-number').waitFor();
    assert.equal(await page.getByTestId('review-number').textContent(), number);
    assert.equal(await page.getByTestId('review-kind').textContent(), 'Requested');
    assert.equal(await page.getByTestId('review-requested-by').textContent(), 'grace');
    assert.equal(await page.getByTestId('review-reason').textContent(), 'Quarterly check of the portfolio');
    assert.equal(await page.getByTestId('review-status').textContent(), 'Nothing to review');
    await page.getByTestId('review-ended-at').waitFor();
    await page.getByTestId('review-no-loans').waitFor();
    await page.getByTestId('review-no-actions').waitFor();
    await page.close();
  });

  it('AC-43 a reason which is missing or too long is explained and creates no case', async () => {
    const page = await openAs('grace');
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();

    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'This field is required.');
    await page.getByTestId('review-reason').fill('x'.repeat(201));
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'The reason has at most 200 characters.');

    assert.equal(await page.getByTestId('start-review-form').count(), 1, 'the dialog stays open');
    assert.equal(await page.locator('.v-snackbar', { hasText: 'was started' }).count(), 0);
    await page.close();
  });

  it('shows the button and the dialog in German when the user chooses German', async () => {
    const page = await openAs('grace');
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await page.getByTestId('start-review').getByText('Portfolioprüfung starten').waitFor();
    await page.getByTestId('start-review').click();
    await page.getByTestId('start-review-form').waitFor();
    assert.equal(await page.getByTestId('review-cancel').textContent(), 'Abbrechen');
    await page.getByTestId('review-start').click();
    assert.equal(await page.getByTestId('problem-review-reason').textContent(), 'Dieses Feld ist erforderlich.');
    await page.close();
  });
});

/** What the simulated cockpit was told about a user task the last time. */
async function lastReportOf(taskId) {
  return (await fetch(`${simulator}/simulator-api/usertask/${taskId}/report`)).json();
}

/** The open tasks of a page, polled until the BPMS has opened one: the answer of the module, as the cockpit asks it. */
async function reviewTaskOf(page, reviewNumber, loanAccountNumber) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    const answer = await page.request.get(`${devShell}/wm/loan-maintenance/api/portfolio-reviews/${reviewNumber}/assess-loan-at-risk?loanAccountNumber=${loanAccountNumber}`);
    if (answer.ok()) return (await answer.json()).taskId;
    await page.waitForTimeout(500);
  }
  throw new Error(`the review ${reviewNumber} has no open task "Assess loan at risk" for ${loanAccountNumber}`);
}

/**
 * Brings the loan of Jane Roe into the register: alice requests 25,000.00 EUR, the back office
 * accepts the three documents, treasury publishes the rates, the simulated customer signs at once,
 * the back office checks the contract, and the loan is paid out after the withdrawal period of a few seconds.
 * The register of loan-maintenance holds the loan then, with the score 820.
 *
 * @returns the loan account number of the loan
 */
async function paidOutLoanOfJane() {
  const alice = await openAs('alice');
  const created = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests`, {
    data: {
      requestedBy: 'alice',
      customerNumber: 'C-100001',
      amount: 25000,
      termMonths: 60,
      purpose: 'A new kitchen',
      documents: [
        { documentType: 'IDENTITY_DOCUMENT', archiveReference: 'ARC-1001' },
        { documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-1002' },
        { documentType: 'BANK_STATEMENTS', archiveReference: 'ARC-1003' },
      ],
    },
  });
  assert.equal(created.status(), 201);
  const number = (await created.json()).loanRequestNumber;
  let call;
  for (let attempt = 0; attempt < 120 && !call; attempt += 1) {
    const answer = await alice.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer`);
    if (answer.ok()) call = (await answer.json()).taskId;
    else await alice.waitForTimeout(500);
  }
  assert.equal((await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer/${call}`, { data: { creditCheckConsent: true } })).status(), 204);
  await alice.close();

  const frank = await openAs('frank');
  let documents = [];
  for (let attempt = 0; attempt < 120 && documents.length !== 3; attempt += 1) {
    const answer = await frank.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents`);
    documents = answer.ok() ? await answer.json() : [];
    if (documents.length !== 3) await frank.waitForTimeout(500);
  }
  for (const task of documents) {
    const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
    assert.equal(answer.status(), 204);
  }
  const published = await fetch(`${simulator}/simulator/test-api/treasury/publications?bankUrl=${encodeURIComponent(`${applicationUrl}/api`)}`);
  assert.ok(published.ok, 'treasury publishes the rates');
  let contract;
  for (let attempt = 0; attempt < 240 && !contract; attempt += 1) {
    const answer = await frank.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-contract`);
    if (answer.ok()) contract = (await answer.json()).taskId;
    else {
      // The rates may have been published before the loan request waited for them. Publish again.
      if (attempt % 20 === 19) await fetch(`${simulator}/simulator/test-api/treasury/publications?bankUrl=${encodeURIComponent(`${applicationUrl}/api`)}`);
      await frank.waitForTimeout(500);
    }
  }
  assert.ok(contract, `the loan request ${number} has a task "Check contract"`);
  const checked = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-contract/${contract}`, { data: { signatureMatches: true, allPagesSigned: true } });
  assert.equal(checked.status(), 204);
  await frank.close();
  const paidOut = await caseOf(number);
  assert.equal(paidOut.details.status.en, 'Paid out');
  return paidOut.details.loanAccountNumber;
}

/** The loan of Jane Roe which the first test of the form brings into the register. The next test reviews it again. */
let janesLoan;

describe('the form of the task "Assess loan at risk" in the dev shell', () => {
  it('AC-44 AC-45 the review finds Jane Roe at 480 instead of 820, bob decides, and the review ends with its report', async () => {
    const loanAccountNumber = await paidOutLoanOfJane();
    janesLoan = loanAccountNumber;
    const grace = await openAs('grace');
    const started = await grace.request.post(`${devShell}/wm/loan-maintenance/api/portfolio-reviews`, { data: { reason: 'Check after the payout' } });
    assert.equal(started.status(), 201);
    const reviewNumber = (await started.json()).reviewNumber;
    await grace.close();

    const bob = await openAs('bob');
    const taskId = await reviewTaskOf(bob, reviewNumber, loanAccountNumber);
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('assess-loan-at-risk').waitFor();
    assert.equal(await bob.getByTestId('review').textContent(), reviewNumber);
    assert.equal(await bob.getByTestId('loan-account').textContent(), loanAccountNumber);
    assert.equal(await bob.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await bob.getByTestId('amount').textContent(), '25,000.00 EUR');
    assert.equal(await bob.getByTestId('old-score').textContent(), '820');
    assert.equal(await bob.getByTestId('new-score').textContent(), '480');
    assert.equal(await bob.getByTestId('watch-list').textContent(), 'No');
    assert.equal(await bob.getByTestId('complete').isDisabled(), true, 'the decision is missing');

    const refused = await bob.request.post(`${devShell}/wm/loan-maintenance/api/portfolio-reviews/${reviewNumber}/assess-loan-at-risk/${taskId}`, { data: { decision: 'PUT_ON_WATCH_LIST' } });
    assert.equal(refused.status(), 400);
    assert.deepEqual((await refused.json()).problems, [{ field: 'comment', code: 'MISSING' }]);

    const task = await lastReportOf(taskId);
    assert.equal(task.title.en, 'Score of Jane Roe fell from 820 to 480');
    assert.equal(task.title.de, 'Score von Jane Roe von 820 auf 480 gefallen');

    await bob.getByTestId('decision-put-on').check();
    await bob.getByTestId('comment').fill('The score fell below 500');
    await bob.getByTestId('save').click();
    await bob.getByTestId('saved').waitFor();
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('comment').waitFor();
    assert.equal(await bob.getByTestId('comment').inputValue(), 'The score fell below 500', 'the draft is back');
    await bob.getByTestId('complete').click();

    await bob.getByTestId('completed').waitFor();
    await bob.locator('.v-snackbar', { hasText: 'The decision about the loan is recorded' }).waitFor();
    const finished = await caseOf(reviewNumber);
    assert.equal(finished.details.status.en, 'Finished');
    assert.equal(finished.details.status.de, 'Abgeschlossen');
    const report = await (await fetch(`${simulator}/simulator/test-api/correspondence/letters/${reviewNumber}-PORTFOLIO_REVIEW_REPORT`)).json();
    assert.equal(report.recipientId, 'RISK_MANAGERS');
    assert.equal(report.data.loansAtRisk, 1);
    assert.equal(report.data.putOnWatchList, 1);
    await bob.close();
  });

  it('11.2 the dev shell shows the columns of the task: customer, loan account number, old score and new score', async () => {
    const page = await openAs('bob');
    await page.goto(`${devShell}/columns`);
    const text = (await page.getByTestId('columns-of-user-tasks').allTextContents()).join(' ');
    for (const title of ['Customer', 'Loan account number', 'Old score', 'New score']) assert.ok(text.includes(title), `${title} in: ${text}`);
    await page.close();
  });

  it('shows the form in German when the user chooses German, and only the risk team: an advisor gets the note and no loan data', async () => {
    const loanAccountNumber = janesLoan;
    assert.ok(loanAccountNumber, 'the test before brought the loan of Jane Roe into the register');
    const grace = await openAs('grace');
    // The review of the test before ended, so a requested review may start again.
    const started = await grace.request.post(`${devShell}/wm/loan-maintenance/api/portfolio-reviews`, { data: { reason: 'Second check' } });
    assert.equal(started.status(), 201);
    const reviewNumber = (await started.json()).reviewNumber;
    await grace.close();

    const bob = await openAs('bob');
    const taskId = await reviewTaskOf(bob, reviewNumber, loanAccountNumber);
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('assess-loan-at-risk').waitFor();
    await bob.locator('.dev-shell-language').click();
    await bob.getByRole('option', { name: 'Deutsch' }).click();
    await bob.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await bob.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await bob.getByTestId('watch-list').textContent(), 'Ja');
    assert.equal(await bob.getByTestId('save').textContent(), 'Speichern');
    assert.equal(await bob.getByTestId('history-entry').count(), 1, 'the first review is in the history');
    await bob.close();

    const alice = await openAs('alice');
    await alice.goto(`${devShell}/tasks/${taskId}`);
    await alice.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await alice.getByTestId('problem-notAllowed').textContent(), 'Only the risk team works on this task.');
    assert.equal(await alice.getByTestId('customer-name').count(), 0);
    await alice.close();
  });
});

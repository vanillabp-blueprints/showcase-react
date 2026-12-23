// The button and the form in the dev shell, against the real application and the simulator. Nothing
// of the module is mocked: the form calls the API of the module, the module reads the customer
// from the simulated core banking, creates the loan request and reports the case to the simulated
// cockpit, and the test reads the case from that cockpit.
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
const logs = mkdtempSync(join(tmpdir(), 'dev-shell-test-'));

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

/** The case of a loan request as the simulated cockpit lists it. */
async function caseOf(loanRequestNumber) {
  const answer = await fetch(`${simulator}/official-api/gui/api/v1/workflow`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'All', businessIds: [loanRequestNumber], pageNumber: 0, pageSize: 10 }),
  });
  return (await answer.json()).workflows?.[0];
}

async function fillIn(page, changes = {}) {
  const values = { customerNumber: 'C-100001', amount: '25000', termMonths: '60', purpose: 'A new kitchen', documentType: 'Proof of income', archiveReference: 'ARC-1001', ...changes };
  await page.getByTestId('customer-number').fill(values.customerNumber);
  await page.getByTestId('amount').fill(values.amount);
  await page.getByTestId('term-months').fill(values.termMonths);
  await page.getByTestId('purpose').fill(values.purpose);
  await page.getByTestId('document-type').first().selectOption({ label: values.documentType });
  await page.getByTestId('archive-reference').first().fill(values.archiveReference);
}

/** Requests the loan 25,000.00 EUR over 60 months for Jane Roe through the module API, as the user of the page. */
async function requestLoanAs(page, customerNumber = 'C-100001') {
  const created = await page.request.post(`${devShell}/wm/loan-approval/api/loan-requests`, {
    data: {
      requestedBy: 'alice',
      customerNumber,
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
  return (await created.json()).loanRequestNumber;
}

/** The id of the open task "Call customer", as soon as the BPMS has opened it. */
async function callOf(page, loanRequestNumber) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await page.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${loanRequestNumber}/call-customer`);
    if (answer.ok()) return (await answer.json()).taskId;
    await page.waitForTimeout(500);
  }
  throw new Error(`the loan request ${loanRequestNumber} has no open task "Call customer"`);
}

/** Opens the form of a task in the dev shell, the page a cockpit shows for the task. */
async function openTask(page, taskId) {
  await page.goto(`${devShell}/tasks/${taskId}`);
  await page.getByTestId('call-customer').waitFor();
}

/** The open tasks "Check document" of a loan request, once the BPMS has opened all three. */
async function documentTasksOf(page, loanRequestNumber) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await page.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${loanRequestNumber}/check-documents`);
    if (answer.ok() && (await answer.json()).length === 3) return answer.json();
    await page.waitForTimeout(500);
  }
  throw new Error(`the loan request ${loanRequestNumber} has not got three tasks "Check document"`);
}

/** Requests a loan as alice and confirms the call, so the three documents wait for the back office. */
async function loanWithDocumentsToCheck() {
  const alice = await openAs('alice');
  const number = await requestLoanAs(alice);
  const answer = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer/${await callOf(alice, number)}`, {
    data: { creditCheckConsent: true },
  });
  assert.equal(answer.status(), 204);
  const tasks = await documentTasksOf(alice, number);
  await alice.close();
  return { number, income: tasks.find((task) => task.documentType === 'PROOF_OF_INCOME') };
}

describe('the dev shell shows the button "Request a loan"', () => {
  it('AC-07 alice, an advisor, sees it, and john, who has no group, does not', async () => {
    const alice = await openAs('alice');
    await alice.getByTestId('request-loan').waitFor();
    assert.equal(await alice.getByTestId('request-loan').textContent(), 'Request a loan');
    await alice.close();

    const john = await openAs('john');
    // The header is drawn after the dev shell asked the simulator for the user. Give it the time.
    await john.waitForTimeout(1000);
    assert.equal(await john.locator('.dev-shell-user').getByText('john').count(), 1, 'the dev shell works as john');
    assert.equal(await john.getByTestId('request-loan').count(), 0);
    await john.close();
  });

  it('AC-07 lea, a team lead, sees no button either', async () => {
    const lea = await openAs('lea');
    await lea.waitForTimeout(1000);
    assert.equal(await lea.getByTestId('request-loan').count(), 0);
    await lea.close();
  });
});

describe('the form "Request a loan" in the dev shell', () => {
  it('AC-01 creates a loan request, which is a case with the status Requested', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();

    await fillIn(page);
    await page.getByTestId('customer-name').waitFor();
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    await page.getByTestId('request').click();

    const toast = page.locator('.v-snackbar', { hasText: 'The loan request was created. Its number is' });
    await toast.waitFor();
    const number = /LR-\d{4}-\d{6}/.exec(await toast.textContent())?.[0];
    assert.ok(number, 'the notification names the number of the loan request');
    assert.equal(await page.getByTestId('start-form').count(), 0, 'the dialog is closed');

    let shown;
    for (let attempt = 0; attempt < 60 && !shown; attempt += 1) {
      shown = await caseOf(number);
      if (!shown) await page.waitForTimeout(500);
    }
    assert.ok(shown, `the cockpit lists the case ${number}`);
    assert.equal(shown.title.en, `Loan request ${number}, Jane Roe, 25,000.00 EUR`);
    assert.equal(shown.title.de, `Kreditantrag ${number}, Jane Roe, 25.000,00 EUR`);
    assert.equal(shown.details.status.en, 'Requested');
    assert.equal(shown.details.advisor, 'alice');
    await page.close();
  });

  it('AC-02 values the bank does not accept create no case and are explained', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();

    for (const [changes, field, message] of [
      [{ amount: '999.99' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
      [{ amount: '250000.01' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
      [{ termMonths: '11' }, 'termMonths', 'The term is between 12 and 120 months.'],
      [{ termMonths: '121' }, 'termMonths', 'The term is between 12 and 120 months.'],
      [{ customerNumber: 'C-999999' }, 'customerNumber', 'There is no customer with this number.'],
    ]) {
      await fillIn(page, changes);
      if (field === 'customerNumber') await page.getByTestId('problem-customerNumber').waitFor();
      await page.getByTestId('request').click();
      assert.equal(await page.getByTestId(`problem-${field}`).textContent(), message);
      assert.equal(await page.getByTestId('start-form').count(), 1, 'the dialog stays open');
    }
    assert.equal(await page.locator('.v-snackbar', { hasText: 'was created' }).count(), 0);
    await page.close();
  });

  it('AC-04 "Not reached" keeps the task open, counts the attempt and shows when it comes back', async () => {
    const page = await openAs('alice');
    const number = await requestLoanAs(page);
    const taskId = await callOf(page, number);
    await openTask(page, taskId);

    await page.getByTestId('not-reached').click();

    await page.getByTestId('not-reached-done').waitFor();
    assert.equal(await page.getByTestId('attempts').textContent(), '1');
    assert.notEqual((await page.getByTestId('follow-up-date').textContent()).trim(), '');
    assert.ok(!(await caseOf(number)).endedAt, 'the case goes on waiting for the call');
    await openTask(page, taskId);
    await page.getByTestId('follow-up-date').waitFor();
    assert.equal(await page.getByTestId('attempts').textContent(), '1', 'the next visit finds the attempt');
    await page.getByTestId('credit-check-consent').check();
    await page.getByTestId('customer-confirmed').click();
    await page.getByTestId('completed').waitFor();
    await page.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const page = await openAs('alice');
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await page.getByTestId('request-loan').getByText('Kredit beantragen').waitFor();
    await page.getByTestId('request-loan').click();
    await page.getByTestId('start-form').waitFor();
    assert.equal(await page.getByTestId('cancel').textContent(), 'Abbrechen');
    await page.getByTestId('request').click();
    assert.equal(await page.getByTestId('problem-customerNumber').textContent(), 'Dieses Feld ist erforderlich.');
    await page.close();
  });
});

describe('the form "Request an overdraft" in the dev shell', () => {
  /** Waits until the simulated cockpit lists the case and the case has ended. */
  async function endedCase(page, number) {
    let shown;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      shown = await caseOf(number);
      if (shown?.endedAt) return shown;
      await page.waitForTimeout(500);
    }
    throw new Error(`the case ${number} did not end: ${JSON.stringify(shown)}`);
  }

  async function requestOverdraft(page, customerNumber, limit) {
    await page.getByTestId('request-overdraft').click();
    await page.getByTestId('overdraft-form').waitFor();
    await page.getByTestId('overdraft-customer-number').fill(customerNumber);
    await page.getByTestId('overdraft-customer-name').waitFor();
    await page.getByTestId('overdraft-requested-limit').fill(limit);
    await page.getByTestId('overdraft-request').click();
    const toast = page.locator('.v-snackbar', { hasText: 'The overdraft request was created. Its number is' });
    await toast.waitFor();
    const number = /OD-\d{4}-\d{6}/.exec(await toast.textContent())?.[0];
    assert.ok(number, 'the notification names the number of the overdraft request');
    assert.equal(await page.getByTestId('overdraft-form').count(), 0, 'the dialog is closed');
    return number;
  }

  it('AC-40 alice sees the button, requests 1,500 EUR for John Signing and the limit is set to 700 EUR', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-overdraft').waitFor();
    assert.equal(await page.getByTestId('request-overdraft').textContent(), 'Request an overdraft');
    const number = await requestOverdraft(page, 'C-100002', '1500');

    const shown = await endedCase(page, number);
    assert.equal(shown.title.en, `Overdraft request ${number}, John Signing, 1,500.00 EUR`);
    assert.equal(shown.title.de, `Überziehungsrahmen ${number}, John Signing, 1.500,00 EUR`);
    assert.equal(shown.details.status.en, 'Limit set');
    assert.equal(shown.details.grantedLimit.en, '700.00 EUR');
    assert.equal(shown.details.grantedLimit.de, '700,00 EUR');
    await page.close();
  });

  it('AC-41 alice requests 600 EUR for Mark Medium and the overdraft is rejected without a granted limit', async () => {
    const page = await openAs('alice');
    const number = await requestOverdraft(page, 'C-100007', '600');

    const shown = await endedCase(page, number);
    assert.equal(shown.details.status.en, 'Rejected');
    assert.equal(shown.details.status.de, 'Abgelehnt');
    assert.equal(shown.details.grantedLimit, undefined);
    await page.close();
  });

  it('AC-40 values the bank does not accept create no case and are explained', async () => {
    const page = await openAs('alice');
    await page.getByTestId('request-overdraft').click();
    await page.getByTestId('overdraft-form').waitFor();
    await page.getByTestId('overdraft-customer-number').fill('C-100002');
    await page.getByTestId('overdraft-customer-name').waitFor();
    assert.equal(await page.getByTestId('overdraft-current-account').inputValue(), 'AT611904300234573202', 'one account is chosen at once');
    for (const [limit, message] of [
      ['499', 'The limit is between 500 and 10,000 EUR.'],
      ['10100', 'The limit is between 500 and 10,000 EUR.'],
      ['650', 'The limit goes in steps of 100 EUR.'],
    ]) {
      await page.getByTestId('overdraft-requested-limit').fill(limit);
      await page.getByTestId('overdraft-request').click();
      assert.equal(await page.getByTestId('problem-overdraft-requestedLimit').textContent(), message);
      assert.equal(await page.getByTestId('overdraft-form').count(), 1, 'the dialog stays open');
    }
    await page.getByTestId('overdraft-customer-number').fill('C-999999');
    await page.getByTestId('problem-overdraft-customerNumber').waitFor();
    assert.equal(await page.getByTestId('problem-overdraft-customerNumber').textContent(), 'There is no customer with this number.');
    await page.close();
  });

  it('shows the button and the form in German when the user chooses German', async () => {
    const page = await openAs('alice');
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();
    await page.getByTestId('request-overdraft').getByText('Überziehungsrahmen beantragen').waitFor();
    await page.getByTestId('request-overdraft').click();
    await page.getByTestId('overdraft-form').waitFor();
    await page.getByTestId('overdraft-requested-limit').fill('650');
    await page.getByTestId('overdraft-request').click();
    assert.equal(await page.getByTestId('problem-overdraft-requestedLimit').textContent(), 'Der Rahmen geht in Schritten von 100 EUR.');
    await page.close();
  });

  it('AC-07 lea and john see no button to request an overdraft, and the module refuses their request', async () => {
    for (const user of ['lea', 'john']) {
      const page = await openAs(user);
      await page.waitForTimeout(1000);
      assert.equal(await page.getByTestId('request-overdraft').count(), 0, user);
      const answer = await page.request.post(`${devShell}/wm/loan-approval/api/overdraft-requests`, {
        data: { requestedBy: 'alice', customerNumber: 'C-100002', currentAccount: 'AT611904300234573202', requestedLimit: 1000 },
      });
      assert.equal(answer.status(), 403, user);
      await page.close();
    }
  });
});

describe('the form of the task "Call customer" in the dev shell', () => {
  it('AC-01 shows the case data to read and lets the advisor save a draft, which the next visit finds', async () => {
    const page = await openAs('alice');
    const number = await requestLoanAs(page);
    const taskId = await callOf(page, number);

    await openTask(page, taskId);

    assert.equal(await page.getByTestId('loan-request').textContent(), number);
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.notEqual((await page.getByTestId('customer-phone').textContent()).trim(), '');
    assert.equal(await page.getByTestId('amount').textContent(), '25,000.00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 months');
    assert.equal(await page.getByTestId('purpose').textContent(), 'A new kitchen');
    assert.equal(await page.getByTestId('attempts').textContent(), '0');
    assert.equal(await page.getByTestId('credit-check-consent').isChecked(), false);
    assert.equal(await page.getByTestId('customer-confirmed').isDisabled(), true, 'the button needs the checkbox');

    await page.getByTestId('credit-check-consent').check();
    assert.equal(await page.getByTestId('customer-confirmed').isEnabled(), true);
    await page.getByTestId('save').click();
    await page.getByTestId('saved').waitFor();

    await openTask(page, taskId);
    await page.getByTestId('credit-check-consent').waitFor();
    assert.equal(await page.getByTestId('credit-check-consent').isChecked(), true, 'the draft is back');
    assert.ok(!(await caseOf(number)).endedAt, 'a draft does not complete anything');
    await page.close();
  });

  it('AC-01 "Customer confirmed" completes the task and the documents go to the back office', async () => {
    const page = await openAs('alice');
    const number = await requestLoanAs(page);
    await openTask(page, await callOf(page, number));

    await page.getByTestId('credit-check-consent').check();
    await page.getByTestId('customer-confirmed').click();

    await page.getByTestId('completed').waitFor();
    assert.equal(await page.getByTestId('customer-confirmed').isDisabled(), true);
    await page.locator('.v-snackbar', { hasText: 'The call is recorded' }).waitFor();
    assert.equal((await documentTasksOf(page, number)).length, 3, 'one task per document');
    await page.close();
  });

  it('AC-37 "Customer withdraws" withdraws the loan request and the task of the call is closed', async () => {
    const page = await openAs('alice');
    const number = await requestLoanAs(page);
    const taskId = await callOf(page, number);
    await openTask(page, taskId);

    await page.getByTestId('withdraws').click();
    await page.getByTestId('withdraw-reason').fill('The customer found a cheaper loan');
    await page.getByTestId('withdraw-submit').click();

    await page.getByTestId('withdrawn').waitFor();
    let ended;
    for (let attempt = 0; attempt < 60 && !ended?.endedAt; attempt += 1) {
      ended = await caseOf(number);
      if (!ended?.endedAt) await page.waitForTimeout(500);
    }
    assert.ok(ended.endedAt, 'the case ended');
    assert.deepEqual(ended.details.status, { en: 'Withdrawn', de: 'Zurückgezogen' });
    await page.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const page = await openAs('alice');
    const number = await requestLoanAs(page);
    const taskId = await callOf(page, number);
    await openTask(page, taskId);
    // The dev shell keeps the language in memory only, so it is chosen after the task is open.
    await page.locator('.dev-shell-language').click();
    await page.getByRole('option', { name: 'Deutsch' }).click();

    await page.getByTestId('customer-confirmed').getByText('Kunde hat bestätigt').waitFor();
    assert.equal(await page.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await page.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await page.getByTestId('customer-confirmed').textContent(), 'Kunde hat bestätigt');
    assert.equal(await page.getByTestId('save').textContent(), 'Speichern');
    await page.close();
  });

  it('AC-01 a user who is no advisor gets no form data, only the note that this is for advisors', async () => {
    const alice = await openAs('alice');
    const taskId = await callOf(alice, await requestLoanAs(alice));
    await alice.close();

    const lea = await openAs('lea');
    await lea.goto(`${devShell}/tasks/${taskId}`);
    await lea.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await lea.getByTestId('problem-notAllowed').textContent(), 'Only advisors work on this task.');
    assert.equal(await lea.getByTestId('customer-name').count(), 0);
    await lea.close();
  });

  it('AC-07 the module refuses a loan request of a user who is no advisor, whatever the form shows', async () => {
    const john = await openAs('john');
    const refused = await john.request.post(`${devShell}/wm/loan-approval/api/loan-requests`, {
      data: { requestedBy: 'john', customerNumber: 'C-100001', amount: 25000, termMonths: 60, purpose: 'x', documents: [{ documentType: 'PROOF_OF_INCOME', archiveReference: 'A' }] },
    });
    assert.equal(refused.status(), 403);
    await john.close();
  });
});

describe('the columns of the task list in the dev shell', () => {
  it('AC-01 name customer, amount, advisor and the promised answer date', async () => {
    const page = await openAs('alice');
    await page.goto(`${devShell}/columns`);
    const titles = await page.getByTestId('columns-of-user-tasks').allTextContents();
    const text = titles.join(' ');
    for (const title of ['Customer', 'Amount', 'Advisor', 'Promised answer']) assert.ok(text.includes(title), `${title} in: ${text}`);
    await page.close();
  });
});

describe('the form of the task "Check document" in the dev shell', () => {
  it('AC-08 shows the document to read, and the clerk saves a draft which the next visit finds', async () => {
    const { number, income } = await loanWithDocumentsToCheck();
    const frank = await openAs('frank');

    await frank.goto(`${devShell}/tasks/${income.taskId}`);
    await frank.getByTestId('check-document').waitFor();

    assert.equal(await frank.getByTestId('loan-request').textContent(), number);
    assert.equal(await frank.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await frank.getByTestId('document-type').textContent(), 'Proof of income');
    assert.equal(await frank.getByTestId('archive-reference').textContent(), 'ARC-1002');
    assert.equal(await frank.getByTestId('amount').textContent(), '25,000.00 EUR');
    assert.equal(await frank.getByTestId('complete').isDisabled(), true, 'the button needs a decision');

    await frank.getByTestId('decision-reject').check();
    await frank.getByTestId('reason').selectOption('EXPIRED');
    await frank.getByTestId('note').fill('Out of date');
    await frank.getByTestId('save').click();
    await frank.getByTestId('saved').waitFor();

    await frank.goto(`${devShell}/tasks/${income.taskId}`);
    await frank.getByTestId('decision-reject').waitFor();
    assert.equal(await frank.getByTestId('decision-reject').isChecked(), true, 'the draft is back');
    assert.equal(await frank.getByTestId('reason').inputValue(), 'EXPIRED');
    assert.equal(await frank.getByTestId('note').inputValue(), 'Out of date');
    assert.equal((await documentTasksOf(frank, number)).length, 3, 'a draft completes nothing');
    await frank.close();
  });

  it('AC-08 a rejection needs a reason, the three documents are checked one by one, and a LOW risk class goes on to wait for the interest rates (AC-16, AC-18, AC-30)', async () => {
    const { number, income } = await loanWithDocumentsToCheck();
    const frank = await openAs('frank');
    await frank.goto(`${devShell}/tasks/${income.taskId}`);
    await frank.getByTestId('decision-reject').check();
    await frank.getByTestId('complete').click();
    await frank.getByTestId('problem-reason').waitFor();
    assert.equal(await frank.getByTestId('completed').count(), 0);

    await frank.getByTestId('decision-accept').check();
    await frank.getByTestId('complete').click();
    await frank.getByTestId('completed').waitFor();
    await frank.locator('.v-snackbar', { hasText: 'The check is recorded' }).waitFor();

    const others = (await (await frank.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents`)).json()).filter((open) => open.taskId !== income.taskId);
    assert.equal(others.length, 2);
    for (const task of others) {
      const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
      assert.equal(answer.status(), 204);
    }
    let waiting;
    for (let attempt = 0; attempt < 120 && !waiting; attempt += 1) {
      waiting = (await caseOf(number))?.details?.status?.en === 'Waiting for interest rates';
      if (!waiting) await frank.waitForTimeout(500);
    }
    assert.ok(waiting, `the cockpit shows that the case ${number} waits for the interest rates`);
    assert.equal((await caseOf(number)).details.status.de, 'Warten auf Zinssätze');
    assert.ok(!(await caseOf(number)).endedAt, 'the case is still open');
    // Jane Roe has the score 820 and asks for 25,000.00 EUR: the decision table says LOW, which goes on without assessment (AC-16, AC-18).
    assert.deepEqual((await caseOf(number)).details.riskClass, { en: 'Low', de: 'Niedrig' });
    await frank.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const { income } = await loanWithDocumentsToCheck();
    const frank = await openAs('frank');
    await frank.goto(`${devShell}/tasks/${income.taskId}`);
    await frank.getByTestId('check-document').waitFor();
    await frank.locator('.dev-shell-language').click();
    await frank.getByRole('option', { name: 'Deutsch' }).click();

    await frank.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await frank.getByTestId('document-type').textContent(), 'Einkommensnachweis');
    assert.equal(await frank.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await frank.getByTestId('save').textContent(), 'Speichern');
    await frank.close();
  });

  it('AC-08 only the back office: an advisor gets the note and no document data', async () => {
    const { income } = await loanWithDocumentsToCheck();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/tasks/${income.taskId}`);
    await alice.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await alice.getByTestId('problem-notAllowed').textContent(), 'Only the back office works on this task.');
    assert.equal(await alice.getByTestId('customer-name').count(), 0);
    await alice.close();
  });
});

/**
 * Brings a loan request to the task "Check contract": the three documents are accepted, treasury
 * publishes the interest rates, the simulated customer signs at once. Everything which waits for
 * rates goes on, so the tests run one after the other.
 */
async function loanWithContractToCheck() {
  const { number } = await loanWithDocumentsToCheck();
  const frank = await openAs('frank');
  for (const task of await documentTasksOf(frank, number)) {
    const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
    assert.equal(answer.status(), 204);
  }
  for (let attempt = 0; attempt < 120 && (await caseOf(number))?.details?.status?.en !== 'Waiting for interest rates'; attempt += 1) await frank.waitForTimeout(500);
  const published = await fetch(`${simulator}/simulator/test-api/treasury/publications?bankUrl=${encodeURIComponent(`${applicationUrl}/api`)}`);
  assert.ok(published.ok, 'treasury publishes the rates');
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await frank.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-contract`);
    if (answer.ok()) return { number, taskId: (await answer.json()).taskId, frank };
    await frank.waitForTimeout(500);
  }
  throw new Error(`the loan request ${number} has no open task "Check contract"`);
}

describe('the form of the task "Check contract" in the dev shell', () => {
  it('11.3 shows the contract to read, and the clerk saves a draft which the next visit finds', async () => {
    const { number, taskId, frank } = await loanWithContractToCheck();

    await frank.goto(`${devShell}/tasks/${taskId}`);
    await frank.getByTestId('check-contract').waitFor();

    assert.equal(await frank.getByTestId('loan-request').textContent(), number);
    assert.equal(await frank.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await frank.getByTestId('amount').textContent(), '25,000.00 EUR');
    assert.equal(await frank.getByTestId('term').textContent(), '60 months');
    assert.match(await frank.getByTestId('interest-rate').textContent(), /^\d+\.\d\d %$/);
    assert.match(await frank.getByTestId('monthly-instalment').textContent(), /^[\d,]+\.\d\d EUR$/);
    assert.equal(await frank.getByTestId('partner-bank').textContent(), 'none');
    assert.notEqual((await frank.getByTestId('signing-date').textContent()).trim(), '');
    assert.equal(await frank.getByTestId('complete').isDisabled(), true, 'the button needs both checkboxes');

    await frank.getByTestId('signature-matches').check();
    await frank.getByTestId('save').click();
    await frank.getByTestId('saved').waitFor();

    await frank.goto(`${devShell}/tasks/${taskId}`);
    await frank.getByTestId('signature-matches').waitFor();
    assert.equal(await frank.getByTestId('signature-matches').isChecked(), true, 'the draft is back');
    assert.equal(await frank.getByTestId('all-pages-signed').isChecked(), false);
    assert.ok(!(await caseOf(number)).endedAt, 'a draft does not complete anything');
    await frank.close();
  });

  it('AC-34 completing the check sends the copy of the contract to the customer, and the case ends', async () => {
    const { number, taskId, frank } = await loanWithContractToCheck();
    assert.equal((await caseOf(number)).details.status.en, 'Checking contract');
    await frank.goto(`${devShell}/tasks/${taskId}`);
    await frank.getByTestId('signature-matches').check();
    await frank.getByTestId('all-pages-signed').check();
    await frank.getByTestId('complete').click();

    await frank.getByTestId('completed').waitFor();
    await frank.locator('.v-snackbar', { hasText: 'The check is recorded' }).waitFor();
    let ended;
    for (let attempt = 0; attempt < 120 && !ended; attempt += 1) {
      ended = (await caseOf(number))?.endedAt;
      if (!ended) await frank.waitForTimeout(500);
    }
    assert.ok(ended, 'the case ends after the payout');
    const paidOut = await caseOf(number);
    assert.equal(paidOut.details.status.en, 'Paid out');
    assert.match(paidOut.details.loanAccountNumber, /^LA-/, 'the case shows the loan account number');
    const copy = await (await fetch(`${simulator}/simulator/test-api/correspondence/letters/${number}-CONTRACT_COPY-1`)).json();
    assert.equal(copy.template, 'CONTRACT_COPY');
    assert.equal(copy.recipientKind, 'CUSTOMER');
    assert.equal(copy.recipientId, 'C-100001');
    assert.deepEqual(copy.attachmentNames, ['contract.pdf']);
    assert.equal((await fetch(`${simulator}/simulator/test-api/correspondence/letters/${number}-CONTRACT_COPY-2`)).status, 404, 'no partner bank, no second copy');
    await frank.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const { taskId, frank } = await loanWithContractToCheck();
    await frank.goto(`${devShell}/tasks/${taskId}`);
    await frank.getByTestId('check-contract').waitFor();
    await frank.locator('.dev-shell-language').click();
    await frank.getByRole('option', { name: 'Deutsch' }).click();

    await frank.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await frank.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await frank.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await frank.getByTestId('partner-bank').textContent(), 'keine');
    assert.equal(await frank.getByTestId('save').textContent(), 'Speichern');
    await frank.close();
  });

  it('11.2 only the back office: an advisor gets the note and no contract data', async () => {
    const { taskId, frank } = await loanWithContractToCheck();
    await frank.close();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/tasks/${taskId}`);
    await alice.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await alice.getByTestId('problem-notAllowed').textContent(), 'Only the back office works on this task.');
    assert.equal(await alice.getByTestId('customer-name').count(), 0);
    await alice.close();
  });
});

/** The case of a loan request as the simulated cockpit lists it, as soon as the module reported it. */
async function reportedCaseOf(page, loanRequestNumber) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const found = await caseOf(loanRequestNumber);
    if (found) return found;
    await page.waitForTimeout(500);
  }
  throw new Error(`the cockpit has no case for the loan request ${loanRequestNumber}`);
}

/** Requests a loan as alice, whose customer C-100001 she advises, and waits for the open call. */
async function loanWithOpenCall() {
  const alice = await openAs('alice');
  const number = await requestLoanAs(alice);
  const taskId = await callOf(alice, number);
  const workflow = await reportedCaseOf(alice, number);
  await alice.close();
  return { number, taskId, workflow };
}

/** What the simulated cockpit got last about a user task. */
async function lastReportOf(taskId) {
  return (await fetch(`${simulator}/simulator-api/usertask/${taskId}/report`)).json();
}

describe('the case page in the dev shell', () => {
  it('11.5 shows the details of the loan request to a team lead and offers "Change advisor"', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);

    await lea.getByTestId('case-number').waitFor();
    assert.equal(await lea.getByTestId('case-number').textContent(), number);
    assert.equal(await lea.getByTestId('case-customer').textContent(), 'Jane Roe');
    assert.equal(await lea.getByTestId('case-advisor').textContent(), 'alice');
    assert.equal(await lea.getByTestId('case-amount').textContent(), '25,000.00 EUR');
    assert.equal(await lea.getByTestId('case-status').textContent(), 'Requested');
    await lea.getByTestId('change-advisor').waitFor();
    await lea.close();
  });

  it('AC-06 lea changes the advisor to erin: the old call is closed, erin gets a new call and lea is recorded as the cause', async () => {
    const { number, taskId, workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.getByTestId('change-advisor').click();
    await lea.getByTestId('new-advisor').fill('erin');
    await lea.getByTestId('change-advisor-submit').click();

    await lea.locator('.v-snackbar', { hasText: 'The advisor is changed.' }).waitFor();
    await lea.getByTestId('case-advisor').and(lea.getByText('erin')).waitFor();

    // Only advisors ask for the open call, so erin does.
    const erin = await openAs('erin');
    let newTaskId;
    for (let attempt = 0; attempt < 120 && (newTaskId === undefined || newTaskId === taskId); attempt += 1) {
      const open = await erin.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer`);
      newTaskId = open.ok() ? (await open.json()).taskId : undefined;
      if (newTaskId === undefined || newTaskId === taskId) await erin.waitForTimeout(500);
    }
    await erin.close();
    assert.ok(newTaskId && newTaskId !== taskId, 'a new call is open');
    let report;
    for (let attempt = 0; attempt < 60 && report?.assignee !== 'erin'; attempt += 1) {
      report = await lastReportOf(newTaskId);
      if (report?.assignee !== 'erin') await lea.waitForTimeout(500);
    }
    assert.equal(report.assignee, 'erin');
    assert.equal(report.initiator, 'lea');
    assert.equal((await caseOf(number)).details.advisor, 'erin');
    await lea.close();
  });

  it('AC-06 a new advisor must be named, and the form says so', async () => {
    const { workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.getByTestId('change-advisor').click();
    await lea.getByTestId('change-advisor-submit').click();
    await lea.getByTestId('new-advisor-problem').waitFor();
    assert.equal(await lea.getByTestId('new-advisor-problem').textContent(), 'Enter the user name of the new advisor.');
    await lea.getByTestId('new-advisor').fill('alice');
    await lea.getByTestId('change-advisor-submit').click();
    await lea.getByText('This advisor has the case already.').waitFor();
    await lea.close();
  });

  it('11.5 an advisor sees the details and no action', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/workflows/${workflow.id}`);
    await alice.getByTestId('case-number').waitFor();
    assert.equal(await alice.getByTestId('case-number').textContent(), number);
    await alice.getByTestId('withdraw-loan-request').waitFor();
    assert.equal(await alice.getByTestId('no-actions').count(), 0);
    assert.equal(await alice.getByTestId('change-advisor').count(), 0);
    await alice.close();
  });

  it('AC-37 alice withdraws the loan request on the case page: the case ends as Withdrawn and the action is gone', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/workflows/${workflow.id}`);
    await alice.getByTestId('withdraw-loan-request').click();
    await alice.getByTestId('withdraw-submit').click();
    await alice.getByTestId('withdraw-problem').waitFor();
    await alice.getByTestId('withdraw-reason').fill('The customer found a cheaper loan');
    await alice.getByTestId('withdraw-submit').click();

    await alice.locator('.v-snackbar', { hasText: 'The loan request is withdrawn.' }).waitFor();
    await alice.getByTestId('case-status').and(alice.getByText('Withdrawn')).waitFor();
    await alice.getByTestId('no-actions').waitFor();
    assert.equal(await alice.getByTestId('withdraw-loan-request').count(), 0);
    let ended;
    for (let attempt = 0; attempt < 60 && !ended?.endedAt; attempt += 1) {
      ended = await caseOf(number);
      if (!ended?.endedAt) await alice.waitForTimeout(500);
    }
    assert.ok(ended.endedAt, 'the cockpit knows the case ended');
    assert.deepEqual(ended.details.status, { en: 'Withdrawn', de: 'Zurückgezogen' });
    await alice.close();
  });

  it('AC-38 a team lead who withdraws a case which ended meanwhile gets the refusal, and the action goes', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.getByTestId('withdraw-loan-request').click();
    await lea.getByTestId('withdraw-reason').fill('Too late');
    // The case is withdrawn behind the back of the page, so the module has to refuse.
    const alice = await openAs('alice');
    const direct = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/withdrawal`, { data: { reason: 'Another way' } });
    assert.equal(direct.status(), 204);
    await alice.close();
    await lea.getByTestId('withdraw-submit').click();

    await lea.getByTestId('withdraw-problem-tooLate').waitFor();
    assert.equal(await lea.getByTestId('withdraw-problem-tooLate').textContent(), 'This loan request can no longer be withdrawn.');
    await lea.getByTestId('withdraw-loan-request').waitFor({ state: 'detached' });
    await lea.close();
  });

  it('11.5 the case page shows the open task of the case from the cockpit and draws the process with the step where the case stands', async () => {
    const { workflow } = await loanWithOpenCall();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/workflows/${workflow.id}`);

    await alice.getByTestId('open-task').waitFor();
    assert.match(await alice.getByTestId('open-task-title').textContent(), /Jane Roe/);
    await alice.locator('[data-element-id="Task_CallCustomer"].bc-current').waitFor();
    assert.equal(await alice.locator('[data-element-id="Start_LoanRequested"].bc-passed').count(), 1);
    assert.equal(await alice.locator('.bjs-powered-by').first().isVisible(), true, 'the bpmn.io logo stays visible');
    await alice.getByTestId('process-steps').waitFor();
    assert.equal(await alice.getByTestId('process-step').last().getAttribute('data-current'), 'true');
    await alice.close();
  });

  it('AC-39 AC-37 a withdrawn case shows its end time, the final status and the steps it went through to the end', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const alice = await openAs('alice');
    const withdrawn = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/withdrawal`, { data: { reason: 'The customer changed his mind' } });
    assert.equal(withdrawn.status(), 204);
    let ended;
    for (let attempt = 0; attempt < 60 && !ended?.endedAt; attempt += 1) {
      ended = await caseOf(number);
      if (!ended?.endedAt) await alice.waitForTimeout(500);
    }
    assert.ok(ended.endedAt, 'the cockpit knows the case ended');
    await alice.goto(`${devShell}/workflows/${workflow.id}`);

    await alice.getByTestId('case-ended-at').waitFor();
    assert.equal(await alice.getByTestId('case-status').textContent(), 'Withdrawn');
    assert.match(await alice.getByTestId('case-details').textContent(), /Final status/);
    await alice.getByTestId('no-open-tasks').waitFor();
    await alice.getByTestId('process-steps').waitFor();
    assert.match(await alice.getByTestId('process-steps').textContent(), /Withdrawal requested/);
    assert.equal(await alice.locator('[data-testid="process-step"][data-current="true"]').count(), 0, 'nothing runs any more');
    await alice.close();
  });

  it('AC-52 the part "Changes" shows the request by alice, and the withdrawal by lea with the new status', async () => {
    const { number, workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);

    await lea.getByTestId('change').first().waitFor();
    assert.equal(await lea.getByTestId('change-by').first().textContent(), 'alice');
    assert.match(await lea.getByTestId('change-field').first().textContent(), /Status: Requested/);
    const withdrawn = await lea.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/withdrawal`, { data: { reason: 'The customer changed his mind' } });
    assert.equal(withdrawn.status(), 204);
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.locator('[data-testid="change"]:has-text("The customer changed his mind")').waitFor();
    const row = lea.locator('[data-testid="change"]:has-text("The customer changed his mind")');
    assert.equal(await row.getByTestId('change-by').textContent(), 'lea');
    assert.match(await row.textContent(), /Status: Requested \u2192 Withdrawn/);
    await lea.close();
  });

  it('shows the page in German when the user chooses German', async () => {
    const { workflow } = await loanWithOpenCall();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.getByTestId('case-number').waitFor();
    await lea.locator('.dev-shell-language').click();
    await lea.getByRole('option', { name: 'Deutsch' }).click();

    await lea.getByTestId('change-advisor').getByText('Berater ändern').waitFor();
    assert.equal(await lea.getByTestId('case-amount').textContent(), '25.000,00 EUR');
    assert.equal(await lea.getByTestId('case-status').textContent(), 'Angefragt');
    assert.equal(await lea.getByTestId('case-term').textContent(), '60 Monate');
    await lea.close();
  });
});

/** The status of a loan request in the cockpit, once it is the one asked for. */
async function awaitStatus(page, number, status) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if ((await caseOf(number))?.details?.status?.en === status) return;
    await page.waitForTimeout(500);
  }
  throw new Error(`the cockpit does not show the status ${status} for ${number}`);
}

/** The clerk rejects the proof of income as expired and accepts the other two: the bank waits for documents. */
async function loanWaitingForDocuments() {
  const { number } = await loanWithDocumentsToCheck();
  const frank = await openAs('frank');
  for (const task of await documentTasksOf(frank, number)) {
    const data = task.documentType === 'PROOF_OF_INCOME' ? { decision: 'REJECT', reason: 'EXPIRED', note: 'Valid until June' } : { decision: 'ACCEPT' };
    const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data });
    assert.equal(answer.status(), 204);
  }
  await awaitStatus(frank, number, 'Waiting for documents');
  await frank.close();
  return { number, workflow: await caseOf(number) };
}

describe('the missing documents in the dev shell', () => {
  it('AC-09 AC-10 the case page lists the rejected document and frank registers a new proof of income: only that document is checked again', async () => {
    const { number, workflow } = await loanWaitingForDocuments();
    const frank = await openAs('frank');
    await frank.goto(`${devShell}/workflows/${workflow.id}`);

    await frank.getByTestId('case-status').and(frank.getByText('Waiting for documents')).waitFor();
    assert.deepEqual(await frank.getByTestId('case-document-result').allTextContents(), ['Accepted', 'Rejected, Expired, Valid until June', 'Accepted']);
    await frank.getByTestId('register-documents').click();
    await frank.getByTestId('register-submit').click();
    await frank.getByTestId('register-problem').waitFor();
    assert.equal(await frank.getByTestId('register-problem').textContent(), 'Every document needs a type and a reference.');
    await frank.getByTestId('register-type').selectOption('PROOF_OF_INCOME');
    await frank.getByTestId('register-reference').fill('ARC-2001');
    await frank.getByTestId('register-submit').click();

    await frank.locator('.v-snackbar', { hasText: 'The documents are registered.' }).waitFor();
    await frank.getByTestId('case-status').and(frank.getByText('Checking documents')).waitFor();
    await frank.getByTestId('no-actions').waitFor();
    let open = [];
    for (let attempt = 0; attempt < 60 && open.length !== 1; attempt += 1) {
      open = await (await frank.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents`)).json();
      if (open.length !== 1) await frank.waitForTimeout(500);
    }
    assert.equal(open.length, 1, 'only the new document gets a task');
    assert.equal(open[0].archiveReference, 'ARC-2001');
    await frank.close();
  });

  it('AC-10 an advisor registers too, a team lead sees no such action, and the German page is German', async () => {
    const { workflow } = await loanWaitingForDocuments();
    const lea = await openAs('lea');
    await lea.goto(`${devShell}/workflows/${workflow.id}`);
    await lea.getByTestId('case-number').waitFor();
    assert.equal(await lea.getByTestId('register-documents').count(), 0);
    await lea.close();

    const alice = await openAs('alice');
    await alice.goto(`${devShell}/workflows/${workflow.id}`);
    await alice.getByTestId('register-documents').waitFor();
    await alice.locator('.dev-shell-language').click();
    await alice.getByRole('option', { name: 'Deutsch' }).click();
    await alice.getByTestId('register-documents').getByText('Fehlende Unterlagen erfassen').waitFor();
    assert.equal(await alice.getByTestId('case-status').textContent(), 'Warten auf Unterlagen');
    assert.deepEqual(await alice.getByTestId('case-document-result').allTextContents(), ['Akzeptiert', 'Abgelehnt, Abgelaufen, Valid until June', 'Akzeptiert']);
    await alice.close();
  });

  it('AC-11 without new documents the case closes as incomplete, the page shows it and offers no action', async () => {
    const { number, workflow } = await loanWaitingForDocuments();
    const frank = await openAs('frank');
    await awaitStatus(frank, number, 'Incomplete');
    assert.equal((await caseOf(number)).details.status.de, 'Unvollständig');
    await frank.goto(`${devShell}/workflows/${workflow.id}`);
    await frank.getByTestId('case-status').and(frank.getByText('Incomplete')).waitFor();
    await frank.getByTestId('no-actions').waitFor();
    assert.equal(await frank.getByTestId('register-documents').count(), 0);
    for (let attempt = 0; attempt < 60 && !(await caseOf(number)).endedAt; attempt += 1) await frank.waitForTimeout(500);
    assert.ok((await caseOf(number)).endedAt, 'the case has ended');
    await frank.close();
  });
});

describe('a loan request with a low score in the dev shell', () => {
  it('AC-17 Rita Low is rejected: the case page shows the status Rejected in both languages and offers no action', async () => {
    const alice = await openAs('alice');
    const number = await requestLoanAs(alice, 'C-100006');
    const call = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer/${await callOf(alice, number)}`, {
      data: { creditCheckConsent: true },
    });
    assert.equal(call.status(), 204);
    const frank = await openAs('frank');
    for (const task of await documentTasksOf(frank, number)) {
      const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
      assert.equal(answer.status(), 204);
    }
    await awaitStatus(frank, number, 'Rejected');
    const rejected = await caseOf(number);
    assert.equal(rejected.details.status.de, 'Abgelehnt');
    await alice.goto(`${devShell}/workflows/${rejected.id}`);
    await alice.getByTestId('case-status').and(alice.getByText('Rejected')).waitFor();
    await alice.getByTestId('no-actions').waitFor();
    await alice.locator('.dev-shell-language').click();
    await alice.getByRole('option', { name: 'Deutsch' }).click();
    await alice.getByTestId('case-status').and(alice.getByText('Abgelehnt')).waitFor();
    for (let attempt = 0; attempt < 60 && !(await caseOf(number)).endedAt; attempt += 1) await alice.waitForTimeout(500);
    assert.ok((await caseOf(number)).endedAt, 'the case has ended');
    await alice.close();
    await frank.close();
  });
});

/** The open task "Rate customer manually" of a credit check, as soon as the 10 seconds of the test are over. */
async function ratingOf(page, creditCheckNumber) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    const answer = await page.request.get(`${devShell}/wm/loan-approval/api/credit-checks/${creditCheckNumber}/rate-manually`);
    if (answer.ok()) return (await answer.json()).taskId;
    await page.waitForTimeout(500);
  }
  throw new Error(`the credit check ${creditCheckNumber} has no open task "Rate customer manually"`);
}

/** The number of the credit check which a loan request asked for: the credit check reports the loan request as the case which asked. */
async function creditCheckOf(page, loanRequestNumber) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    const answer = await fetch(`${simulator}/official-api/gui/api/v1/workflow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'All', pageNumber: 0, pageSize: 200 }),
    });
    const found = (await answer.json()).workflows?.find((workflow) => workflow.bpmnProcessId === 'credit_check' && workflow.details?.askedFor === loanRequestNumber);
    if (found) return found.businessId;
    await page.waitForTimeout(500);
  }
  throw new Error(`the loan request ${loanRequestNumber} did not ask for a credit check`);
}

/** Paula Slow, whom the agency never answers: the documents are accepted and the credit check waits for the risk team. */
async function loanOfPaulaSlow() {
  const alice = await openAs('alice');
  const number = await requestLoanAs(alice, 'C-100005');
  const answer = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer/${await callOf(alice, number)}`, {
    data: { creditCheckConsent: true },
  });
  assert.equal(answer.status(), 204);
  const tasks = await documentTasksOf(alice, number);
  await alice.close();
  const frank = await openAs('frank');
  for (const task of tasks) {
    const accepted = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
    assert.equal(accepted.status(), 204);
  }
  await frank.close();
  return { number, bob: await openAs('bob') };
}

describe('the form of the task "Rate customer manually" in the dev shell', () => {
  it('AC-14 the agency does not answer, bob rates the customer and the score reaches the loan request', async () => {
    const { number, bob } = await loanOfPaulaSlow();
    const creditCheck = await creditCheckOf(bob, number);
    const taskId = await ratingOf(bob, creditCheck);
    await awaitStatus(bob, creditCheck, 'Manual rating');
    const report = await lastReportOf(taskId);
    assert.deepEqual(report.candidateGroups, ['RISK_TEAM']);
    assert.equal(report.notificationDelivery, 'FORCE');

    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('rate-manually').waitFor();
    assert.equal(await bob.getByTestId('customer-name').textContent(), 'Paula Slow');
    assert.equal(await bob.getByTestId('asked-by').textContent(), 'Loan request');
    assert.equal(await bob.getByTestId('asking-case').textContent(), number);
    await bob.getByTestId('score').fill('710');
    await bob.getByTestId('save').click();
    await bob.getByTestId('saved').waitFor();
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('score').waitFor();
    assert.equal(await bob.getByTestId('score').inputValue(), '710', 'the draft is back');

    await bob.getByTestId('source').fill('second agency, report of 19 Nov');
    await bob.getByTestId('complete').click();
    await bob.getByTestId('completed').waitFor();
    await bob.locator('.v-snackbar', { hasText: 'The score is recorded' }).waitFor();

    let loanRequest;
    for (let attempt = 0; attempt < 120 && loanRequest?.creditScore !== 710; attempt += 1) {
      loanRequest = await (await bob.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}`)).json();
      if (loanRequest.creditScore !== 710) await bob.waitForTimeout(500);
    }
    assert.equal(loanRequest.creditScore, 710, 'the score of bob is the score of the loan request');
    await bob.close();
  });

  it('11.3 refuses a score out of range with a text, and shows the form in German', async () => {
    const { number, bob } = await loanOfPaulaSlow();
    const taskId = await ratingOf(bob, await creditCheckOf(bob, number));
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('rate-manually').waitFor();
    await bob.getByTestId('score').fill('1001');
    await bob.getByTestId('source').fill('x');
    await bob.getByTestId('complete').click();
    await bob.getByTestId('problem-score').waitFor();
    assert.equal(await bob.getByTestId('problem-score').textContent(), 'The score is a whole number from 0 to 1000.');
    await bob.locator('.dev-shell-language').click();
    await bob.getByRole('option', { name: 'Deutsch' }).click();
    await bob.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await bob.getByTestId('asked-by').textContent(), 'Kreditantrag');
    await bob.close();
  });

  it('11.2 only the risk team: an advisor gets the note and no case data', async () => {
    const { number, bob } = await loanOfPaulaSlow();
    const taskId = await ratingOf(bob, await creditCheckOf(bob, number));
    await bob.close();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/tasks/${taskId}`);
    await alice.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await alice.getByTestId('problem-notAllowed').textContent(), 'Only the risk team works on this task.');
    assert.equal(await alice.getByTestId('customer-name').count(), 0);
    await alice.close();
  });

  it('7 the case page of the credit check shows who rated by hand, and an advisor does not see it', async () => {
    const { number, bob } = await loanOfPaulaSlow();
    const creditCheck = await creditCheckOf(bob, number);
    const taskId = await ratingOf(bob, creditCheck);
    const done = await bob.request.post(`${devShell}/wm/loan-approval/api/credit-checks/${creditCheck}/rate-manually/${taskId}`, { data: { score: 640, source: 'second agency' } });
    assert.equal(done.status(), 204);
    await awaitStatus(bob, creditCheck, 'Finished');
    const workflow = await caseOf(creditCheck);

    await bob.goto(`${devShell}/workflows/${workflow.id}`);
    await bob.getByTestId('credit-check-number').waitFor();
    assert.equal(await bob.getByTestId('credit-check-number').textContent(), creditCheck);
    assert.equal((await bob.getByTestId('credit-check-asking-case').textContent()).trim(), number);
    assert.equal(await bob.getByTestId('credit-check-score').textContent(), '640');
    assert.equal(await bob.getByTestId('credit-check-score-source').textContent(), 'Manual');
    assert.equal(await bob.getByTestId('credit-check-rated-by').textContent(), 'bob');
    await bob.getByTestId('credit-check-no-actions').waitFor();
    // AC-39: the credit check ended, so the page shows when, and the final status.
    await bob.getByTestId('credit-check-ended-at').waitFor();
    assert.equal(await bob.getByTestId('credit-check-status').textContent(), 'Finished');
    // 7: the risk team sees loan requests, so the case which asked is a link to its page.
    const asking = await caseOf(number);
    await bob.getByTestId('credit-check-asking-case-link').click();
    await bob.waitForURL(`**/workflows/${asking.id}`);
    await bob.getByTestId('case-number').waitFor();
    assert.equal(await bob.getByTestId('case-number').textContent(), number);
    await bob.close();

    const alice = await openAs('alice');
    const refused = await alice.request.get(`${devShell}/wm/loan-approval/api/credit-checks/${creditCheck}`);
    assert.equal(refused.status(), 403);
    await alice.close();
  });
});

/**
 * Brings the loan request of Mark Medium (score 520, 25,000.00 EUR, so the risk class High) to the
 * task "Assess risk": the call is confirmed and the three documents are accepted.
 */
async function loanWithRiskToAssess() {
  const alice = await openAs('alice');
  const number = await requestLoanAs(alice, 'C-100007');
  const call = await alice.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/call-customer/${await callOf(alice, number)}`, {
    data: { creditCheckConsent: true },
  });
  assert.equal(call.status(), 204);
  await alice.close();
  const frank = await openAs('frank');
  for (const task of await documentTasksOf(frank, number)) {
    const answer = await frank.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/check-documents/${task.taskId}`, { data: { decision: 'ACCEPT' } });
    assert.equal(answer.status(), 204);
  }
  await frank.close();
  const bob = await openAs('bob');
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await bob.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/assess-risk`);
    if (answer.ok()) return { number, taskId: (await answer.json()).taskId, bob };
    await bob.waitForTimeout(500);
  }
  throw new Error(`the loan request ${number} has no open task "Assess risk"`);
}

describe('the case page of an overdraft request in the dev shell', () => {
  it('AC-39 11.5 the page shows the granted limit, the end time and the final status Limit set, and the case list reports its columns', async () => {
    const alice = await openAs('alice');
    const requested = await alice.request.post(`${devShell}/wm/loan-approval/api/overdraft-requests`, {
      data: { requestedBy: 'alice', customerNumber: 'C-100002', currentAccount: 'AT611904300234573202', requestedLimit: 1500 },
    });
    assert.equal(requested.status(), 201);
    const { overdraftRequestNumber: number } = await requested.json();
    let ended;
    for (let attempt = 0; attempt < 120 && !ended?.endedAt; attempt += 1) {
      ended = await caseOf(number);
      if (!ended?.endedAt) await alice.waitForTimeout(500);
    }
    assert.ok(ended?.endedAt, 'the cockpit knows the case ended');

    await alice.goto(`${devShell}/workflows/${ended.id}`);
    await alice.getByTestId('overdraft-number').waitFor();
    assert.equal(await alice.getByTestId('overdraft-number').textContent(), number);
    assert.equal(await alice.getByTestId('overdraft-customer').textContent(), 'John Signing');
    assert.equal(await alice.getByTestId('overdraft-credit-score').textContent(), '680');
    assert.match(await alice.getByTestId('overdraft-granted-limit').textContent(), /700/);
    await alice.getByTestId('overdraft-ended-at').waitFor();
    assert.equal(await alice.getByTestId('overdraft-status').textContent(), 'Limit set');
    await alice.getByTestId('overdraft-no-actions').waitFor();
    await alice.close();

    const grace = await openAs('grace');
    const refused = await grace.request.get(`${devShell}/wm/loan-approval/api/overdraft-requests/${number}`);
    assert.equal(refused.status(), 403);
    await grace.close();
  });
});

describe('the form of the task "Assess risk" in the dev shell', () => {
  it('AC-19 shows the loan request, refuses a High loan without collateral, and completes with it', async () => {
    const { number, taskId, bob } = await loanWithRiskToAssess();
    assert.equal((await caseOf(number)).details.status.en, 'Risk assessment');

    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('assess-risk').waitFor();
    assert.equal(await bob.getByTestId('loan-request').textContent(), number);
    assert.equal(await bob.getByTestId('customer-name').textContent(), 'Mark Medium');
    assert.equal(await bob.getByTestId('amount').textContent(), '25,000.00 EUR');
    assert.equal(await bob.getByTestId('score').textContent(), '520');
    assert.equal(await bob.getByTestId('risk-class').textContent(), 'High');
    assert.equal(await bob.getByTestId('document').count(), 3);
    assert.deepEqual(await bob.getByTestId('document-result').allTextContents(), ['Accepted', 'Accepted', 'Accepted']);
    await bob.getByTestId('collateral-required').waitFor();

    const refused = await bob.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/assess-risk/${taskId}`, { data: { recommendation: 'APPROVE', comment: 'Stable income' } });
    assert.equal(refused.status(), 400);
    assert.deepEqual((await refused.json()).problems, [{ field: 'collateral', code: 'MISSING' }]);

    await bob.getByTestId('recommendation-approve').check();
    await bob.getByTestId('comment').fill('Stable income');
    assert.equal(await bob.getByTestId('complete').isDisabled(), true, 'collateral is needed for High');
    await bob.getByTestId('collateral').fill('A mortgage on the flat');
    await bob.getByTestId('save').click();
    await bob.getByTestId('saved').waitFor();
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('comment').waitFor();
    assert.equal(await bob.getByTestId('comment').inputValue(), 'Stable income', 'the draft is back');
    await bob.getByTestId('complete').click();

    await bob.getByTestId('completed').waitFor();
    await bob.locator('.v-snackbar', { hasText: 'The risk assessment is recorded' }).waitFor();
    await awaitStatus(bob, number, 'Waiting for approval');
    await bob.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const { taskId, bob } = await loanWithRiskToAssess();
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('assess-risk').waitFor();
    await bob.locator('.dev-shell-language').click();
    await bob.getByRole('option', { name: 'Deutsch' }).click();

    await bob.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await bob.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await bob.getByTestId('term').textContent(), '60 Monate');
    assert.equal(await bob.getByTestId('risk-class').textContent(), 'Hoch');
    assert.equal(await bob.getByTestId('save').textContent(), 'Speichern');
    await bob.close();
  });

  it('11.2 only the risk team: an advisor gets the note and no loan data', async () => {
    const { taskId, bob } = await loanWithRiskToAssess();
    await bob.close();
    const alice = await openAs('alice');
    await alice.goto(`${devShell}/tasks/${taskId}`);
    await alice.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await alice.getByTestId('problem-notAllowed').textContent(), 'Only the risk team works on this task.');
    assert.equal(await alice.getByTestId('customer-name').count(), 0);
    await alice.close();
  });
});

/**
 * Brings the loan request of Mark Medium to the task "Approve loan": carol, who is in the risk team
 * and among the approvers, assesses the risk. Her page is returned.
 */
async function loanWithApprovalToDecide() {
  const { number, taskId, bob } = await loanWithRiskToAssess();
  await bob.close();
  const carol = await openAs('carol');
  const assessed = await carol.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/assess-risk/${taskId}`, {
    data: { recommendation: 'APPROVE', collateral: 'A mortgage on the flat', comment: 'Stable income' },
  });
  assert.equal(assessed.status(), 204);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const answer = await carol.request.get(`${devShell}/wm/loan-approval/api/loan-requests/${number}/approve-loan`);
    if (answer.ok()) return { number, taskId: (await answer.json()).taskId, carol };
    await carol.waitForTimeout(500);
  }
  throw new Error(`the loan request ${number} has no open task "Approve loan"`);
}

describe('the form of the task "Approve loan" in the dev shell', () => {
  it('AC-22 carol assessed the risk: the form is read only without buttons, and the application refuses her; dave approves', async () => {
    const { number, taskId, carol } = await loanWithApprovalToDecide();
    assert.equal((await caseOf(number)).details.status.en, 'Waiting for approval');

    await carol.goto(`${devShell}/tasks/${taskId}`);
    await carol.getByTestId('approve-loan').waitFor();
    await carol.getByTestId('four-eyes').waitFor();
    assert.equal(await carol.getByTestId('customer-name').textContent(), 'Mark Medium');
    assert.equal(await carol.getByTestId('assessed-by').textContent(), 'carol');
    assert.equal(await carol.getByTestId('recommendation').textContent(), 'Approve');
    assert.equal(await carol.getByTestId('collateral').textContent(), 'A mortgage on the flat');
    assert.equal(await carol.getByTestId('assessment-comment').textContent(), 'Stable income');
    assert.equal(await carol.getByTestId('complete').count(), 0);
    const refused = await carol.request.post(`${devShell}/wm/loan-approval/api/loan-requests/${number}/approve-loan/${taskId}`, { data: { decision: 'APPROVE' } });
    assert.equal(refused.status(), 403);
    await carol.close();

    const dave = await openAs('dave');
    await dave.goto(`${devShell}/tasks/${taskId}`);
    await dave.getByTestId('approve-loan').waitFor();
    await dave.getByTestId('complete').waitFor();
    assert.equal(await dave.getByTestId('four-eyes').count(), 0);
    assert.equal(await dave.getByTestId('complete').isDisabled(), true, 'a decision is needed');
    await dave.getByTestId('decision-approve').check();
    await dave.getByTestId('complete').click();
    await dave.getByTestId('completed').waitFor();
    await dave.locator('.v-snackbar', { hasText: 'The decision is recorded' }).waitFor();
    await awaitStatus(dave, number, 'Waiting for interest rates');
    await dave.close();
  });

  it('AC-24 dave rejects with a reason: the case ends as Rejected', async () => {
    const { number, taskId, carol } = await loanWithApprovalToDecide();
    await carol.close();
    const dave = await openAs('dave');
    await dave.goto(`${devShell}/tasks/${taskId}`);
    await dave.getByTestId('decision-reject').waitFor();
    await dave.getByTestId('decision-reject').check();
    assert.equal(await dave.getByTestId('complete').isDisabled(), true, 'a rejection needs a reason');
    await dave.getByTestId('reason').fill('Too risky');
    await dave.getByTestId('save').click();
    await dave.getByTestId('saved').waitFor();
    await dave.goto(`${devShell}/tasks/${taskId}`);
    await dave.getByTestId('reason').waitFor();
    assert.equal(await dave.getByTestId('reason').inputValue(), 'Too risky', 'the draft is back');
    await dave.getByTestId('complete').click();
    await dave.getByTestId('completed').waitFor();

    await awaitStatus(dave, number, 'Rejected');
    assert.ok((await caseOf(number)).endedAt, 'the case ended');
    await dave.close();
  });

  it('shows the form in German when the user chooses German', async () => {
    const { taskId, carol } = await loanWithApprovalToDecide();
    await carol.close();
    const dave = await openAs('dave');
    await dave.goto(`${devShell}/tasks/${taskId}`);
    await dave.getByTestId('approve-loan').waitFor();
    await dave.locator('.dev-shell-language').click();
    await dave.getByRole('option', { name: 'Deutsch' }).click();

    await dave.getByTestId('complete').getByText('Abschließen').waitFor();
    assert.equal(await dave.getByTestId('amount').textContent(), '25.000,00 EUR');
    assert.equal(await dave.getByTestId('recommendation').textContent(), 'Genehmigen');
    assert.equal(await dave.getByTestId('save').textContent(), 'Speichern');
    await dave.close();
  });

  it('11.2 only the approvers: a member of the risk team who is no approver gets the note and no loan data', async () => {
    const { taskId, carol } = await loanWithApprovalToDecide();
    await carol.close();
    const bob = await openAs('bob');
    await bob.goto(`${devShell}/tasks/${taskId}`);
    await bob.getByTestId('problem-notAllowed').waitFor();
    assert.equal(await bob.getByTestId('customer-name').count(), 0);
    await bob.close();
  });
});

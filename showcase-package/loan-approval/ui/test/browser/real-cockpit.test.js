// The module in the real Business Cockpit, in Chromium: the application serves the parts of the
// module, the cockpit loads them and shows them. Nothing is mocked and no dev shell takes the
// place of the cockpit: the cockpit is the one of business-cockpit-backend with its user
// interface, Keycloak and MongoDB, the application is the jar of `mvn verify`, and core banking is
// the simulator.
//
// The test uses a cockpit which answers on http://localhost:8080. Otherwise it starts the stack
// (docker compose of the cockpit's backend, the cockpit with its profile local, the nginx image
// `business-cockpit-ui` on port 8081) and stops what it started when it ends. Run `mvn verify`
// first, it builds the two jars, and build the image once as the README of the cockpit says.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';

const projectDir = resolve(import.meta.dirname, '..', '..');
const root = resolve(projectDir, '..', '..');
const backend = resolve(root, '..', 'business-cockpit-backend');
const simulatorJar = join(root, 'simulator', 'application', 'target', 'simulator-application-0.1.0-SNAPSHOT-runnable.jar');
const applicationJar = join(root, 'application', 'target', 'showcase-application.jar');
const COCKPIT = 'http://localhost:8080';
const UI_CONTAINER = 'loan-approval-test-cockpit-ui';
const logs = mkdtempSync(join(tmpdir(), 'real-cockpit-test-'));

const started = [];
let startedStack = false;
let startedUi = false;
let browser;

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
  if (startedUi) spawnSync('docker', ['stop', UI_CONTAINER], { stdio: 'ignore' });
  if (startedStack) spawnSync('docker', ['compose', 'down'], { cwd: backend, stdio: 'ignore' });
};
process.on('exit', stopAll);

async function answers(url) {
  try {
    return (await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(3000) })).status < 500;
  } catch {
    return false;
  }
}

async function waitFor(name, url, seconds) {
  const giveUpAt = Date.now() + seconds * 1000;
  while (Date.now() < giveUpAt) {
    if (await answers(url)) return;
    await new Promise((later) => setTimeout(later, 1000));
  }
  const log = existsSync(join(logs, `${name}.log`)) ? readFileSync(join(logs, `${name}.log`), 'utf8').split('\n').slice(-30).join('\n') : '';
  throw new Error(`${name} does not answer at ${url} within ${seconds} seconds. The end of its log:\n${log}`);
}

async function ensureCockpit() {
  if (!(await answers(`${COCKPIT}/oauth2/authorization/keycloak`))) {
    if (!(await answers('http://localhost:8180/realms/business-cockpit/.well-known/openid-configuration'))) {
      startedStack = true;
      const up = spawnSync('docker', ['compose', 'up', '-d', '--wait'], { cwd: backend, stdio: 'ignore' });
      assert.equal(up.status, 0, 'docker compose up of the cockpit stack');
    }
    start('cockpit', 'mvn', ['-o', '-B', '-ntp', 'spring-boot:run', '-pl', 'application', '-Dspring-boot.run.profiles=local'], { cwd: backend });
    await waitFor('cockpit', `${COCKPIT}/oauth2/authorization/keycloak`, 240);
  }
  if (!(await answers('http://localhost:8081/'))) {
    const run = spawnSync('docker', ['run', '-d', '--rm', '--name', UI_CONTAINER, '-p', '8081:80', 'business-cockpit-ui'], { stdio: 'pipe' });
    assert.equal(run.status, 0, `the nginx image business-cockpit-ui starts: ${run.stderr}`);
    startedUi = true;
    await waitFor('cockpit-ui', 'http://localhost:8081/', 30);
  }
}

before(async () => {
  for (const jar of [simulatorJar, applicationJar]) {
    if (!existsSync(jar)) throw new Error(`${jar} is missing. Run \`mvn verify\` in the root of the project before these tests.`);
  }
  await ensureCockpit();
  const [simulatorPort, applicationPort] = [await freePort(), await freePort()];
  const simulator = `http://127.0.0.1:${simulatorPort}`;
  start('simulator', 'java', ['-jar', simulatorJar, `--server.port=${simulatorPort}`]);
  await waitFor('simulator', `${simulator}/simulator/test-api/status`, 90);
  start('application', 'java', [
    '-jar', applicationJar,
    `--server.port=${applicationPort}`,
    `--core-banking.client.base-url=${simulator}/core-banking`,
    `--credit-agency.client.base-url=${simulator}/credit-agency`,
    `--credit-agency.callback-url=http://127.0.0.1:${applicationPort}/callbacks/credit-agency/`,
    `--e-signature.client.base-url=${simulator}/e-signature`,
    // The simulated e-signature service calls this application back when the customer signs.
    `--e-signature.callback-url=http://127.0.0.1:${applicationPort}/callbacks/e-signature/`,
    `--correspondence.client.base-url=${simulator}/correspondence`,
    // The withdrawal period and the payout run in seconds, so a case reaches its end within a test.
    '--loan-approval.withdrawal-period=PT2S',
    '--loan-approval.large-loan-withdrawal-period=PT6S',
    '--loan-approval.payout-run-cron=*/2 * * * * *',
    `--vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-approval`,
    `--vanillabp.workflow-modules.loan-maintenance.cockpit.workflow-module-uri=http://127.0.0.1:${applicationPort}/loan-maintenance`,
  ]);
  await waitFor('application', `http://127.0.0.1:${applicationPort}/loan-approval/api/status`, 180);
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  stopAll();
  rmSync(logs, { recursive: true, force: true });
});

/** The login at Keycloak, as a person does it: the password of every local user equals the name. */
async function logInAs(user) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(COCKPIT);
  await page.locator('#username').fill(user);
  await page.locator('#password').fill(user);
  await page.locator('#kc-login').click();
  await page.waitForURL(`${COCKPIT}/**`);
  return page;
}

/**
 * Waits until the cockpit draws the button of the module. The module registers when the application
 * starts, and the cockpit asks for the header when the page loads, so a page loaded too early
 * is loaded again.
 */
async function waitForTheButton(page) {
  const button = page.getByTestId('request-loan');
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      await button.waitFor({ timeout: 5000 });
      return button;
    } catch {
      await page.goto(`${COCKPIT}/tasks`);
    }
  }
  throw new Error('the cockpit does not show the button "Request a loan"');
}

/** Fills in and sends the start form of the button in the header, as an advisor does. */
async function requestLoanWithTheForm(page, amount) {
  await (await waitForTheButton(page)).click();
  await page.getByTestId('start-form').waitFor();
  await page.getByTestId('customer-number').fill('C-100001');
  await page.getByTestId('amount').fill(String(amount));
  await page.getByTestId('term-months').fill('60');
  await page.getByTestId('purpose').fill('A new kitchen');
  await page.getByTestId('document-type').first().selectOption({ label: 'Proof of income' });
  await page.getByTestId('archive-reference').first().fill('ARC-1001');
  await page.getByTestId('customer-name').waitFor();
  await page.getByTestId('request').click();
  await page.getByTestId('start-form').waitFor({ state: 'detached' });
}

describe('the real cockpit loads the parts of loan-approval from the application', () => {
  it('AC-07 shows alice, an advisor, the button "Request a loan", and shows john none', async () => {
    const alice = await logInAs('alice');
    const button = await waitForTheButton(alice);
    assert.equal(await button.textContent(), 'Request a loan');
    await alice.close();

    const john = await logInAs('john');
    await john.waitForTimeout(5000);
    assert.equal(await john.getByTestId('request-loan').count(), 0);
    await john.close();
  });

  it('AC-01 alice requests a loan and finds the task "Call customer" with its form in the cockpit', async () => {
    // The cockpit keeps the tasks of earlier runs, so this run asks for an amount of its own and
    // finds its task by the title.
    const amount = 10_000 + Math.floor(Math.random() * 200_000);
    const title = `Call Jane Roe about ${amount.toLocaleString('en-US')}.00 EUR`;
    const page = await logInAs('alice');
    await requestLoanWithTheForm(page, amount);

    await page.goto(`${COCKPIT}/tasks`);
    const task = page.getByRole('link', { name: title });
    await task.waitFor({ timeout: 60_000 });
    // The row shows the columns of the module: customer, amount, advisor, promised answer date.
    const row = page.getByRole('row').filter({ has: task });
    for (const text of ['Jane Roe', `${amount.toLocaleString('en-US')}.00 EUR`, 'alice']) {
      assert.ok((await row.textContent()).includes(text), `the row shows ${text}`);
    }
    await page.goto(`${COCKPIT}${await task.getAttribute('href')}`);

    await page.getByTestId('call-customer').waitFor({ timeout: 30_000 });
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    assert.equal(await page.getByTestId('amount').textContent(), `${amount.toLocaleString('en-US')}.00 EUR`);
    await page.getByTestId('credit-check-consent').check();
    await page.getByTestId('customer-confirmed').click();
    await page.getByTestId('completed').waitFor();
    await page.close();
  });

  it('AC-06 lea finds the case, the cockpit shows its page, and lea hands the case to erin', async () => {
    const amount = 10_000 + Math.floor(Math.random() * 200_000);
    const alice = await logInAs('alice');
    await requestLoanWithTheForm(alice, amount);
    await alice.close();

    const lea = await logInAs('lea');
    await lea.goto(`${COCKPIT}/workflows`);
    const found = lea.getByRole('link', { name: new RegExp(`Jane Roe, ${amount.toLocaleString('en-US')}\\.00 EUR`) });
    await found.waitFor({ timeout: 60_000 });
    await lea.goto(`${COCKPIT}${await found.getAttribute('href')}`);

    await lea.getByTestId('case-customer').waitFor({ timeout: 30_000 });
    assert.equal(await lea.getByTestId('case-customer').textContent(), 'Jane Roe');
    assert.equal(await lea.getByTestId('case-advisor').textContent(), 'alice');
    await lea.getByTestId('change-advisor').click();
    await lea.getByTestId('new-advisor').fill('erin');
    await lea.getByTestId('change-advisor-submit').click();
    await lea.getByTestId('case-advisor').and(lea.getByText('erin')).waitFor({ timeout: 30_000 });
    await lea.close();
  });
});

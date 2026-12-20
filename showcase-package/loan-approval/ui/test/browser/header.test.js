// The browser tests of the button and the form "Request a loan": the host of the module kit loads
// the built micro-frontends in Chromium, the way a cockpit loads them. Once as a cockpit with a
// header, which asks the entry Header of every module the user may see, and once as a cockpit with
// the minimum only, which does not know the entry.
//
// The module API is answered in the browser, at the level of the network, so the button and the
// form run unchanged. What the module does with a request is proven by the Java tests of the
// module, and by dev-shell.test.js, which runs the form against the application.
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
const hostBundle = join(projectDir, 'build', 'test-host.js');

/**
 * The cockpit asks the entry Header with the user who is logged in, with the groups the cockpit
 * answers for that user. Alice is an advisor, Lea a team lead, John has no group.
 */
const alice = { id: 'alice', groups: [{ id: 'ADVISORS' }] };
const lea = { id: 'lea', groups: [{ id: 'TEAM_LEADS' }] };
const john = { id: 'john', groups: [] };

/** The id of the build, which the last `npm run build` wrote into src/bc-build.js. Every name carries it. */
const { BUILD_ID } = await import(pathToFileURL(join(projectDir, 'src', 'bc-build.js')).href);

const BUTTON = `loan-approval-${BUILD_ID}-request-loan-button`;
const FORM = `loan-approval-${BUILD_ID}-request-loan-form`;
const OVERDRAFT_BUTTON = `loan-approval-${BUILD_ID}-request-overdraft-button`;
const OVERDRAFT_FORM = `loan-approval-${BUILD_ID}-request-overdraft-form`;

let server;
let browser;

before(async () => {
  if (!existsSync(join(microFrontends, 'bc-manifest.json'))) {
    throw new Error('dist/micro-frontends/bc-manifest.json is missing. Run `npm run build` before these tests.');
  }
  await build({ entryPoints: [join(import.meta.dirname, 'page.js')], bundle: true, format: 'esm', outfile: hostBundle, logLevel: 'warning' });
  server = await startServer({
    files: { '/': join(import.meta.dirname, 'index.html'), '/host.js': hostBundle },
    folders: {
      '/wm/loan-approval/': microFrontends,
      // A second workflow module, not a build of this one. It stands for any other module of the
      // cockpit, so its manifest is written by hand: one entry of its own and no Header.
      '/wm/module-without-header/': join(import.meta.dirname, 'module-without-header'),
    },
  });
  browser = await chromium.launch(process.env.BC_CHROMIUM_PATH ? { executablePath: process.env.BC_CHROMIUM_PATH } : {});
});

after(async () => {
  await browser?.close();
  await server?.close();
});

/**
 * Answers the module API in the browser. The customers C-100001 (Jane Roe) is known, every other
 * number is not. POST /api/loan-requests answers `status`, 201 with a new number by default, and
 * keeps every body it got. A 400 names the fields in `problems`.
 */
async function mockApi(page, { status = 201, problems = [] } = {}) {
  const received = [];
  const overdrafts = [];
  // Not enumerable: the tests of the loan request compare `received` with an array.
  Object.defineProperty(received, 'overdrafts', { value: overdrafts });
  await page.route('**/wm/loan-approval/api/customers/*', async (route) => {
    const number = new URL(route.request().url()).pathname.split('/').pop();
    if (number === 'C-100001') return route.fulfill({ status: 200, json: { customerNumber: number, name: 'Jane Roe', currentAccounts: ['AT611904300234573201'] } });
    if (number === 'C-100009') return route.fulfill({ status: 200, json: { customerNumber: number, name: 'Two Accounts', currentAccounts: ['AT611904300234573291', 'AT611904300234573292'] } });
    return route.fulfill({ status: 404 });
  });
  await page.route('**/wm/loan-approval/api/overdraft-requests', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fulfill({ status: 405 });
    overdrafts.push(request.postDataJSON());
    if (status === 400) return route.fulfill({ status, json: { problems } });
    if (status !== 201) return route.fulfill({ status });
    return route.fulfill({ status: 201, json: { overdraftRequestNumber: `OD-2026-00000${overdrafts.length}` } });
  });
  await page.route('**/wm/loan-approval/api/loan-requests', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fulfill({ status: 405 });
    received.push(request.postDataJSON());
    if (status === 400) return route.fulfill({ status, json: { problems } });
    if (status !== 201) return route.fulfill({ status });
    return route.fulfill({ status: 201, json: { loanRequestNumber: `LR-2026-00000${received.length}` } });
  });
  return received;
}

async function openPage(query, api) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const received = await mockApi(page, api);
  await page.goto(`${server.url}/${query}`);
  await page.waitForFunction(() => window.bcTest !== undefined);
  return { page, pageErrors, received };
}

const showHeader = (page) => page.evaluate(() => window.bcTest.showHeader());

/** The paths below /wm/ the page has loaded so far. */
const loadedFiles = (page) => page.evaluate(() => performance.getEntriesByType('resource')
  .map(({ name }) => new URL(name).pathname)
  .filter((path) => path.startsWith('/wm/')));

const manifest = () => JSON.parse(readFileSync(join(microFrontends, 'bc-manifest.json'), 'utf8'));

/** Opens the start form with the button in the header, and waits for the dialog. */
async function openStartForm(page) {
  await page.getByTestId('request-loan').click();
  await page.getByTestId('start-form').waitFor();
}

/** Types the values of a correct loan request, and lets the changes of the test overwrite them. */
async function fillIn(page, changes = {}) {
  const values = { customerNumber: 'C-100001', amount: '25000', termMonths: '60', purpose: 'A new kitchen', documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-1001', ...changes };
  await page.getByTestId('customer-number').fill(values.customerNumber);
  await page.getByTestId('amount').fill(values.amount);
  await page.getByTestId('term-months').fill(values.termMonths);
  await page.getByTestId('purpose').fill(values.purpose);
  await page.getByTestId('document-type').first().selectOption(values.documentType);
  await page.getByTestId('archive-reference').first().fill(values.archiveReference);
}

const dialogs = (page) => page.locator('dialog[data-bc-dialog]');

describe('the data entry Header', () => {
  it('names the buttons of the two start forms for an advisor, and for nobody else', async () => {
    const { page } = await openPage('?header');
    const answers = await page.evaluate(async (users) => [
      await window.bcTest.host.ask('loan-approval', 'Header', users.alice),
      await window.bcTest.host.ask('loan-approval', 'Header', users.lea),
      await window.bcTest.host.ask('loan-approval', 'Header', users.john),
      await window.bcTest.host.ask('loan-approval', 'Header', undefined),
    ], { alice, lea, john });
    assert.deepEqual(answers, [
      [{ entry: 'StartForm', element: BUTTON }, { entry: 'OverdraftForm', element: OVERDRAFT_BUTTON }],
      undefined,
      undefined,
      undefined,
    ]);
    await page.close();
  });

  it('asking it loads neither the start form nor Vue', async () => {
    const { page } = await openPage('?header');
    await page.evaluate((user) => window.bcTest.host.ask('loan-approval', 'Header', user), alice);
    const loaded = await loadedFiles(page);
    assert.ok(loaded.includes(`/wm/loan-approval/${manifest().entries.Header}`), loaded.join(', '));
    assert.ok(!loaded.some((path) => /\/(StartForm|OverdraftForm)-/.test(path)), loaded.join(', '));
    for (const path of loaded.filter((loadedPath) => loadedPath.endsWith('.js'))) {
      const source = readFileSync(join(microFrontends, path.slice('/wm/loan-approval/'.length)), 'utf8');
      assert.deepEqual(findFrameworkCode(source), [], path);
    }
    await page.close();
  });
});

describe('a cockpit with a header', () => {
  it('shows the button "Request a loan" in a shadow root of its own', async () => {
    const { page, pageErrors } = await openPage('?header');
    assert.deepEqual(await showHeader(page), [
      { moduleId: 'loan-approval', element: BUTTON },
      { moduleId: 'loan-approval', element: OVERDRAFT_BUTTON },
    ]);
    const button = page.getByTestId('request-loan');
    assert.equal(await button.textContent(), 'Request a loan');
    assert.equal(await page.locator(`#header ${BUTTON}`).evaluate((element) => element.shadowRoot?.mode), 'open');
    // The page makes every button green. The button of the module keeps its own look.
    assert.notEqual(await button.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(0, 128, 0)');
    assert.equal(await button.evaluate((element) => getComputedStyle(element).whiteSpace), 'nowrap');
    // The styles of the module stay in its shadow roots: the page keeps its one <style> element.
    assert.equal(await page.evaluate(() => document.querySelectorAll('style').length), 1);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('opens the start form in a dialog, and "Request" creates a loan request through the module', async () => {
    const { page, pageErrors, received } = await openPage('?header');
    await showHeader(page);
    await openStartForm(page);
    assert.equal(await dialogs(page).count(), 1);
    assert.equal(await dialogs(page).getAttribute('data-bc-dialog'), FORM);
    assert.equal(await page.getByTestId('request-loan').isDisabled(), true);

    await fillIn(page, { customerNumber: ' C-100001 ' });
    assert.equal(await page.getByTestId('customer-name').textContent(), 'Jane Roe');
    await page.getByTestId('add-document').click();
    await page.getByTestId('document-type').nth(1).selectOption('IDENTITY_DOCUMENT');
    await page.getByTestId('archive-reference').nth(1).fill(' ARC-1002 ');
    await page.getByTestId('request').click();

    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received, [{
      requestedBy: 'alice',
      customerNumber: 'C-100001',
      amount: 25000,
      termMonths: 60,
      purpose: 'A new kitchen',
      documents: [
        { documentType: 'PROOF_OF_INCOME', archiveReference: 'ARC-1001' },
        { documentType: 'IDENTITY_DOCUMENT', archiveReference: 'ARC-1002' },
      ],
    }]);
    await page.waitForFunction(() => window.bcTest.notifications.length > 0);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The loan request was created. Its number is LR-2026-000001', sticky: false },
    ]);
    assert.equal(await page.getByTestId('request-loan').isEnabled(), true);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('"Cancel" closes the dialog and sends nothing', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openStartForm(page);
    await fillIn(page);
    await page.getByTestId('cancel').click();
    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received, []);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), []);
    assert.equal(await page.getByTestId('request-loan').isEnabled(), true);
    await page.close();
  });

  const wrongValues = [
    ['an amount of 999.99', { amount: '999.99' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
    ['an amount of 250,000.01', { amount: '250000.01' }, 'amount', 'The amount is between 1,000.00 and 250,000.00 EUR.'],
    ['no amount', { amount: '' }, 'amount', 'This field is required.'],
    ['a term of 11 months', { termMonths: '11' }, 'termMonths', 'The term is between 12 and 120 months.'],
    ['a term of 121 months', { termMonths: '121' }, 'termMonths', 'The term is between 12 and 120 months.'],
    ['a customer number in the wrong format', { customerNumber: '100001' }, 'customerNumber', 'The customer number is C- and 6 digits.'],
    ['no purpose', { purpose: ' ' }, 'purpose', 'This field is required.'],
    ['a purpose of 201 characters', { purpose: 'x'.repeat(201) }, 'purpose', 'The text is too long.'],
    ['a document without a reference', { archiveReference: ' ' }, 'documents', 'Every row needs a document type and a reference.'],
  ];
  for (const [description, changes, field, message] of wrongValues) {
    it(`AC-02 ${description} sends nothing and the form says what is wrong`, async () => {
      const { page, received } = await openPage('?header');
      await showHeader(page);
      await openStartForm(page);
      await fillIn(page, changes);
      await page.getByTestId('request').click();
      assert.equal(await page.getByTestId(`problem-${field}`).textContent(), message);
      assert.deepEqual(received, []);
      assert.equal(await dialogs(page).count(), 1);
      await page.close();
    });
  }

  it('AC-02 a customer number nobody knows sends nothing and says that there is no such customer', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openStartForm(page);
    await fillIn(page, { customerNumber: 'C-999999' });
    await page.getByTestId('problem-customerNumber').waitFor();
    assert.equal(await page.getByTestId('problem-customerNumber').textContent(), 'There is no customer with this number.');
    assert.equal(await page.getByTestId('customer-name').count(), 0);
    await page.getByTestId('request').click();
    assert.deepEqual(received, []);
    assert.equal(await dialogs(page).count(), 1);
    await page.close();
  });

  it('AC-02 the form without any document says that one is needed', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openStartForm(page);
    await fillIn(page);
    await page.getByTestId('remove-document').click();
    await page.getByTestId('request').click();
    assert.equal(await page.getByTestId('problem-documents').textContent(), 'Add at least one document.');
    assert.deepEqual(received, []);
    await page.close();
  });

  it('AC-02 marks every wrong field at once', async () => {
    const { page } = await openPage('?header');
    await showHeader(page);
    await openStartForm(page);
    await page.getByTestId('request').click();
    for (const field of ['customerNumber', 'amount', 'termMonths', 'purpose', 'documents']) {
      assert.equal(await page.getByTestId(`problem-${field}`).count(), 1, field);
    }
    await page.close();
  });

  it('shows the fields the module names when it refuses, and keeps the dialog open', async () => {
    const { page, received } = await openPage('?header', { status: 400, problems: [{ field: 'customerNumber', code: 'UNKNOWN' }] });
    await showHeader(page);
    await openStartForm(page);
    await fillIn(page);
    await page.getByTestId('request').click();
    await page.getByTestId('form-refused').waitFor();
    assert.equal(await page.getByTestId('problem-customerNumber').textContent(), 'There is no customer with this number.');
    assert.equal(received.length, 1);
    assert.equal(await dialogs(page).count(), 1);
    assert.equal(await page.getByTestId('request').isEnabled(), true);
    await page.close();
  });

  it('keeps the dialog open when the module does not answer', async () => {
    const { page, received } = await openPage('?header', { status: 503 });
    await showHeader(page);
    await openStartForm(page);
    await fillIn(page);
    await page.getByTestId('request').click();
    await page.getByTestId('form-failed').waitFor();
    assert.equal(await page.getByTestId('form-failed').textContent(), 'The loan service did not answer. Please try again.');
    assert.equal(received.length, 1);
    assert.equal(await dialogs(page).count(), 1);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), []);
    await page.close();
  });

  it('speaks the language of the user', async () => {
    const { page } = await openPage('?header&language=de');
    await showHeader(page);
    assert.equal(await page.getByTestId('request-loan').textContent(), 'Kredit beantragen');
    await openStartForm(page);
    assert.equal(await page.getByTestId('cancel').textContent(), 'Abbrechen');
    await page.getByTestId('amount').fill('999,99');
    await page.getByTestId('request').click();
    assert.equal(await page.getByTestId('problem-amount').textContent(), 'Der Betrag liegt zwischen 1.000,00 und 250.000,00 EUR.');
    await page.close();
  });
});

describe('the button and the form "Request an overdraft"', () => {
  const openOverdraftForm = async (page) => {
    await page.getByTestId('request-overdraft').click();
    await page.getByTestId('overdraft-form').waitFor();
  };

  it('AC-40 shows the button next to the other one, opens the form in a dialog and creates an overdraft request through the module', async () => {
    const { page, pageErrors, received } = await openPage('?header');
    await showHeader(page);
    assert.equal(await page.getByTestId('request-overdraft').textContent(), 'Request an overdraft');
    await openOverdraftForm(page);
    assert.equal(await dialogs(page).getAttribute('data-bc-dialog'), OVERDRAFT_FORM);
    assert.equal(await page.getByTestId('overdraft-current-account').isDisabled(), true, 'no account before the customer is found');

    await page.getByTestId('overdraft-customer-number').fill('C-100001');
    assert.equal(await page.getByTestId('overdraft-customer-name').textContent(), 'Jane Roe');
    await page.getByTestId('overdraft-requested-limit').fill('1500');
    await page.getByTestId('overdraft-request').click();

    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received.overdrafts, [{
      requestedBy: 'alice',
      customerNumber: 'C-100001',
      currentAccount: 'AT611904300234573201',
      requestedLimit: 1500,
    }]);
    await page.waitForFunction(() => window.bcTest.notifications.length > 0);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), [
      { moduleId: 'loan-approval', level: 'success', text: 'The overdraft request was created. Its number is OD-2026-000001', sticky: false },
    ]);
    assert.deepEqual(received, [], 'no loan request was sent');
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-40 offers every current account of a customer with several, and the advisor chooses one', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openOverdraftForm(page);
    await page.getByTestId('overdraft-customer-number').fill('C-100009');
    await page.getByTestId('overdraft-customer-name').waitFor();
    const options = await page.getByTestId('overdraft-current-account').locator('option:not([disabled])').allTextContents();
    assert.deepEqual(options, ['AT611904300234573291', 'AT611904300234573292']);
    await page.getByTestId('overdraft-requested-limit').fill('500');
    await page.getByTestId('overdraft-request').click();
    assert.equal(await page.getByTestId('problem-overdraft-currentAccount').textContent(), 'This field is required.');
    await page.getByTestId('overdraft-current-account').selectOption('AT611904300234573292');
    await page.getByTestId('overdraft-request').click();
    await dialogs(page).waitFor({ state: 'detached' });
    assert.equal(received.overdrafts[0].currentAccount, 'AT611904300234573292');
    await page.close();
  });

  const wrongValues = [
    ['a limit of 400', { requestedLimit: '400' }, 'requestedLimit', 'The limit is between 500 and 10,000 EUR.'],
    ['a limit of 10,100', { requestedLimit: '10100' }, 'requestedLimit', 'The limit is between 500 and 10,000 EUR.'],
    ['a limit of 650', { requestedLimit: '650' }, 'requestedLimit', 'The limit goes in steps of 100 EUR.'],
    ['no limit', { requestedLimit: '' }, 'requestedLimit', 'This field is required.'],
    ['a customer number in the wrong format', { customerNumber: '100001' }, 'customerNumber', 'The customer number is C- and 6 digits.'],
  ];
  for (const [description, changes, field, message] of wrongValues) {
    it(`AC-40 ${description} sends nothing and the form says what is wrong`, async () => {
      const { page, received } = await openPage('?header');
      await showHeader(page);
      await openOverdraftForm(page);
      const values = { customerNumber: 'C-100001', requestedLimit: '1500', ...changes };
      await page.getByTestId('overdraft-customer-number').fill(values.customerNumber);
      await page.getByTestId('overdraft-requested-limit').fill(values.requestedLimit);
      await page.getByTestId('overdraft-request').click();
      assert.equal(await page.getByTestId(`problem-overdraft-${field}`).textContent(), message);
      assert.deepEqual(received.overdrafts, []);
      assert.equal(await dialogs(page).count(), 1);
      await page.close();
    });
  }

  it('AC-40 a customer number nobody knows says that there is no such customer', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openOverdraftForm(page);
    await page.getByTestId('overdraft-customer-number').fill('C-999999');
    await page.getByTestId('problem-overdraft-customerNumber').waitFor();
    assert.equal(await page.getByTestId('problem-overdraft-customerNumber').textContent(), 'There is no customer with this number.');
    await page.getByTestId('overdraft-requested-limit').fill('1500');
    await page.getByTestId('overdraft-request').click();
    assert.deepEqual(received.overdrafts, []);
    await page.close();
  });

  it('shows the fields the module names when it refuses, and keeps the dialog open', async () => {
    const { page, received } = await openPage('?header', { status: 400, problems: [{ field: 'currentAccount', code: 'NOT_OF_THE_CUSTOMER' }] });
    await showHeader(page);
    await openOverdraftForm(page);
    await page.getByTestId('overdraft-customer-number').fill('C-100001');
    await page.getByTestId('overdraft-requested-limit').fill('1500');
    await page.getByTestId('overdraft-request').click();
    await page.getByTestId('overdraft-form-refused').waitFor();
    assert.equal(await page.getByTestId('problem-overdraft-currentAccount').textContent(), 'This is not a current account of the customer.');
    assert.equal(received.overdrafts.length, 1);
    assert.equal(await dialogs(page).count(), 1);
    await page.close();
  });

  it('"Cancel" closes the dialog and sends nothing', async () => {
    const { page, received } = await openPage('?header');
    await showHeader(page);
    await openOverdraftForm(page);
    await page.getByTestId('overdraft-customer-number').fill('C-100001');
    await page.getByTestId('overdraft-cancel').click();
    await dialogs(page).waitFor({ state: 'detached' });
    assert.deepEqual(received.overdrafts, []);
    assert.deepEqual(await page.evaluate(() => window.bcTest.notifications), []);
    await page.close();
  });

  it('speaks the language of the user', async () => {
    const { page } = await openPage('?header&language=de');
    await showHeader(page);
    assert.equal(await page.getByTestId('request-overdraft').textContent(), 'Überziehungsrahmen beantragen');
    await openOverdraftForm(page);
    assert.equal(await page.getByTestId('overdraft-cancel').textContent(), 'Abbrechen');
    await page.getByTestId('overdraft-requested-limit').fill('650');
    await page.getByTestId('overdraft-request').click();
    assert.equal(await page.getByTestId('problem-overdraft-requestedLimit').textContent(), 'Der Rahmen geht in Schritten von 100 EUR.');
    await page.close();
  });
});

describe('who sees the button', () => {
  it('AC-07 a user without a group gets no button, and nothing of the module is loaded', async () => {
    // The cockpit leaves loan-approval out of the list of modules for this user, because the
    // module registered the six groups of the bank and the user is in none of them.
    const { page, pageErrors } = await openPage('?header&user=john&modules=module-without-header');
    assert.deepEqual(await showHeader(page), []);
    assert.equal(await page.locator(BUTTON).count(), 0);
    assert.deepEqual((await loadedFiles(page)).filter((path) => path.startsWith('/wm/loan-approval/')), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('AC-07 a user who sees the module but is no advisor gets no button, and the start form is not loaded', async () => {
    // Lea is a team lead, so the cockpit lists loan-approval for her and asks its entry Header.
    const { page, pageErrors } = await openPage('?header&user=lea');
    assert.deepEqual(await showHeader(page), []);
    assert.equal(await page.locator(BUTTON).count(), 0);
    const loaded = await loadedFiles(page);
    assert.ok(loaded.includes(`/wm/loan-approval/${manifest().entries.Header}`), loaded.join(', '));
    assert.ok(!loaded.some((path) => /\/(StartForm|OverdraftForm)-/.test(path)), loaded.join(', '));
    assert.deepEqual(await page.evaluate(() => window.bcTest.errors), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });

  it('a second module without the entry Header changes nothing: the header shows the two buttons', async () => {
    const { page, pageErrors } = await openPage('?header&modules=loan-approval,module-without-header');
    assert.deepEqual(await showHeader(page), [
      { moduleId: 'loan-approval', element: BUTTON },
      { moduleId: 'loan-approval', element: OVERDRAFT_BUTTON },
    ]);
    assert.equal(await page.locator('#header > *').count(), 2);
    assert.ok((await loadedFiles(page)).includes('/wm/module-without-header/bc-manifest.json'));
    assert.deepEqual(await page.evaluate(() => window.bcTest.errors), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

describe('a cockpit without a header', () => {
  it('never asks the entry Header, loads nothing of the button, and shows no error', async () => {
    const { page, pageErrors } = await openPage('?modules=loan-approval');
    assert.deepEqual(await showHeader(page), []);
    assert.equal(await page.locator(BUTTON).count(), 0);
    const loaded = await loadedFiles(page);
    assert.ok(!loaded.some((path) => /\/(Header|StartForm|OverdraftForm)-/.test(path)), loaded.join(', '));
    assert.deepEqual(await page.evaluate(() => window.bcTest.errors), []);
    assert.deepEqual(pageErrors, []);
    await page.close();
  });
});

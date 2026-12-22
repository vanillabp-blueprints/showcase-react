// A clerk sets up the notifications: which cases they want to hear about, on which channel, and
// where the channel reaches them. A link of a notification mail opens the page of the task.
import type { Browser, Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from './fixtures/reports.ts';

const settingsPath = '/gui/api/v1/notifications/config';

// Jane sees the tasks of loan officers. Two kinds of case, each a process of a workflow module.
const loanApproval = { workflowModuleId: 'loan-approval', bpmnProcessId: 'LoanApproval', workflowTitle: { en: 'Loan approval', de: 'Kreditfreigabe' } };
const riskCheck = { workflowModuleId: 'loan-approval', bpmnProcessId: 'RiskCheck', workflowTitle: { en: 'Risk check', de: 'Risikoprüfung' } };

let consoleErrors: string[] = [];

test.beforeEach(async ({ page, request, loginAs }) => {
  consoleErrors = [];
  page.on('console', (message) => {
    // Chromium logs the answer 400 to an address that is not one mailbox. The test sends it on purpose.
    const isTheRefusedAddress = message.text().includes('400') && message.location().url.includes('/notifications/recipient-config/');
    if (message.type() === 'error' && !isANormal404(message) && !isTheRefusedAddress) {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  await forgetAllUserTasksAndCases(request);
  await reportUserTask(request, { ...loanApproval, candidateGroups: ['LOAN_OFFICERS'] });
  await reportUserTask(request, { ...riskCheck, candidateGroups: ['LOAN_OFFICERS'] });
  await loginAs('jane');
  // Every test starts as a user who never opened the screen.
  expect((await page.request.put(settingsPath, { data: {} })).status()).toBe(200);
  expect((await page.request.put('/gui/api/v1/notifications/recipient-config/email', { data: { emailAddress: '' } })).status()).toBe(200);
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

async function openTheSettings(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Notifications' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notifications');
  const table = page.getByRole('table', { name: 'What you want to hear about' });
  await expect(table).toBeVisible();
  return table;
}

test('NOTI-001 a menu entry leads to the notification settings', async ({ page }) => {
  await openTheSettings(page);

  await expect(page).toHaveURL('/notifications');
  await expect(page).toHaveTitle(/^Notifications - /);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['What you want to hear about', 'Where Email reaches you']);
});

test('NOTI-002 the user chooses per kind of case and channel', async ({ page }) => {
  const table = await openTheSettings(page);

  // A column per channel, the row of all cases first, then a row per process the user sees.
  await expect(table.getByRole('columnheader')).toHaveText(['Cases', 'Choice', 'Email']);
  await expect(table.getByRole('rowheader')).toHaveText(['All cases', 'Loan approval', 'Risk check']);

  const forAllCases = table.getByRole('checkbox', { name: 'Email for All cases' });
  const forLoanApproval = table.getByRole('checkbox', { name: 'Email for Loan approval' });
  const forRiskCheck = table.getByRole('checkbox', { name: 'Email for Risk check' });
  // A row without an entry follows the row of all cases.
  await forAllCases.check();
  await expect(forLoanApproval).toBeChecked();
  await expect(forLoanApproval).toBeDisabled();

  // A row with a choice of its own overrides it, and "Never" turns every channel off.
  await table.getByRole('combobox', { name: 'Choice for Loan approval' }).click();
  await page.getByRole('option', { name: 'Own choice' }).click();
  await forLoanApproval.uncheck();
  await table.getByRole('combobox', { name: 'Choice for Risk check' }).click();
  await page.getByRole('option', { name: 'Never' }).click();
  await expect(forRiskCheck).not.toBeChecked();

  const stored = page.waitForRequest((request) => request.url().endsWith(settingsPath) && request.method() === 'PUT');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await stored).postDataJSON()).toEqual({
    globalAllViaMedium: { email: true },
    perWorkflow: {
      'loan-approval#LoanApproval': { allViaMedium: { email: false } },
      'loan-approval#RiskCheck': { none: true },
    },
  });
  await expect(page.getByText('Your settings are saved.')).toBeVisible();

  // The names of the channels and of the processes follow the language of the user.
  await page.getByRole('button', { name: 'Open the menu' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Deutsch' }).click();
  await page.keyboard.press('Escape');
  const germanTable = page.getByRole('table', { name: 'Worüber Sie benachrichtigt werden' });
  await expect(germanTable.getByRole('columnheader')).toHaveText(['Vorgänge', 'Auswahl', 'E-Mail']);
  await expect(germanTable.getByRole('rowheader')).toHaveText(['Alle Vorgänge', 'Kreditfreigabe', 'Risikoprüfung']);
});

test('NOTI-003 the settings are stored and shown again', async ({ page }) => {
  let table = await openTheSettings(page);
  await table.getByRole('checkbox', { name: 'Email for All cases' }).check();
  await table.getByRole('combobox', { name: 'Choice for Risk check' }).click();
  await page.getByRole('option', { name: 'Never' }).click();
  const stored = page.waitForResponse((response) => response.url().endsWith(settingsPath) && response.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await stored).status()).toBe(200);

  // Where the mails go: the address of the login is the suggestion. An address that is not one
  // mailbox is refused, and the text of the cockpit stands at the field.
  const address = page.getByRole('textbox', { name: 'E-mail address' });
  await expect(address).toHaveValue('jane@doe.com');
  await address.fill('jane@doe.com, mary@doe.com');
  await page.getByRole('button', { name: 'Save the Email settings' }).click();
  await expect(page.getByText("'emailAddress' has to be one mailbox")).toBeVisible();
  await expect(address).toHaveAttribute('aria-invalid', 'true');
  await address.fill('jane.doe@acme.com');
  await page.getByRole('button', { name: 'Save the Email settings' }).click();
  await expect(page.getByText("'emailAddress' has to be one mailbox")).toBeHidden();

  await page.reload();
  table = page.getByRole('table', { name: 'What you want to hear about' });
  await expect(table.getByRole('checkbox', { name: 'Email for All cases' })).toBeChecked();
  await expect(table.getByRole('checkbox', { name: 'Email for Loan approval' })).toBeChecked();
  await expect(table.getByRole('combobox', { name: 'Choice for Risk check' })).toHaveText('Never');
  await expect(table.getByRole('checkbox', { name: 'Email for Risk check' })).not.toBeChecked();
  await expect(page.getByRole('textbox', { name: 'E-mail address' })).toHaveValue('jane.doe@acme.com');
});

/** Opens a path in a browser nobody logged in yet, and logs in as the tester of the modules. */
async function openFromAMail(browser: Browser, path: string) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && !isANormal404(message) && consoleErrors.push(message.text()));
  await page.goto(path);
  await expect(page).toHaveURL('/oauth2/authorization/keycloak');
  await page.getByRole('button', { name: moduleTester }).click();
  return page;
}

test('TF-014 a mail link opens the task page, also task and aufgabe', async ({ request, browser, loginAs }) => {
  // An earlier test may have left another language for the tester, and the test expects English.
  await loginAs(moduleTester);
  await registerModule(request, reactModule.id);
  try {
    const userTaskId = await reportUserTask(request, {
      workflowModuleId: reactModule.id,
      candidateGroups: ['CUSTOMER_SERVICE'],
      title: { en: 'Task of the mail' },
      bpmnProcessId: reactModule.process,
      taskDefinition: reactModule.task,
    });
    // The paths of `Q-ROUTES` the backend puts into the mail, and the paths of the library's own
    // template, which an older mail carries. Each opens the page of the task straight away, and
    // the address becomes the path of the user's language.
    for (const path of [`/tasks/${userTaskId}`, `/aufgaben/${userTaskId}`, `/task/${userTaskId}`, `/aufgabe/${userTaskId}`]) {
      const page = await openFromAMail(browser, path);
      await expect(page).toHaveURL(`/tasks/${userTaskId}`);
      await expect(page).toHaveTitle(/^Task of the mail - /);
      await page.context().close();
    }
  } finally {
    await forgetModule(request, reactModule.id);
  }
});

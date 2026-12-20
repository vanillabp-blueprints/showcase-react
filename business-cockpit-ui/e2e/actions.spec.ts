import { request as newRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, suspendUserTask } from './fixtures/reports.ts';

function newBusinessId() {
  return `B-${randomUUID().slice(0, 8)}`;
}

// Found by its label, not by its role: while the details of a tool are open, the rest of the page
// is hidden from the accessibility tree.
function listOf(page: Page) {
  return page.locator('table[aria-label="All tasks"]');
}

function rowOf(page: Page, businessId: string) {
  return listOf(page).locator('tbody tr').filter({ hasText: businessId });
}

function cellOf(page: Page, businessId: string, column: string) {
  return rowOf(page, businessId).locator(`td[data-column="${column}"]`);
}

function toolbarOf(page: Page) {
  return page.getByRole('toolbar', { name: 'Tools' });
}

function selectRow(page: Page, businessId: string) {
  return cellOf(page, businessId, 'id').getByRole('checkbox').check();
}

// The task as the server keeps it, read by the logged-in user of the page.
async function taskOnTheServer(page: Page, userTaskId: string) {
  const answer = await page.request.get(`/gui/api/v1/usertask/${userTaskId}`);
  expect(answer.status()).toBe(200);
  return answer.json() as Promise<{ assignee?: { id: string }; candidateUsers?: Array<{ id: string }>; note?: string; read?: string; followUpDate?: string }>;
}

// A fault in the browser shows as an error in its console, also when the screen looks right.
let errorsInTheConsole: string[] = [];
// The statuses a test provokes on purpose. Chromium logs each such answer as an error.
let refusalsTheTestExpects: number[] = [];

function expectRefusals(...statuses: number[]) {
  refusalsTheTestExpects = statuses;
}

test.beforeEach(async ({ page, loginAs }) => {
  errorsInTheConsole = [];
  refusalsTheTestExpects = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, and Chromium logs that answer as an error. It is
    // the normal answer for a new user, so only this line is left out.
    const isASettingNobodyWrote = message.location().url.includes('/app/current-user/settings/') && message.text().includes('404');
    const isAnExpectedRefusal = refusalsTheTestExpects.some((status) => message.text().includes(`status of ${status}`));
    if (message.type() === 'error' && !isASettingNobodyWrote && !isAnExpectedRefusal) {
      errorsInTheConsole.push(message.text());
    }
  });
  page.on('pageerror', (error) => errorsInTheConsole.push(error.message));
  await forgetAllUserTasksAndCases(page.request);
  await loginAs('jane');
});

test.afterEach(() => {
  expect(errorsInTheConsole).toEqual([]);
});

test('TL-029 the toolbar shows the tools above the rows', async ({ page }) => {
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await expect(rowOf(page, businessId)).toBeVisible();

  const toolbar = toolbarOf(page);
  const toolbarBox = (await toolbar.boundingBox())!;
  const listBox = (await listOf(page).boundingBox())!;
  expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(listBox.y + 1);
  // Always shown, and disabled while no row is selected.
  const tools = ['Claim', 'Propose to', 'Mark as read', 'Mark as unread', 'Follow-up', 'Note'];
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeDisabled();
  }
  await selectRow(page, businessId);
  for (const tool of tools) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeEnabled();
  }
  // A row has no tools of its own: it offers no button to claim or to mark it.
  await expect(rowOf(page, businessId).getByRole('button', { name: /claim|read|propose|follow-up/i })).toHaveCount(0);
});

test('TL-011 the id column is a checkbox that selects the row', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  const idCell = cellOf(page, businessId, 'id');
  await expect(idCell.getByRole('checkbox')).not.toBeChecked();
  await expect(idCell).not.toContainText(userTaskId);
  await expect(rowOf(page, businessId)).toHaveAttribute('aria-selected', 'false');

  await selectRow(page, businessId);
  await expect(rowOf(page, businessId)).toHaveAttribute('aria-selected', 'true');
  await idCell.getByRole('checkbox').uncheck();
  await expect(rowOf(page, businessId)).toHaveAttribute('aria-selected', 'false');
});

test('TL-030 the details of a tool lie over the list', async ({ page }) => {
  const businessId = newBusinessId();
  const other = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });
  await reportUserTask(page.request, { businessId: other, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await selectRow(page, businessId);
  const rowsBefore = [(await rowOf(page, businessId).boundingBox())!, (await rowOf(page, other).boundingBox())!];

  await toolbarOf(page).getByRole('button', { name: 'Note' }).click();
  const details = page.getByRole('dialog', { name: 'Note' });
  await expect(details).toBeVisible();

  // The rows stay where they were, and the details cover a part of the list.
  const rowsAfter = [(await rowOf(page, businessId).boundingBox())!, (await rowOf(page, other).boundingBox())!];
  expect(rowsAfter).toEqual(rowsBefore);
  const detailsBox = (await details.boundingBox())!;
  const listBox = (await listOf(page).boundingBox())!;
  expect(detailsBox.y).toBeLessThan(listBox.y + listBox.height);
  expect(detailsBox.y + detailsBox.height).toBeGreaterThan(listBox.y);
  await expect(rowOf(page, businessId)).toHaveAttribute('aria-selected', 'true');
});

test('TL-014 a checkbox in the assignee cell claims or gives back', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  const assigneeCell = cellOf(page, businessId, 'assignee');
  const claimCheckbox = assigneeCell.getByRole('checkbox', { name: 'Claim Check the order' });
  await expect(claimCheckbox).toBeHidden();

  // The checkbox appears on mouse-over of the cell, also where no name shows its details.
  await assigneeCell.hover({ position: { x: 4, y: 4 } });
  await expect(claimCheckbox).toBeVisible();
  // The checkbox changes once the server accepted the claim.
  await claimCheckbox.click();
  await expect(claimCheckbox).toBeChecked();
  await expect(assigneeCell).toContainText('Jane');
  await expect(assigneeCell.locator('[data-claimed-by-me="true"]')).toBeVisible();
  expect((await taskOnTheServer(page, userTaskId)).assignee?.id).toBe('jane');

  // The checked checkbox gives the task back.
  await assigneeCell.hover({ position: { x: 4, y: 4 } });
  await claimCheckbox.click();
  await expect(claimCheckbox).not.toBeChecked();
  await expect(assigneeCell).not.toContainText('Jane');
  expect((await taskOnTheServer(page, userTaskId)).assignee).toBeUndefined();
});

test('TL-017 the candidates cell lists persons with a bin icon', async ({ page }) => {
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateUsers: ['jane', 'mary', 'john'] });

  await page.goto('/tasks');
  await cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: '3 candidates' }).hover();
  const persons = page.getByRole('tooltip').getByRole('list', { name: 'Candidate users' }).getByRole('listitem');
  await expect(persons).toHaveCount(3);
  for (const name of ['Jane', 'Mary', 'John']) {
    await expect(persons.filter({ hasText: name }).getByRole('button', { name: `Remove ${name}` })).toBeVisible();
  }
});

test('TL-025 a note per row and for the selection', async ({ page }) => {
  const first = newBusinessId();
  const second = newBusinessId();
  const firstId = await reportUserTask(page.request, { businessId: first, candidateGroups: ['LOAN_OFFICERS'] });
  const secondId = await reportUserTask(page.request, { businessId: second, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');

  // One row: the button in the notes column.
  await cellOf(page, first, 'notes').getByRole('button', { name: 'Write a note for Check the order' }).click();
  const rowNote = page.getByRole('dialog', { name: 'Write a note for Check the order' });
  await rowNote.getByLabel('Note').fill('Call the customer');
  await rowNote.getByRole('button', { name: 'Save note' }).click();
  await expect(cellOf(page, first, 'notes')).toContainText('Call the customer');
  await expect(cellOf(page, second, 'notes')).not.toContainText('Call the customer');
  expect((await taskOnTheServer(page, firstId)).note).toBe('Call the customer');

  // All selected rows: the tool of the toolbar.
  await selectRow(page, first);
  await selectRow(page, second);
  await toolbarOf(page).getByRole('button', { name: 'Note' }).click();
  const bulkNote = page.getByRole('dialog', { name: 'Note' });
  await bulkNote.getByLabel('Note').fill('Wait for the papers');
  await bulkNote.getByRole('button', { name: 'Save note' }).click();
  await expect(cellOf(page, first, 'notes')).toContainText('Wait for the papers');
  await expect(cellOf(page, second, 'notes')).toContainText('Wait for the papers');
  expect((await taskOnTheServer(page, secondId)).note).toBe('Wait for the papers');
});

test('ACT-001 claim makes the user the assignee', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await selectRow(page, businessId);
  await toolbarOf(page).getByRole('button', { name: 'Claim' }).click();

  await expect(cellOf(page, businessId, 'assignee')).toContainText('Jane');
  await expect(cellOf(page, businessId, 'assignee').locator('[data-claimed-by-me="true"]')).toBeVisible();
  expect((await taskOnTheServer(page, userTaskId)).assignee?.id).toBe('jane');
});

test('ACT-003 give back removes the user as assignee', async ({ page }) => {
  const businessId = newBusinessId();
  // The group keeps the task in sight of the user after she gave it back.
  const userTaskId = await reportUserTask(page.request, { businessId, assignee: 'jane', candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  const assigneeCell = cellOf(page, businessId, 'assignee');
  await expect(assigneeCell).toContainText('Jane');
  await assigneeCell.hover();
  await assigneeCell.getByRole('checkbox', { name: 'Claim Check the order' }).click();

  await expect(assigneeCell).not.toContainText('Jane');
  await expect(assigneeCell.locator('[data-claimed-by-me="false"]')).toBeVisible();
  expect((await taskOnTheServer(page, userTaskId)).assignee).toBeUndefined();
});

test('ACT-004 propose to makes the person a candidate', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await selectRow(page, businessId);
  await toolbarOf(page).getByRole('button', { name: 'Propose to' }).click();
  const details = page.getByRole('dialog', { name: 'Propose to' });
  await details.getByLabel('Person').fill('mary');
  await page.getByRole('option', { name: 'Mary Doe' }).click();
  await details.getByRole('button', { name: 'Propose to' }).click();

  await expect(cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: 'One candidate' })).toBeVisible();
  const onTheServer = await taskOnTheServer(page, userTaskId);
  expect(onTheServer.candidateUsers?.map(({ id }) => id)).toEqual(['mary']);
  // Proposing does not make the person the assignee.
  expect(onTheServer.assignee).toBeUndefined();
});

test('ACT-005 removing a candidate takes the person off', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateUsers: ['mary', 'john'], candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: '2 candidates' }).hover();
  await page.getByRole('tooltip').getByRole('button', { name: 'Remove Mary' }).click();

  await expect(cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: 'One candidate' })).toBeVisible();
  expect((await taskOnTheServer(page, userTaskId)).candidateUsers?.map(({ id }) => id)).toEqual(['john']);
});

test('ACT-006 read and unread change the bold state', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, assignee: 'jane' });

  await page.goto('/tasks');
  const row = rowOf(page, businessId);
  await expect(row).toHaveAttribute('data-unread', 'true');
  await expect(cellOf(page, businessId, 'businessId')).toHaveCSS('font-weight', '700');
  await selectRow(page, businessId);

  await toolbarOf(page).getByRole('button', { name: 'Mark as read' }).click();
  await expect(row).toHaveAttribute('data-unread', 'false');
  await expect(cellOf(page, businessId, 'businessId')).toHaveCSS('font-weight', '400');
  expect((await taskOnTheServer(page, userTaskId)).read).toBeDefined();

  await toolbarOf(page).getByRole('button', { name: 'Mark as unread' }).click();
  await expect(row).toHaveAttribute('data-unread', 'true');
  await expect(cellOf(page, businessId, 'businessId')).toHaveCSS('font-weight', '700');
  expect((await taskOnTheServer(page, userTaskId)).read).toBeUndefined();
});

test.describe('in the time zone of Vienna', () => {
  test.use({ timezoneId: 'Europe/Vienna', locale: 'en-US' });

  test('ACT-007 set and delete a follow-up date', async ({ page }) => {
    const first = newBusinessId();
    const second = newBusinessId();
    const firstId = await reportUserTask(page.request, { businessId: first, assignee: 'jane' });
    const secondId = await reportUserTask(page.request, { businessId: second, assignee: 'jane' });

    // The follow-up column shows in the list of all open tasks.
    await page.goto('/tasks');
    await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^All open/ }).click();
    await expect(cellOf(page, first, 'followUp')).toBeEmpty();

    // One task: the day starts at 00:00 in the time zone of the browser.
    await selectRow(page, first);
    await toolbarOf(page).getByRole('button', { name: 'Follow-up' }).click();
    const details = page.getByRole('dialog', { name: 'Follow-up' });
    await details.getByLabel('Follow-up on').fill('2027-01-15');
    const sent = page.waitForRequest((request) => request.url().endsWith(`/usertask/${firstId}/follow-up-date`));
    await details.getByRole('button', { name: 'Set follow-up' }).click();
    expect((await sent).postDataJSON()).toEqual({ timestamp: '2027-01-15T00:00:00+01:00' });
    await expect(cellOf(page, first, 'followUp')).toHaveText('Jan 15, 2027');
    await expect(cellOf(page, second, 'followUp')).toBeEmpty();
    expect(new Date((await taskOnTheServer(page, firstId)).followUpDate!).toISOString()).toBe('2027-01-14T23:00:00.000Z');

    // The selected tasks: both get the date, and both lose it again.
    await selectRow(page, second);
    await toolbarOf(page).getByRole('button', { name: 'Follow-up' }).click();
    await details.getByLabel('Follow-up on').fill('2027-07-01');
    await details.getByRole('button', { name: 'Set follow-up' }).click();
    await expect(cellOf(page, first, 'followUp')).toHaveText('Jul 1, 2027');
    await expect(cellOf(page, second, 'followUp')).toHaveText('Jul 1, 2027');
    expect((await taskOnTheServer(page, secondId)).followUpDate).toBeDefined();

    await toolbarOf(page).getByRole('button', { name: 'Follow-up' }).click();
    await details.getByRole('button', { name: 'Delete follow-up' }).click();
    await expect(cellOf(page, first, 'followUp')).toBeEmpty();
    await expect(cellOf(page, second, 'followUp')).toBeEmpty();
    expect((await taskOnTheServer(page, firstId)).followUpDate).toBeUndefined();
    expect((await taskOnTheServer(page, secondId)).followUpDate).toBeUndefined();
  });
});

// Another user acts at the same time, in a session of their own.
async function actAs(userId: string, act: (request: Awaited<ReturnType<typeof newRequestContext.newContext>>) => Promise<void>) {
  const request = await newRequestContext.newContext({ baseURL: 'http://127.0.0.1:8079' });
  expect((await request.post(`/dev-shell/user/${userId}`)).status()).toBe(200);
  await act(request);
  await request.dispose();
}

function toastOf(page: Page) {
  return page.locator('[data-action-toast]');
}

test('ACT-008 the effect shows once the server accepted it', async ({ page }) => {
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });
  let acceptTheClaim = () => {};
  const claimAccepted = new Promise<void>((resolve) => {
    acceptTheClaim = resolve;
  });
  await page.route('**/gui/api/v1/usertask/*/claim', async (route) => {
    await claimAccepted;
    await route.continue();
  });

  await page.goto('/tasks');
  await selectRow(page, businessId);
  await toolbarOf(page).getByRole('button', { name: 'Claim' }).click();
  // While the server has not answered, the row shows no change.
  await page.waitForTimeout(300);
  await expect(cellOf(page, businessId, 'assignee')).not.toContainText('Jane');

  // Once the server accepted the claim, the row shows it at once, without the update stream.
  acceptTheClaim();
  await expect(cellOf(page, businessId, 'assignee')).toContainText('Jane', { timeout: 1000 });
});

test('ACT-009 actions are disabled for an ended task', async ({ page }) => {
  const businessId = newBusinessId();
  await reportEndedUserTask(page.request, { businessId, assignee: 'jane', candidateUsers: ['mary'] }, 'completed');

  await page.goto('/tasks');
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^Closed/ }).click();
  await selectRow(page, businessId);

  const toolbar = toolbarOf(page);
  for (const tool of ['Claim', 'Propose to', 'Follow-up', 'Note']) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeDisabled();
  }
  for (const tool of ['Mark as read', 'Mark as unread']) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeEnabled();
  }
  await toolbar.getByRole('button', { name: 'Mark as read' }).click();
  await expect(rowOf(page, businessId)).toHaveAttribute('data-unread', 'false');

  // The cells of the row offer no change either: claim, give back, remove candidate and the note.
  await cellOf(page, businessId, 'assignee').hover();
  await expect(cellOf(page, businessId, 'assignee').getByRole('checkbox')).toBeDisabled();
  await expect(cellOf(page, businessId, 'notes').getByRole('button')).toBeDisabled();
  await cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: 'One candidate' }).hover();
  await expect(page.getByRole('tooltip').getByRole('button', { name: 'Remove Mary' })).toBeDisabled();
});

test('ACT-010 a failed action does not reveal whether the task exists', async ({ page }) => {
  expectRefusals(404);
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await expect(rowOf(page, businessId)).toBeVisible();
  // The task is gone while the claim is on its way.
  await page.route('**/usertask/*/claim', async (route) => {
    await forgetAllUserTasksAndCases(page.request);
    await route.continue();
  });
  await cellOf(page, businessId, 'assignee').hover();
  await cellOf(page, businessId, 'assignee').getByRole('checkbox').click();

  await expect(toastOf(page)).toHaveText('The action could not be done. Please try again.');
  await expect(toastOf(page)).not.toContainText(/exist|found|404|access|permission/i);
});

test('ACT-012 claiming the task of another user always asks', async ({ page }) => {
  const first = newBusinessId();
  const second = newBusinessId();
  const third = newBusinessId();
  const free = newBusinessId();
  const firstId = await reportUserTask(page.request, { businessId: first, assignee: 'mary', candidateGroups: ['LOAN_OFFICERS'] });
  await reportUserTask(page.request, { businessId: second, assignee: 'john', candidateGroups: ['LOAN_OFFICERS'] });
  await reportUserTask(page.request, { businessId: third, assignee: 'mary', candidateGroups: ['LOAN_OFFICERS'] });
  await reportUserTask(page.request, { businessId: free, candidateGroups: ['LOAN_OFFICERS'] });
  const question = page.getByRole('dialog', { name: 'Claim tasks of colleagues?' });

  await page.goto('/tasks');

  // One task: on no, nothing is sent.
  await cellOf(page, first, 'assignee').hover();
  await cellOf(page, first, 'assignee').getByRole('checkbox').click();
  await expect(question).toContainText('The task is held by a colleague. Claim it and take it away from your colleague?');
  await expect(question.getByRole('checkbox')).toHaveCount(0);
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  expect((await taskOnTheServer(page, firstId)).assignee?.id).toBe('mary');

  // The same task again: it asks again, and on yes the claim goes out.
  await cellOf(page, first, 'assignee').hover();
  await cellOf(page, first, 'assignee').getByRole('checkbox').click();
  await question.getByRole('button', { name: 'Claim' }).click();
  await expect(cellOf(page, first, 'assignee')).toContainText('Jane');
  expect((await taskOnTheServer(page, firstId)).assignee?.id).toBe('jane');

  // Several selected tasks: one question with the number of tasks colleagues hold.
  await selectRow(page, second);
  await selectRow(page, third);
  await selectRow(page, free);
  await toolbarOf(page).getByRole('button', { name: 'Claim' }).click();
  await expect(question).toContainText(
    '2 of the selected tasks are held by colleagues. Claim them as well and take them away from your colleagues?');
  await question.getByRole('button', { name: 'Claim' }).click();
  await expect(cellOf(page, second, 'assignee')).toContainText('Jane');
  await expect(cellOf(page, third, 'assignee')).toContainText('Jane');
  await expect(cellOf(page, free, 'assignee')).toContainText('Jane');
});

test('ACT-013 a 409 reads the task again and says why', async ({ page }) => {
  expectRefusals(409);
  const suspended = newBusinessId();
  const ended = newBusinessId();
  const suspendedId = await reportUserTask(page.request, { businessId: suspended, candidateGroups: ['LOAN_OFFICERS'] });
  const endedId = await reportUserTask(page.request, { businessId: ended, candidateGroups: ['LOAN_OFFICERS'] });

  await page.goto('/tasks');
  await expect(rowOf(page, suspended)).toHaveAttribute('data-row-state', 'active');

  // The task is suspended while the claim is on its way, so the list could not know it yet.
  await page.route(`**/usertask/${suspendedId}/claim`, async (route) => {
    await suspendUserTask(page.request, suspendedId);
    await route.continue();
  });
  await cellOf(page, suspended, 'assignee').hover();
  await cellOf(page, suspended, 'assignee').getByRole('checkbox').click();
  await expect(toastOf(page)).toHaveText('The task was suspended in the meantime. Its row shows it now.');
  await expect(rowOf(page, suspended)).toHaveAttribute('data-row-state', 'suspended');
  await toastOf(page).getByRole('button', { name: 'Close' }).click();

  // The task ends while the note is on its way.
  await page.route(`**/usertask/${endedId}/note`, async (route) => {
    const endReport = await page.request.post(`/bpms/api/v1_1/usertask/${endedId}/completed`, {
      data: {
        id: `event-${randomUUID()}`, userTaskId: endedId, timestamp: new Date().toISOString(), businessId: ended, candidateGroups: ['LOAN_OFFICERS'],
        workflowModuleId: 'test-module', bpmnProcessId: 'test-process', taskDefinition: 'check', title: { en: 'Check the order' }, uiUriPath: '/', uiUriType: 'ES_MODULES',
      },
    });
    expect(endReport.status()).toBe(200);
    await route.continue();
  });
  await selectRow(page, ended);
  await toolbarOf(page).getByRole('button', { name: 'Note' }).click();
  await page.getByRole('dialog', { name: 'Note' }).getByLabel('Note').fill('Too late');
  await page.getByRole('dialog', { name: 'Note' }).getByRole('button', { name: 'Save note' }).click();
  await expect(toastOf(page)).toHaveText('The task has ended in the meantime. Its row shows it now.');
  await expect(rowOf(page, ended)).toHaveAttribute('data-row-state', 'completed');
  await expect(cellOf(page, ended, 'notes')).not.toContainText('Too late');
});

test('ACT-015 a 400 of give back says another user holds the task', async ({ page }) => {
  expectRefusals(400);
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, assignee: 'jane', candidateGroups: ['LOAN_OFFICERS', 'LOAN_APPROVAL_USERS'] });

  await page.goto('/tasks');
  await expect(cellOf(page, businessId, 'assignee')).toContainText('Jane');
  // Mary claims the task while the give back is on its way.
  await page.route(`**/usertask/${userTaskId}/claim?unclaim=true`, async (route) => {
    await actAs('mary', async (request) => {
      expect((await request.patch(`/gui/api/v1/usertask/${userTaskId}/claim`)).status()).toBe(200);
    });
    await route.continue();
  });

  await cellOf(page, businessId, 'assignee').hover();
  await cellOf(page, businessId, 'assignee').getByRole('checkbox').click();
  await expect(toastOf(page)).toHaveText('Another user holds the task now, so you cannot give it back.');
  await expect(cellOf(page, businessId, 'assignee')).toContainText('Mary');
  expect((await taskOnTheServer(page, userTaskId)).assignee?.id).toBe('mary');
});

test('ACT-016 a suspended task disables claim, give back, propose and remove candidate', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, assignee: 'jane', candidateUsers: ['mary'], candidateGroups: ['LOAN_OFFICERS'] });
  await suspendUserTask(page.request, userTaskId);

  await page.goto('/tasks');
  await expect(rowOf(page, businessId)).toHaveAttribute('data-row-state', 'suspended');
  await selectRow(page, businessId);

  const toolbar = toolbarOf(page);
  for (const tool of ['Claim', 'Propose to']) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeDisabled();
  }
  // Follow-up, note and the read marker organise the user's own work and stay.
  for (const tool of ['Follow-up', 'Note', 'Mark as read', 'Mark as unread']) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeEnabled();
  }
  await expect(cellOf(page, businessId, 'notes').getByRole('button')).toBeEnabled();
  // In the row: the claimed task cannot be given back, and the candidate cannot be removed.
  await cellOf(page, businessId, 'assignee').hover();
  await expect(cellOf(page, businessId, 'assignee').getByRole('checkbox')).toBeDisabled();
  await cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: 'One candidate' }).hover();
  await expect(page.getByRole('tooltip').getByRole('button', { name: 'Remove Mary' })).toBeDisabled();

  await toolbar.getByRole('button', { name: 'Note' }).click();
  await page.getByRole('dialog', { name: 'Note' }).getByLabel('Note').fill('Wait for the BPMS');
  await page.getByRole('dialog', { name: 'Note' }).getByRole('button', { name: 'Save note' }).click();
  await expect(cellOf(page, businessId, 'notes')).toContainText('Wait for the BPMS');
});

test('ACT-017 an activated task gets its actions back without a reload', async ({ page }) => {
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, candidateUsers: ['mary'], candidateGroups: ['LOAN_OFFICERS'] });
  await suspendUserTask(page.request, userTaskId);

  await page.goto('/tasks');
  await selectRow(page, businessId);
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim' })).toBeDisabled();
  let reloads = 0;
  page.on('framenavigated', () => reloads++);

  // The BPMS activates the task. The update stream names it, and the list reads the row again.
  await suspendUserTask(page.request, userTaskId, false);
  await expect(rowOf(page, businessId)).toHaveAttribute('data-row-state', 'active');
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim' })).toBeEnabled();
  await expect(toolbarOf(page).getByRole('button', { name: 'Propose to' })).toBeEnabled();
  await cellOf(page, businessId, 'assignee').hover();
  await expect(cellOf(page, businessId, 'assignee').getByRole('checkbox')).toBeEnabled();
  await cellOf(page, businessId, 'candidateUsers').getByRole('img', { name: 'One candidate' }).hover();
  await expect(page.getByRole('tooltip').getByRole('button', { name: 'Remove Mary' })).toBeEnabled();
  expect(reloads).toBe(0);
  // The selection stays while the row is drawn again.
  await expect(rowOf(page, businessId)).toHaveAttribute('aria-selected', 'true');
});

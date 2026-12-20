import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from './fixtures/reports.ts';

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

test.beforeEach(async ({ page, loginAs }) => {
  errorsInTheConsole = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, and Chromium logs that answer as an error. It is
    // the normal answer for a new user, so only this line is left out.
    const isASettingNobodyWrote = message.location().url.includes('/app/current-user/settings/') && message.text().includes('404');
    if (message.type() === 'error' && !isASettingNobodyWrote) {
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

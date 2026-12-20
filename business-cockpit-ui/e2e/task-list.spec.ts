import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from './fixtures/reports.ts';

// A business id no other row has, so a test finds its own rows by it.
function newBusinessId() {
  return `B-${randomUUID().slice(0, 8)}`;
}

function rowsOf(page: Page, listName: string) {
  return page.getByRole('table', { name: listName }).locator('tbody tr');
}

test.beforeEach(async ({ page }) => {
  await forgetAllUserTasksAndCases(page.request);
});

test('NAV-001 all tasks shows every user task the user may see', async ({ page, loginAs }) => {
  await loginAs('jane');
  const ofHerGroup = newBusinessId();
  const assignedToHer = newBusinessId();
  const namingHerAsCandidate = newBusinessId();
  const admittingHer = newBusinessId();
  const ofAnotherGroup = newBusinessId();
  const excludingHer = newBusinessId();
  await reportUserTask(page.request, { businessId: ofHerGroup, candidateGroups: ['RISK_ASSESSMENT'] });
  await reportUserTask(page.request, { businessId: assignedToHer, assignee: 'jane' });
  await reportUserTask(page.request, { businessId: namingHerAsCandidate, candidateUsers: ['jane'] });
  await reportUserTask(page.request, { businessId: admittingHer, admittedUsers: ['jane'] });
  await reportUserTask(page.request, { businessId: ofAnotherGroup, candidateGroups: ['CUSTOMER_SERVICE'] });
  await reportUserTask(page.request, {
    businessId: excludingHer,
    candidateGroups: ['RISK_ASSESSMENT'],
    excludedCandidateUsers: ['jane'],
  });

  await page.goto('/tasks');

  const rows = rowsOf(page, 'All tasks');
  await expect(rows).toHaveCount(4);
  for (const businessId of [ofHerGroup, assignedToHer, namingHerAsCandidate, admittingHer]) {
    await expect(rows.filter({ hasText: businessId })).toHaveCount(1);
  }
});

test('NAV-002 my tasks shows the tasks of the user', async ({ page, loginAs }) => {
  await loginAs('jane');
  const assignedToHer = newBusinessId();
  const namingHerAsCandidate = newBusinessId();
  const ofHerGroup = newBusinessId();
  await reportUserTask(page.request, { businessId: assignedToHer, assignee: 'jane' });
  await reportUserTask(page.request, { businessId: namingHerAsCandidate, candidateUsers: ['jane'] });
  await reportUserTask(page.request, { businessId: ofHerGroup, candidateGroups: ['RISK_ASSESSMENT'] });
  const listRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/usertask$/.test(new URL(request.url()).pathname)) {
      listRequests.push(`${new URL(request.url()).pathname} ${request.postData()}`);
    }
  });

  await page.goto('/my-tasks');

  const rows = rowsOf(page, 'My tasks');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: assignedToHer })).toHaveCount(1);
  await expect(rows.filter({ hasText: namingHerAsCandidate })).toHaveCount(1);
  // The rows come from the base path of the user's own tasks, never from a filter on the assignee.
  expect(listRequests.length).toBeGreaterThan(0);
  for (const request of listRequests) {
    expect(request).toMatch(/^\/gui\/api\/v1\/current-user\/usertask /);
    expect(request).not.toContain('assignee');
  }
});

test('TL-008 the fixed columns follow the interview and its order', async ({ page, loginAs }) => {
  await loginAs('jane');
  const businessId = newBusinessId();
  const dueDate = '2031-03-04T10:30:00.000Z';
  await reportUserTask(page.request, {
    businessId,
    assignee: 'jane',
    title: { en: 'Check the loan', de: 'Kredit prüfen' },
    workflowTitle: { en: 'Loan approval', de: 'Kreditfreigabe' },
    dueDate,
  });

  await page.goto('/tasks');

  // `Q-TASK-COLUMNS`: id, business id, case kind, title, due, assignee, candidate users, notes,
  // follow-up, ended. The default primary filter `Open` shows neither follow-up nor ended.
  const headings = page.getByRole('table', { name: 'All tasks' }).locator('thead th');
  await expect(headings).toHaveText(['Select', 'Business id', 'Case kind', 'Title', 'Due', 'Assignee', 'Candidate users', 'Notes']);
  const cells = rowsOf(page, 'All tasks').first().locator('td');
  await expect(cells.nth(0).getByRole('checkbox')).toBeVisible();
  await expect(cells.nth(1)).toHaveText(businessId);
  await expect(cells.nth(2)).toHaveText('Loan approval');
  await expect(cells.nth(3)).toHaveText('Check the loan');
  await expect(cells.nth(5)).toHaveText('Jane');
});

test('TL-012 the title is a real link that opens the task page', async ({ page, loginAs }) => {
  await loginAs('jane');
  const userTaskId = await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Approve the loan' } });

  await page.goto('/tasks');

  const title = page.getByRole('link', { name: 'Approve the loan' });
  // A real link, so "open in new tab" from the right mouse button works.
  await expect(title).toHaveAttribute('href', `/tasks/${userTaskId}`);
  const taskTab = page.waitForEvent('popup');
  await title.click();
  const opened = await taskTab;
  await expect(opened).toHaveURL(`/tasks/${userTaskId}`);
  // The list stays in its tab, and the task tab knows it as its opener.
  await expect(page).toHaveURL('/tasks');
  expect(await page.evaluate(() => window.name)).toBe('bc-list');
  expect(await opened.evaluate(() => window.opener !== null)).toBe(true);
});

test('TL-013 the assignee cell shows the short form and details on mouse-over', async ({ page, loginAs }) => {
  await loginAs('jane');
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, assignee: 'mary', candidateGroups: ['RISK_ASSESSMENT'] });

  await page.goto('/tasks');

  const assignee = rowsOf(page, 'All tasks').filter({ hasText: businessId }).locator('td[data-column="assignee"]');
  await expect(assignee).toHaveText('Mary');
  await assignee.getByText('Mary').hover();
  const details = page.getByRole('tooltip');
  await expect(details).toContainText('Mary Doe');
  await expect(details).toContainText('User id: mary');
  await expect(details).toContainText('Email: mary@doe.com');
});

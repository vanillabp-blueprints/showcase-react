import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask } from './fixtures/reports.ts';

const inTheFuture = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

function primaryFilters(page: Page) {
  return page.getByRole('group', { name: 'Show tasks' });
}

function rowsOf(page: Page, listName: string) {
  return page.getByRole('table', { name: listName }).locator('tbody tr');
}

// Two open tasks, one of them put aside until next week, and one completed task, all assigned to jane.
async function reportOpenFollowUpAndClosedTasks(page: Page) {
  await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Open task' } });
  await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Put aside' }, followUpDate: inTheFuture(7) });
  await reportEndedUserTask(page.request, { assignee: 'jane', title: { en: 'Done task' } }, 'completed');
}

test.beforeEach(async ({ page, loginAs }) => {
  await forgetAllUserTasksAndCases(page.request);
  // The login forgets the primary filters jane chose in earlier tests.
  await loginAs('jane');
});

test('TL-001 the status line offers the three primary filters with labels', async ({ page }) => {
  await page.goto('/tasks');

  const footer = page.locator('footer[data-status-line]');
  await expect(footer.getByRole('group', { name: 'Show tasks' }).getByRole('button')).toHaveText([/^Open/, /^All open/, /^Closed/]);
  // The status line stands below the rows.
  const rowsBottom = await page.locator('[data-list-grid]').boundingBox();
  const footerTop = await footer.boundingBox();
  expect(footerTop!.y).toBeGreaterThanOrEqual(rowsBottom!.y + rowsBottom!.height - 1);
});

test('TL-002 Open is the default primary filter', async ({ page }) => {
  const requests: Array<{ mode?: string }> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/gui/api/v1/usertask') {
      requests.push(request.postDataJSON());
    }
  });
  await reportOpenFollowUpAndClosedTasks(page);

  await page.goto('/tasks');

  await expect(primaryFilters(page).getByRole('button', { pressed: true })).toHaveText(/^Open/);
  await expect(rowsOf(page, 'All tasks')).toHaveText([/Open task/]);
  expect(requests.map(({ mode }) => mode)).toEqual(['OpenTasksWithoutFollowUp']);
});

test('TL-003 each primary filter except Closed shows its count', async ({ page }) => {
  await reportOpenFollowUpAndClosedTasks(page);
  const closedCounts: string[] = [];
  page.on('request', (request) => {
    const body = request.method() === 'POST' ? request.postData() ?? '' : '';
    if (new URL(request.url()).pathname.endsWith('/usertask/count') && body.includes('ClosedTasksOnly')) {
      closedCounts.push(body);
    }
  });

  await page.goto('/tasks');

  const buttons = primaryFilters(page).getByRole('button');
  await expect(buttons).toHaveText(['Open (1)', 'All open (2)', 'Closed']);
  expect(closedCounts).toEqual([]);

  // The count of the closed tasks is asked on mouse-over only, and shown then.
  await buttons.nth(2).hover();
  await expect(buttons.nth(2)).toHaveText('Closed (1)');
  expect(closedCounts).toHaveLength(1);
  await page.mouse.move(0, 0);
  await expect(buttons.nth(2)).toHaveText('Closed');
});

test('TL-005 the last primary filter is kept per list', async ({ page }) => {
  await reportOpenFollowUpAndClosedTasks(page);
  await page.goto('/tasks');
  await primaryFilters(page).getByRole('button', { name: /^Closed/ }).click();
  await expect(rowsOf(page, 'All tasks')).toHaveText([/Done task/]);

  // My tasks keeps its own choice.
  await page.getByRole('button', { name: /^My tasks/ }).click();
  await expect(primaryFilters(page).getByRole('button', { pressed: true })).toHaveText(/^Open/);
  // The counts of the header keep the default primary filter.
  await expect(page.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (1)');

  // Next time, in a fresh page, All tasks opens with the choice of last time. It is a setting of the
  // user on the server, not of the browser.
  await expect.poll(async () => (await page.request.get('/gui/api/v1/app/current-user/settings/bc:all-tasks:primaryFilter')).status()).toBe(200);
  const nextTime = await page.context().newPage();
  await nextTime.goto('/tasks');
  await expect(primaryFilters(nextTime).getByRole('button', { pressed: true })).toHaveText(/^Closed/);
  await expect(rowsOf(nextTime, 'All tasks')).toHaveText([/Done task/]);
});

test('TL-006 the legend shows new, changed, removed, completed, cancelled and suspended', async ({ page }) => {
  await page.goto('/tasks');

  const legend = page.locator('footer[data-status-line]').getByRole('list', { name: 'Legend' });
  await expect(legend.getByRole('listitem')).toHaveText([/New$/, /Changed$/, /Removed$/, /Completed$/, /Cancelled$/, /Suspended$/]);
  // The status line has the primary filters on the left and the legend on the right.
  const filtersBox = await primaryFilters(page).boundingBox();
  const legendBox = await legend.boundingBox();
  expect(legendBox!.x).toBeGreaterThan(filtersBox!.x + filtersBox!.width);
  // Each entry shows its look.
  const backgroundOf = (entry: string) => legend.locator(`[data-legend="legend.${entry}"] > :first-child`)
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  const transparent = 'rgba(0, 0, 0, 0)';
  for (const entry of ['new', 'changed', 'removed', 'completed', 'cancelled']) {
    expect(await backgroundOf(entry), entry).not.toBe(transparent);
  }
  expect(await legend.locator('[data-legend="legend.cancelled"] > :first-child')
    .evaluate((element) => getComputedStyle(element).textDecorationLine)).toBe('line-through');
});

test('TL-009 the follow-up column shows only for All open', async ({ page }) => {
  const businessId = `B-${randomUUID().slice(0, 8)}`;
  await reportUserTask(page.request, { businessId, assignee: 'jane', followUpDate: inTheFuture(3) });
  const headings = page.getByRole('table', { name: 'All tasks' }).locator('thead th');

  await page.goto('/tasks');
  await expect(headings).not.toContainText(['Follow-up']);

  await primaryFilters(page).getByRole('button', { name: /^All open/ }).click();
  await expect(headings.last()).toHaveText('Follow-up');
  await expect(rowsOf(page, 'All tasks').filter({ hasText: businessId }).locator('td[data-column="followUp"]')).not.toBeEmpty();

  await primaryFilters(page).getByRole('button', { name: /^Closed/ }).click();
  await expect(headings).not.toContainText(['Follow-up']);
});

test('TL-010 the ended column shows only for Closed', async ({ page }) => {
  const businessId = `B-${randomUUID().slice(0, 8)}`;
  await reportEndedUserTask(page.request, { businessId, assignee: 'jane' }, 'completed');
  const headings = page.getByRole('table', { name: 'All tasks' }).locator('thead th');

  await page.goto('/tasks');
  await expect(headings).not.toContainText(['Ended']);
  await primaryFilters(page).getByRole('button', { name: /^All open/ }).click();
  await expect(headings).not.toContainText(['Ended']);

  await primaryFilters(page).getByRole('button', { name: /^Closed/ }).click();
  await expect(headings.last()).toHaveText('Ended');
  await expect(rowsOf(page, 'All tasks').filter({ hasText: businessId }).locator('td[data-column="ended"]')).not.toBeEmpty();
});

test('TL-021 a task on follow-up leaves Open until its day', async ({ page }) => {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Put aside until next week' }, followUpDate: inTheFuture(7) });
  await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Its day has come' }, followUpDate: yesterday });
  await reportUserTask(page.request, { assignee: 'jane', title: { en: 'Never put aside' } });

  await page.goto('/tasks');

  const titles = rowsOf(page, 'All tasks').locator('td[data-column="title"]');
  await expect(titles).toHaveText(['Its day has come', 'Never put aside']);
  await primaryFilters(page).getByRole('button', { name: /^All open/ }).click();
  await expect(titles).toHaveText(['Put aside until next week', 'Its day has come', 'Never put aside']);
});

test('TL-028 the status line is a footer that does not scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  for (let task = 0; task < 20; task++) {
    await reportUserTask(page.request, { assignee: 'jane', title: { en: `Task ${task + 1}` } });
  }

  await page.goto('/tasks');

  const rows = rowsOf(page, 'All tasks');
  // The list scrolls virtually and draws only the rows near the visible area. The table still says
  // how many rows it has, the header row included.
  await expect(page.getByRole('table', { name: 'All tasks' })).toHaveAttribute('aria-rowcount', '21');
  await expect(rows.first()).toBeVisible();
  const footer = page.locator('footer[data-status-line]');
  await expect(footer).toBeInViewport({ ratio: 1 });
  const before = await footer.boundingBox();

  // Only the rows scroll, the page does not.
  const grid = page.locator('[data-list-grid]');
  await grid.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(rows.last()).toContainText('Task 20');
  await expect(rows.last()).toBeInViewport();
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
  await expect(footer).toBeInViewport({ ratio: 1 });
  expect(await footer.boundingBox()).toEqual(before);
  // The footer stands below the last row.
  const lastRow = await rows.last().boundingBox();
  expect(before!.y).toBeGreaterThanOrEqual(lastRow!.y + lastRow!.height - 1);
});

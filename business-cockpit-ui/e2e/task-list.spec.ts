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

test('TL-015 a task claimed by the user shows a bar and names stay aligned', async ({ page, loginAs }) => {
  await loginAs('jane');
  const claimedByHer = newBusinessId();
  const claimedByMary = newBusinessId();
  await reportUserTask(page.request, { businessId: claimedByHer, assignee: 'jane' });
  await reportUserTask(page.request, { businessId: claimedByMary, assignee: 'mary', candidateGroups: ['RISK_ASSESSMENT'] });

  await page.goto('/tasks');

  const rows = rowsOf(page, 'All tasks');
  const herCell = rows.filter({ hasText: claimedByHer }).locator('td[data-column="assignee"] [data-claimed-by-me]');
  const maryCell = rows.filter({ hasText: claimedByMary }).locator('td[data-column="assignee"] [data-claimed-by-me]');
  const colourOfTheBar = (cell: typeof herCell) => cell.evaluate((element) => getComputedStyle(element).borderLeftColor);
  const transparent = 'rgba(0, 0, 0, 0)';
  expect(await colourOfTheBar(herCell)).not.toBe(transparent);
  expect(await colourOfTheBar(maryCell)).toBe(transparent);
  const herName = await herCell.getByText('Jane').boundingBox();
  const maryName = await maryCell.getByText('Mary').boundingBox();
  expect(herName?.x).toBe(maryName?.x);
});

test('TL-016 the candidate users column shows a one-person or several-people icon', async ({ page, loginAs }) => {
  await loginAs('jane');
  const oneCandidate = newBusinessId();
  const twoCandidates = newBusinessId();
  await reportUserTask(page.request, { businessId: oneCandidate, candidateUsers: ['mary'], candidateGroups: ['RISK_ASSESSMENT'] });
  await reportUserTask(page.request, { businessId: twoCandidates, candidateUsers: ['mary', 'john'], candidateGroups: ['RISK_ASSESSMENT'] });

  await page.goto('/tasks');

  const rows = rowsOf(page, 'All tasks');
  const heading = page.getByRole('table', { name: 'All tasks' }).locator('th[data-column="candidateUsers"]');
  await expect(heading.locator('svg[data-testid="GroupIcon"]')).toBeVisible();
  expect((await heading.boundingBox())?.width).toBeLessThanOrEqual(64);
  const one = rows.filter({ hasText: oneCandidate }).getByRole('img', { name: 'One candidate' });
  await expect(one).toHaveAttribute('data-testid', 'PersonIcon');
  const several = rows.filter({ hasText: twoCandidates }).getByRole('img', { name: '2 candidates' });
  await expect(several).toHaveAttribute('data-testid', 'GroupIcon');
  await several.hover();
  await expect(page.getByRole('tooltip')).toContainText('Mary');
  await expect(page.getByRole('tooltip')).toContainText('John');
});

test.describe('in the time zone UTC', () => {
  test.use({ timezoneId: 'UTC' });

  test('TL-018 a date shows the time when it is today', async ({ page, loginAs }) => {
    await loginAs('jane');
    const dueToday = newBusinessId();
    const dueLater = newBusinessId();
    const noonOfToday = `${new Date().toISOString().slice(0, 10)}T12:00:00.000Z`;
    await reportUserTask(page.request, { businessId: dueToday, assignee: 'jane', dueDate: noonOfToday });
    await reportUserTask(page.request, { businessId: dueLater, assignee: 'jane', dueDate: '2031-03-04T10:30:00.000Z' });

    await page.goto('/tasks');

    const rows = rowsOf(page, 'All tasks');
    const todaysDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(noonOfToday));
    const today = rows.filter({ hasText: dueToday }).locator('td[data-column="due"] span');
    await expect(today).toHaveText('12:00 PM');
    await today.hover();
    await expect(page.getByRole('tooltip')).toHaveText(todaysDate);
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    const later = rows.filter({ hasText: dueLater }).locator('td[data-column="due"] span');
    await expect(later).toHaveText('Mar 4, 2031');
    await later.hover();
    await expect(page.getByRole('tooltip')).toContainText('Mar 4, 2031');
    await expect(page.getByRole('tooltip')).toContainText('10:30 AM');
  });
});

test('TL-024 every count comes from the count endpoint', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportUserTask(page.request, { assignee: 'jane' });
  const requests: Array<{ path: string; body: { pageSize?: number } }> = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path.startsWith('/gui/api/v1/')) {
      requests.push({ path, body: request.postDataJSON() });
    }
  });

  await page.goto('/my-tasks');
  await expect(rowsOf(page, 'My tasks')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^All tasks/ })).toHaveText('All tasks (1)');

  const pages = requests.filter(({ path }) => !path.endsWith('/count'));
  // The only page asked is the one the list shows, never a page of another list for its total.
  expect(pages.map(({ path }) => path)).toEqual(['/gui/api/v1/current-user/usertask']);
  expect(pages[0].body.pageSize).toBe(20);
  expect(requests.map(({ path }) => path)).toEqual(expect.arrayContaining([
    '/gui/api/v1/usertask/count',
    '/gui/api/v1/current-user/usertask/count',
    '/gui/api/v1/workflow/count',
  ]));
});

test('TL-032 the list background is white or frosted glass', async ({ page, loginAs }) => {
  await loginAs('jane');
  await reportUserTask(page.request, { assignee: 'jane' });

  await page.goto('/tasks');

  const surface = page.locator('[data-list-surface]');
  await expect(surface.locator('tbody tr')).toHaveCount(1);
  const look = await surface.evaluate((element) => ({
    list: getComputedStyle(element).backgroundColor,
    blur: getComputedStyle(element).backdropFilter,
    page: getComputedStyle(document.body).backgroundColor,
  }));
  if (look.page === 'rgb(255, 255, 255)') {
    expect(look.list).toBe('rgb(255, 255, 255)');
  } else {
    expect(look.list).toMatch(/^rgba\(255, 255, 255, 0\.\d+\)$/);
    expect(look.blur).toContain('blur');
  }
});

test('COL-015 fixed columns stay and a module column does not replace one', async ({ page, loginAs }) => {
  await loginAs('jane');
  const fixedHeadings = ['Select', 'Business id', 'Case kind', 'Title', 'Due', 'Assignee', 'Candidate users', 'Notes'];
  const headings = page.getByRole('table', { name: 'All tasks' }).locator('thead th');

  // An empty list has the fixed columns as well.
  await page.goto('/tasks');
  await expect(headings).toHaveText(fixedHeadings);

  // Rows of two modules keep the fixed columns in their order.
  await reportUserTask(page.request, { assignee: 'jane', workflowModuleId: 'loan-approval' });
  await reportUserTask(page.request, { assignee: 'jane', workflowModuleId: 'risk-assessment' });
  await page.reload();
  await expect(rowsOf(page, 'All tasks')).toHaveCount(2);
  await expect(headings).toHaveText(fixedHeadings);
});

test('COL-017 a wide list scrolls horizontally with its header', async ({ page, loginAs }) => {
  await page.setViewportSize({ width: 600, height: 700 });
  await loginAs('jane');
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, assignee: 'jane', title: { en: 'A task with a rather long title to read' } });

  await page.goto('/tasks');

  const grid = page.locator('[data-list-grid]');
  const notesHeading = grid.locator('th[data-column="notes"]');
  const notesCell = rowsOf(page, 'All tasks').first().locator('td[data-column="notes"]');
  await expect(notesCell).toBeAttached();
  const sizes = await grid.evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }));
  expect(sizes.scrollWidth).toBeGreaterThan(sizes.clientWidth);
  const cellBefore = await notesCell.boundingBox();

  await grid.evaluate((element) => { element.scrollLeft = 150; });
  await expect.poll(async () => (await notesCell.boundingBox())?.x).toBe((cellBefore?.x ?? 0) - 150);

  // The heading moved sideways with its column.
  const cellAfter = await notesCell.boundingBox();
  expect((await notesHeading.boundingBox())?.x).toBe(cellAfter?.x);
  // The header stays at the top of the list while it moves sideways.
  await expect(grid.locator('thead')).toBeVisible();
});

test('COL-018 room for both scroll bars is reserved', async ({ page, loginAs }) => {
  await loginAs('jane');
  await page.goto('/tasks');
  const grid = page.locator('[data-list-grid]');
  await expect(grid.locator('thead th').first()).toBeVisible();
  const style = await grid.evaluate((element) => ({
    gutter: getComputedStyle(element).scrollbarGutter,
    overflowX: getComputedStyle(element).overflowX,
  }));
  expect(style.gutter).toBe('stable');
  expect(style.overflowX).toBe('scroll');
  const emptySize = await grid.evaluate((element) => ({ width: element.clientWidth, height: element.clientHeight }));

  // A full page of rows needs the vertical scroll bar, and the list keeps its inner size.
  for (let task = 0; task < 20; task++) {
    await reportUserTask(page.request, { assignee: 'jane' });
  }
  await page.getByRole('button', { name: /^My tasks/ }).click();
  await page.getByRole('button', { name: /^All tasks/ }).click();
  // The list scrolls virtually and draws only the rows near the visible area. The table still says
  // how many rows it has, the header row included.
  await expect(page.getByRole('table', { name: 'All tasks' })).toHaveAttribute('aria-rowcount', '21');
  await expect(rowsOf(page, 'All tasks').first()).toBeVisible();
  const fullSize = await grid.evaluate((element) => ({
    width: element.clientWidth,
    height: element.clientHeight,
    scrolls: element.scrollHeight > element.clientHeight,
  }));
  expect(fullSize.scrolls).toBe(true);
  expect({ width: fullSize.width, height: fullSize.height }).toEqual(emptySize);
});

test('COL-019 no date with a time shows the T', async ({ page, loginAs }) => {
  await loginAs('jane');
  const businessId = newBusinessId();
  const dueDate = '2031-03-04T10:30:00.000Z';
  await reportUserTask(page.request, { businessId, assignee: 'jane', dueDate });

  await page.goto('/tasks');

  const due = rowsOf(page, 'All tasks').filter({ hasText: businessId }).locator('td[data-column="due"] span');
  await due.hover();
  const tooltip = page.getByRole('tooltip');
  const expected = await page.evaluate((value) => {
    const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value));
    const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' }).format(new Date(value));
    return `${date} ${time}`;
  }, dueDate);
  await expect(tooltip).toHaveText(expected);
  expect(await page.locator('main').innerText()).not.toMatch(/\dT\d/);
  expect(await tooltip.innerText()).not.toMatch(/\dT\d/);
});

test('COL-021 each fixed column sorts and filters by its GUI API path', async ({ page, loginAs }) => {
  await loginAs('jane');
  for (const title of ['Bravo', 'Alpha', 'Charlie']) {
    await reportUserTask(page.request, { assignee: 'jane', title: { en: title }, workflowTitle: { en: `${title} case` } });
  }
  const listOf = async (query: object) => page.request.post('/gui/api/v1/usertask', {
    data: { pageNumber: 0, pageSize: 20, mode: 'OpenTasksWithFollowUp', ...query },
  });

  // The paths of the fixed columns of `Q-TASK-COLUMNS` in the GUI API. `fixedColumns.test.ts` proves
  // that the user interface derives exactly these from its columns.
  const pathsOfTheFixedColumns = [
    { column: 'id', sort: 'id', filter: 'id' },
    { column: 'business id', sort: 'businessId', filter: 'businessId' },
    { column: 'case kind', sort: 'workflowTitle.en', filter: 'workflowTitle.en' },
    { column: 'title', sort: 'title.en', filter: 'title.en' },
    { column: 'due', sort: 'dueDate', filter: 'dueDate' },
    { column: 'assignee', sort: 'assignee.sort,assignee.id', filter: 'assignee.fulltext' },
    { column: 'candidate users', sort: 'candidateUsers.sort,candidateUsers.id', filter: 'candidateUsers.fulltext' },
    { column: 'notes', sort: 'note', filter: 'note' },
    { column: 'follow-up', sort: 'followUpDate', filter: 'followUpDate' },
    { column: 'ended', sort: 'endedAt', filter: 'endedAt' },
  ];
  for (const { column, sort, filter } of pathsOfTheFixedColumns) {
    const sorted = await listOf({ sort, sortAscending: true });
    expect(sorted.status(), `sort by the column ${column}`).toBe(200);
    const filtered = await listOf({ searchQueries: [{ path: filter, query: 'a', caseInsensitive: true }] });
    expect(filtered.status(), `filter by the column ${column}`).toBe(200);
  }
  // The case kind is the case title, so it sorts by `workflowTitle` in the language of the user.
  const byCaseKind = await (await listOf({ sort: 'workflowTitle.en', sortAscending: false })).json();
  expect(byCaseKind.userTasks.map((userTask: { title: { en: string } }) => userTask.title.en)).toEqual(['Charlie', 'Bravo', 'Alpha']);
  // A path made up from the heading is refused, as by the cockpit.
  expect((await listOf({ sort: 'caseKind' })).status()).toBe(400);
});

test('TL-033 a failed list keeps toolbar and status line and shows a toast', async ({ page, loginAs }) => {
  await loginAs('jane');
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, assignee: 'jane' });
  await page.route('**/gui/api/v1/usertask', (route) => route.fulfill({ status: 500, body: 'database is down' }));

  await page.goto('/tasks');

  const toast = page.getByRole('alert');
  await expect(toast).toHaveText('The list could not be loaded. Please try again.');
  await expect(toast).not.toContainText('500');
  await expect(toast).not.toContainText('database');
  const table = page.getByRole('table', { name: 'All tasks' });
  await expect(table.locator('thead th').first()).toBeVisible();
  await expect(page.locator('footer[data-status-line]').getByRole('group', { name: 'Show tasks' })).toBeVisible();
  await expect(rowsOf(page, 'All tasks')).toHaveCount(0);

  // The next action that loads the list tries again.
  await page.unroute('**/gui/api/v1/usertask');
  await page.getByRole('button', { name: /^My tasks/ }).click();
  await page.getByRole('button', { name: /^All tasks/ }).click();
  await expect(rowsOf(page, 'All tasks').filter({ hasText: businessId })).toHaveCount(1);
});

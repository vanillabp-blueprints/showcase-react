import type { Page, Request, Response } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from './fixtures/reports.ts';

function newBusinessId() {
  return `B-${randomUUID().slice(0, 8)}`;
}

function listOf(page: Page) {
  return page.locator('table[aria-label="All tasks"]');
}

function rowOf(page: Page, businessId: string) {
  return listOf(page).locator('tbody tr').filter({ hasText: businessId });
}

function searchFieldOf(page: Page) {
  return page.getByRole('toolbar', { name: 'Tools' }).getByRole('combobox', { name: 'Search' });
}

function suggestionsOf(page: Page) {
  return page.getByRole('listbox').getByRole('option');
}

const isAPageOfAllTasks = (request: Request) => request.method() === 'POST' && new URL(request.url()).pathname === '/gui/api/v1/usertask';
const isASuggestionRequest = (request: Request) => request.method() === 'OPTIONS' && new URL(request.url()).pathname === '/gui/api/v1/usertask';

function searchQueriesOf(request: Request) {
  return (request.postDataJSON() as { searchQueries?: Array<{ path?: string; query: string }> }).searchQueries ?? [];
}

// Reports one task per text of the full-text search and waits until the list shows them all.
async function showTasksWithTexts(page: Page, ...texts: string[]) {
  const businessIds: string[] = [];
  for (const detailsFulltextSearch of texts) {
    const businessId = newBusinessId();
    businessIds.push(businessId);
    await reportUserTask(page.request, { businessId, detailsFulltextSearch, candidateGroups: ['LOAN_OFFICERS'] });
  }
  await page.goto('/tasks');
  for (const businessId of businessIds) {
    await expect(rowOf(page, businessId)).toBeVisible();
  }
  return businessIds;
}

let errorsInTheConsole: string[] = [];
// The statuses a test provokes on purpose. Chromium logs each such answer as an error.
let refusalsTheTestExpects: number[] = [];

test.beforeEach(async ({ page, loginAs }) => {
  errorsInTheConsole = [];
  refusalsTheTestExpects = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, the normal answer for a new user.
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

test('SRCH-001 a full-text search with an x button', async ({ page }) => {
  const [anna, bert] = await showTasksWithTexts(page, 'Anna Meier loan', 'Bert Huber loan');

  await searchFieldOf(page).fill('Meier');
  await searchFieldOf(page).press('Enter');
  await expect(rowOf(page, anna)).toBeVisible();
  await expect(rowOf(page, bert)).toHaveCount(0);

  await page.getByRole('button', { name: 'Clear the search' }).click();
  await expect(searchFieldOf(page)).toHaveValue('');
  await expect(rowOf(page, bert)).toBeVisible();
  await expect(rowOf(page, anna)).toBeVisible();

  // The list of the user's own tasks has the same search.
  await page.goto('/my-tasks');
  await expect(searchFieldOf(page)).toBeVisible();
});

test('SRCH-002 suggestions from three characters after 300 ms', async ({ page }) => {
  await showTasksWithTexts(page, 'Meier Meiering loan');
  const suggestionRequests: Array<string | null> = [];
  page.on('request', (request) => {
    if (isASuggestionRequest(request)) {
      suggestionRequests.push(new URL(request.url()).searchParams.get('query'));
    }
  });

  await searchFieldOf(page).pressSequentially('Me');
  await page.waitForTimeout(600);
  expect(suggestionRequests, 'two characters ask for nothing').toEqual([]);

  // Quick keys ask once, for the whole input, and only after the pause.
  await searchFieldOf(page).pressSequentially('ier', { delay: 50 });
  await page.waitForTimeout(150);
  expect(suggestionRequests, 'nothing is asked before the pause is over').toEqual([]);
  await expect(suggestionsOf(page).first()).toBeVisible();
  expect(suggestionRequests).toEqual(['Meier']);
  await expect(suggestionsOf(page)).toHaveText(['Meier', 'Meiering']);
});

test('SRCH-003 at most 20 suggestions in the order of the server', async ({ page }) => {
  const words = Array.from({ length: 25 }, (_, index) => `word${String(index).padStart(2, '0')}`);
  // Some words come more often, so the order of the server is not the alphabetical one.
  await showTasksWithTexts(page, words.join(' '), 'word24 word24 word13', 'word24 word07');

  const answer = page.waitForResponse((response) => isASuggestionRequest(response.request()));
  await searchFieldOf(page).pressSequentially('word');
  const suggestedByTheServer = ((await (await answer).json()) as { result: Array<{ item: string }> }).result.map(({ item }) => item);
  expect(suggestedByTheServer).toHaveLength(21);

  await expect(suggestionsOf(page)).toHaveCount(20);
  await expect(suggestionsOf(page)).toHaveText(suggestedByTheServer.slice(0, 20));
  await expect(suggestionsOf(page).first()).toHaveText('word24');
});

test('SRCH-004 the input goes to the server as typed', async ({ page }) => {
  const [withDot, withoutDot, withBracket] = await showTasksWithTexts(page, 'file a.b', 'file axb', 'call f(x)');

  const pageWithTheDot = page.waitForRequest(isAPageOfAllTasks);
  await searchFieldOf(page).fill('a.b');
  await searchFieldOf(page).press('Enter');
  expect(searchQueriesOf(await pageWithTheDot)).toEqual([{ query: 'a.b', caseInsensitive: true }]);
  await expect(rowOf(page, withoutDot)).toHaveCount(0);
  await expect(rowOf(page, withDot)).toBeVisible();

  const pageWithTheBracket = page.waitForRequest(isAPageOfAllTasks);
  await searchFieldOf(page).fill('(');
  await searchFieldOf(page).press('Enter');
  expect(searchQueriesOf(await pageWithTheBracket)).toEqual([{ query: '(', caseInsensitive: true }]);
  await expect(rowOf(page, withDot)).toHaveCount(0);
  await expect(rowOf(page, withBracket)).toBeVisible();
});

async function filterBusinessId(page: Page, term: string) {
  await page.getByRole('button', { name: 'Filter Business id' }).click();
  const field = page.getByRole('dialog', { name: 'Filter Business id' }).getByRole('textbox');
  await field.fill(term);
  await field.press('Enter');
}

test('SRCH-005 one filter per column path', async ({ page }) => {
  const [first, second] = await showTasksWithTexts(page, 'one', 'two');

  const firstFilter = page.waitForRequest(isAPageOfAllTasks);
  await filterBusinessId(page, first);
  expect(searchQueriesOf(await firstFilter)).toEqual([{ path: 'businessId', query: first, caseInsensitive: true }]);
  await expect(rowOf(page, second)).toHaveCount(0);
  await expect(rowOf(page, first)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filter Business id' })).toHaveAttribute('aria-pressed', 'true');

  // A new term replaces the old one of the column.
  const secondFilter = page.waitForRequest(isAPageOfAllTasks);
  await filterBusinessId(page, second);
  expect(searchQueriesOf(await secondFilter)).toEqual([{ path: 'businessId', query: second, caseInsensitive: true }]);
  await expect(rowOf(page, first)).toHaveCount(0);
  await expect(rowOf(page, second)).toBeVisible();

  const noFilter = page.waitForRequest(isAPageOfAllTasks);
  await page.getByRole('button', { name: 'Filter Business id' }).click();
  await page.getByRole('dialog', { name: 'Filter Business id' }).getByRole('button', { name: 'Remove filter' }).click();
  expect(searchQueriesOf(await noFilter)).toEqual([]);
  await expect(rowOf(page, first)).toBeVisible();
  await expect(rowOf(page, second)).toBeVisible();
});

test('SRCH-006 a button resets all searches and filters', async ({ page }) => {
  const [anna, bert, carl] = await showTasksWithTexts(page, 'Anna loan', 'Bert loan', 'Carl lease');
  const resetButton = page.getByRole('button', { name: 'Reset searches and filters' });
  await expect(resetButton).toBeDisabled();

  await searchFieldOf(page).fill('loan');
  await searchFieldOf(page).press('Enter');
  await expect(rowOf(page, carl)).toHaveCount(0);
  await filterBusinessId(page, anna);
  await expect(rowOf(page, bert)).toHaveCount(0);
  await expect(rowOf(page, anna)).toBeVisible();

  const pageWithoutSearches = page.waitForRequest(isAPageOfAllTasks);
  await resetButton.click();
  expect(searchQueriesOf(await pageWithoutSearches)).toEqual([]);
  await expect(searchFieldOf(page)).toHaveValue('');
  for (const businessId of [anna, bert, carl]) {
    await expect(rowOf(page, businessId)).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Filter Business id' })).toHaveAttribute('aria-pressed', 'false');
  await expect(resetButton).toBeDisabled();
});

function businessIdsInTheList(page: Page) {
  return listOf(page).locator('tbody td[data-column="businessId"]');
}

function headerOf(page: Page, column: string) {
  return listOf(page).locator(`th[data-column="${column}"]`);
}

function sortOf(request: Request) {
  const { sort, sortAscending } = request.postDataJSON() as { sort?: string; sortAscending?: boolean };
  return { sort, sortAscending };
}

// Reports tasks whose business ids end with the given letters and whose due dates follow the order
// of the letters given, so the default order differs from the order of the business ids.
async function showTasksDueInTheOrder(page: Page, ...letters: string[]) {
  const prefix = newBusinessId();
  for (const [index, letter] of letters.entries()) {
    await reportUserTask(page.request, {
      businessId: `${prefix}-${letter}`,
      dueDate: new Date(Date.now() + (index + 1) * 86_400_000).toISOString(),
      candidateGroups: ['LOAN_OFFICERS'],
    });
  }
  await page.goto('/tasks');
  await expect(businessIdsInTheList(page)).toHaveCount(letters.length);
  return (...order: string[]) => order.map((letter) => `${prefix}-${letter}`);
}

test('SRCH-007 a header sorts, turns, then goes back to the default', async ({ page }) => {
  const businessIdsOf = await showTasksDueInTheOrder(page, 'b', 'c', 'a');
  await expect(businessIdsInTheList(page)).toHaveText(businessIdsOf('b', 'c', 'a'));
  const sortButton = headerOf(page, 'businessId').getByRole('button', { name: 'Business id', exact: true });

  const ascending = page.waitForRequest(isAPageOfAllTasks);
  await sortButton.click();
  expect(sortOf(await ascending)).toEqual({ sort: 'businessId', sortAscending: true });
  await expect(businessIdsInTheList(page)).toHaveText(businessIdsOf('a', 'b', 'c'));
  await expect(headerOf(page, 'businessId')).toHaveAttribute('aria-sort', 'ascending');

  const descending = page.waitForRequest(isAPageOfAllTasks);
  await sortButton.click();
  expect(sortOf(await descending)).toEqual({ sort: 'businessId', sortAscending: false });
  await expect(businessIdsInTheList(page)).toHaveText(businessIdsOf('c', 'b', 'a'));
  await expect(headerOf(page, 'businessId')).toHaveAttribute('aria-sort', 'descending');

  const theDefault = page.waitForRequest(isAPageOfAllTasks);
  await sortButton.click();
  expect(sortOf(await theDefault)).toEqual({ sort: undefined, sortAscending: undefined });
  await expect(businessIdsInTheList(page)).toHaveText(businessIdsOf('b', 'c', 'a'));
  await expect(headerOf(page, 'businessId')).not.toHaveAttribute('aria-sort');
});

test('SRCH-008 i18n and person columns sort by their paths', async ({ page }) => {
  const prefix = newBusinessId();
  // The application sorts a person by the last name first: Doe, Officer, Visitor.
  for (const [letter, assignee] of [['a', 'visitor'], ['b', 'jane'], ['c', 'officer']]) {
    await reportUserTask(page.request, { businessId: `${prefix}-${letter}`, assignee, candidateGroups: ['LOAN_OFFICERS'] });
  }
  await page.goto('/tasks');
  await expect(businessIdsInTheList(page)).toHaveCount(3);

  const byTitle = page.waitForRequest(isAPageOfAllTasks);
  await headerOf(page, 'title').getByRole('button', { name: 'Title', exact: true }).click();
  expect(sortOf(await byTitle)).toEqual({ sort: 'title.en', sortAscending: true });

  const byCaseKind = page.waitForRequest(isAPageOfAllTasks);
  await headerOf(page, 'caseKind').getByRole('button', { name: 'Case kind', exact: true }).click();
  expect(sortOf(await byCaseKind)).toEqual({ sort: 'workflowTitle.en', sortAscending: true });

  const byAssignee = page.waitForRequest(isAPageOfAllTasks);
  await headerOf(page, 'assignee').getByRole('button', { name: 'Assignee', exact: true }).click();
  expect(sortOf(await byAssignee)).toEqual({ sort: 'assignee.sort,assignee.id', sortAscending: true });
  await expect(businessIdsInTheList(page)).toHaveText([`${prefix}-b`, `${prefix}-c`, `${prefix}-a`]);
});

test('SRCH-009 only sortable and filterable columns offer it', async ({ page }) => {
  await showTasksWithTexts(page, 'one');

  // Business id sorts and filters.
  await expect(headerOf(page, 'businessId').getByRole('button', { name: 'Business id', exact: true })).toBeVisible();
  await expect(headerOf(page, 'businessId').getByRole('button', { name: 'Filter Business id' })).toBeVisible();
  // A date column sorts, but a text filter would never match a date.
  await expect(headerOf(page, 'due').getByRole('button', { name: 'Due', exact: true })).toBeVisible();
  await expect(headerOf(page, 'due').getByRole('button', { name: 'Filter Due' })).toHaveCount(0);
  // The checkbox and the icon of the candidates leave no room for either.
  await expect(headerOf(page, 'id').getByRole('button')).toHaveCount(0);
  await expect(headerOf(page, 'candidateUsers').getByRole('button')).toHaveCount(0);
});

test('SRCH-026 the search ignores case, click takes a suggestion, Enter the input', async ({ page }) => {
  const [anna, bert] = await showTasksWithTexts(page, 'Anna MEIER loan', 'Bert Huber loan');

  await searchFieldOf(page).fill('meier');
  await searchFieldOf(page).press('Enter');
  await expect(rowOf(page, bert)).toHaveCount(0);
  await expect(rowOf(page, anna)).toBeVisible();

  await searchFieldOf(page).fill('');
  await searchFieldOf(page).pressSequentially('hub');
  const pageOfTheSuggestion = page.waitForRequest(isAPageOfAllTasks);
  await suggestionsOf(page).filter({ hasText: 'Huber' }).click();
  expect(searchQueriesOf(await pageOfTheSuggestion)).toEqual([{ query: 'Huber', caseInsensitive: true }]);
  await expect(searchFieldOf(page)).toHaveValue('Huber');
  await expect(rowOf(page, anna)).toHaveCount(0);
  await expect(rowOf(page, bert)).toBeVisible();

  // With the suggestions open, the Enter key still takes what was typed.
  await searchFieldOf(page).fill('');
  await searchFieldOf(page).pressSequentially('loa');
  await expect(suggestionsOf(page).first()).toHaveText('loan');
  const pageOfTheInput = page.waitForRequest(isAPageOfAllTasks);
  await searchFieldOf(page).press('Enter');
  expect(searchQueriesOf(await pageOfTheInput)).toEqual([{ query: 'loa', caseInsensitive: true }]);
  await expect(rowOf(page, anna)).toBeVisible();
  await expect(rowOf(page, bert)).toBeVisible();
});

test('SRCH-027 a new sort or search loads again with a new timestamp', async ({ page }) => {
  await reportUserTask(page.request, { businessId: newBusinessId(), detailsFulltextSearch: 'Meier loan', candidateGroups: ['LOAN_OFFICERS'] });
  const timestampOf = async (answer: Promise<Response>) => {
    const response = await answer;
    expect(new URL(response.url()).searchParams.get('initialTimestamp'), 'a new start sends no timestamp').toBeNull();
    return ((await response.json()) as { serverTimestamp: string }).serverTimestamp;
  };
  const suggestionsSendTheTimestamp = async (timestamp: string) => {
    const suggestionRequest = page.waitForRequest(isASuggestionRequest);
    await searchFieldOf(page).fill('');
    await searchFieldOf(page).pressSequentially('Mei');
    expect(new URL((await suggestionRequest).url()).searchParams.get('initialTimestamp')).toBe(timestamp);
    await searchFieldOf(page).fill('');
  };
  const isAPageAnswer = (response: Response) => isAPageOfAllTasks(response.request());

  const firstAnswer = page.waitForResponse(isAPageAnswer);
  await page.goto('/tasks');
  const firstTimestamp = await timestampOf(firstAnswer);
  await suggestionsSendTheTimestamp(firstTimestamp);

  const sortedAnswer = page.waitForResponse(isAPageAnswer);
  await headerOf(page, 'businessId').getByRole('button', { name: 'Business id', exact: true }).click();
  const sortedTimestamp = await timestampOf(sortedAnswer);
  expect(sortedTimestamp > firstTimestamp).toBe(true);
  await suggestionsSendTheTimestamp(sortedTimestamp);

  const searchedAnswer = page.waitForResponse(isAPageAnswer);
  await searchFieldOf(page).fill('loan');
  await searchFieldOf(page).press('Enter');
  const searchedTimestamp = await timestampOf(searchedAnswer);
  expect(searchedTimestamp > sortedTimestamp).toBe(true);
});

test('SRCH-033 the search stands in the toolbar after the tools', async ({ page }) => {
  await showTasksWithTexts(page, 'one');
  const toolbar = page.getByRole('toolbar', { name: 'Tools' });
  const toolbarBox = (await toolbar.boundingBox())!;
  const lastTool = toolbar.getByRole('button', { name: 'Reset searches and filters' });
  const lastToolBox = (await lastTool.boundingBox())!;
  const searchBox = (await page.locator('[data-list-toolbar] .MuiAutocomplete-root').boundingBox())!;

  // After the tools, on the same line, and up to the right end of the toolbar.
  expect(searchBox.x).toBeGreaterThanOrEqual(lastToolBox.x + lastToolBox.width);
  expect(Math.abs(searchBox.y + searchBox.height / 2 - (lastToolBox.y + lastToolBox.height / 2))).toBeLessThan(8);
  expect(toolbarBox.x + toolbarBox.width - (searchBox.x + searchBox.width)).toBeLessThanOrEqual(16);

  await page.goto('/my-tasks');
  await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('combobox', { name: 'Search' })).toBeVisible();
});

test('SRCH-034 a refused sort shows the text and falls back', async ({ page }) => {
  const businessIdsOf = await showTasksDueInTheOrder(page, 'b', 'c', 'a');
  // No column of the cockpit sends a sort the server refuses. So the test answers a sorted page as
  // the cockpit answers a sort over two fields that each hold a list.
  const refusal = "The request is not valid: 'sort' may name only one of the fields 'candidateGroups' and 'candidateUsers' at a time, because each of them holds a list.";
  refusalsTheTestExpects = [400];
  await page.route('**/gui/api/v1/usertask', (route) => {
    const isSorted = route.request().method() === 'POST' && (route.request().postDataJSON() as { sort?: string }).sort !== undefined;
    return isSorted ? route.fulfill({ status: 400, contentType: 'text/plain', body: refusal }) : route.fallback();
  });

  const pageInTheDefaultOrder = page.waitForRequest((request) => isAPageOfAllTasks(request) && sortOf(request).sort === undefined);
  await headerOf(page, 'businessId').getByRole('button', { name: 'Business id', exact: true }).click();
  await pageInTheDefaultOrder;

  await expect(page.locator('[data-action-toast]')).toContainText(refusal);
  await expect(businessIdsInTheList(page)).toHaveText(businessIdsOf('b', 'c', 'a'));
  await expect(listOf(page).locator('th[aria-sort]')).toHaveCount(0);
  await expect(page.getByText('The list could not be loaded.')).toHaveCount(0);
});

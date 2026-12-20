import type { Page, Request } from '@playwright/test';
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

test.beforeEach(async ({ page, loginAs }) => {
  errorsInTheConsole = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, the normal answer for a new user.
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

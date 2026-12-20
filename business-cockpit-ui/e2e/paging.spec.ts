import type { Page } from '@playwright/test';
import { expect, test } from './fixtures/login.ts';
import {
  drawnRows,
  indexesOfTheDrawnRows,
  listGrid,
  oneMegabyte,
  pageSize,
  pagesInTheWindow,
  recordListRequests,
  scrollFromTopToBottom,
  scrollToTheRow,
  usedHeapAfterGarbageCollection,
  waitUntilEveryRowHasItsData,
} from './fixtures/lists.ts';
import { forgetAllUserTasksAndCases, reportBulkData } from './fixtures/reports.ts';

// The data of the interview: 30,000 tasks of four simulated modules, open ones and closed ones.
const openTasks = 30_000;
const closedTasks = 30_000;
// `Q-MEMORY-LIMIT`
const memoryLimit = 150 * oneMegabyte;

function primaryFilters(page: Page) {
  return page.getByRole('group', { name: 'Show tasks' });
}

// Chooses a language in the menu and closes the menu again.
async function chooseLanguage(page: Page, nameOfTheLanguage: string) {
  // The burger icon is the last button of the header, whatever its label in the language.
  await page.getByRole('banner').getByRole('button').last().click();
  await page.getByRole('navigation').getByRole('button', { name: nameOfTheLanguage }).click();
  await page.keyboard.press('Escape');
}

function pageOf(rowIndex: number) {
  return Math.floor(rowIndex / pageSize);
}

function numbersFrom(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

test.beforeEach(async ({ page, loginAs }) => {
  await forgetAllUserTasksAndCases(page.request);
  await reportBulkData(page.request, openTasks, closedTasks);
  await loginAs('jane');
});

test.afterAll(async ({ request }) => {
  // The next tests read short lists.
  await forgetAllUserTasksAndCases(request);
});

test('SRCH-010 the list holds a window of pages around the visible area', async ({ page }) => {
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  await scrollToTheRow(page, 15_000);
  await waitUntilEveryRowHasItsData(page);

  // Only the rows near the visible area exist in the page.
  const drawn = await indexesOfTheDrawnRows(page);
  expect(drawn.length).toBeLessThan(60);
  expect(drawn[0]).toBeGreaterThan(14_900);
  // The window holds the pages of the drawn rows and one page ahead above and below. The first
  // pages, far away now, are dropped.
  const expectedPages = numbersFrom(pageOf(drawn[0]) - 1, pageOf(drawn[drawn.length - 1]) + 1);
  await expect.poll(() => pagesInTheWindow(page)).toEqual(expectedPages);
  expect(await pagesInTheWindow(page)).not.toContain(0);
});

test('SRCH-011 every request after the first sends initialTimestamp', async ({ page }) => {
  const requests = recordListRequests(page);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await listGrid(page).hover();
  for (let turn = 0; turn < 10; turn++) {
    await page.mouse.wheel(0, 200);
  }
  await waitUntilEveryRowHasItsData(page);
  await scrollToTheRow(page, 20_000);
  await waitUntilEveryRowHasItsData(page);

  expect(requests.length).toBeGreaterThan(3);
  const [first, ...further] = requests;
  expect(first.initialTimestamp).toBeNull();
  const startedAt = await first.serverTimestamp;
  expect(startedAt).toBeTruthy();
  for (const request of further) {
    expect(request.initialTimestamp, `page ${request.pageNumber}`).toBe(startedAt);
  }
});

test('SRCH-012 every request sets pageSize 20 and the primary filter', async ({ page }) => {
  const requests = recordListRequests(page);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await scrollToTheRow(page, 5_000);
  await waitUntilEveryRowHasItsData(page);
  const requestsOfTheDefaultFilter = requests.length;

  await primaryFilters(page).getByRole('button', { name: /^Closed/ }).click();
  await waitUntilEveryRowHasItsData(page);
  await scrollToTheRow(page, 5_000);
  await waitUntilEveryRowHasItsData(page);

  expect(requestsOfTheDefaultFilter).toBeGreaterThan(1);
  expect(requests.length).toBeGreaterThan(requestsOfTheDefaultFilter + 1);
  requests.forEach((request, index) => {
    expect(request.pageSize).toBe(20);
    expect(request.mode).toBe(index < requestsOfTheDefaultFilter ? 'OpenTasksWithoutFollowUp' : 'ClosedTasksOnly');
  });
});

for (const [label, nameOfTheButton] of [
  ['Open', /^Open/],
  ['All open', /^All open/],
  ['Closed', /^Closed/],
] as const) {
  test(`SRCH-013 the heap stays below 150 MB after 30,000 tasks for each primary filter: ${label}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'The Chrome DevTools Protocol exists in Chromium only.');
    test.setTimeout(180_000);
    await page.goto('/tasks');
    await primaryFilters(page).getByRole('button', { name: nameOfTheButton }).click();
    await expect(primaryFilters(page).getByRole('button', { name: nameOfTheButton })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('table', { name: 'All tasks' })).toHaveAttribute('aria-rowcount', String(openTasks + 1));
    await waitUntilEveryRowHasItsData(page);

    await scrollFromTopToBottom(page, openTasks);

    await expect(drawnRows(page).last()).toHaveAttribute('aria-rowindex', String(openTasks + 1));
    const usedHeap = await usedHeapAfterGarbageCollection(page);
    console.log(`The used heap after scrolling through the list "${label}" is ${(usedHeap / oneMegabyte).toFixed(1)} MB.`);
    expect(usedHeap).toBeLessThan(memoryLimit);
  });
}

test('SRCH-014 a taller list holds more rows in its window', async ({ page }) => {
  const rowsInTheWindowAtTheHeight = async (height: number) => {
    await page.setViewportSize({ width: 1280, height });
    await page.goto('/tasks');
    await waitUntilEveryRowHasItsData(page);
    await scrollToTheRow(page, 10_000);
    await waitUntilEveryRowHasItsData(page);
    const drawn = await indexesOfTheDrawnRows(page);
    await expect.poll(() => pagesInTheWindow(page)).toEqual(numbersFrom(pageOf(drawn[0]) - 1, pageOf(drawn[drawn.length - 1]) + 1));
    return (await pagesInTheWindow(page)).length * pageSize;
  };

  const rowsOfAShortArea = await rowsInTheWindowAtTheHeight(500);
  const rowsOfATallArea = await rowsInTheWindowAtTheHeight(2_000);

  expect(rowsOfATallArea).toBeGreaterThan(rowsOfAShortArea);
});

test('I18N-007 counts use the separators of the language', async ({ page }) => {
  await page.goto('/tasks');
  const openFilter = primaryFilters(page).getByRole('button', { name: /^Open/ });
  const toggleOfAllTasks = page.getByRole('banner').getByRole('button', { name: /^All tasks/ });
  await expect(openFilter).toHaveText('Open (30,000)');
  await expect(toggleOfAllTasks).toHaveText('All tasks (30,000)');

  // A switch of the language changes the numbers at once, without a reload.
  await chooseLanguage(page, 'Deutsch');

  const openFilterInGerman = page.getByRole('group', { name: 'Aufgaben zeigen' }).getByRole('button', { name: /^Offen/ });
  await expect(openFilterInGerman).toHaveText('Offen (30.000)');
  await expect(page.getByRole('banner').getByRole('button', { name: /^Alle Aufgaben/ })).toHaveText('Alle Aufgaben (30.000)');
});

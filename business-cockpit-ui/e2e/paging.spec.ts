import type { Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './fixtures/login.ts';
import {
  capNotice,
  dragTheScrollBarToTheEnd,
  drawnRows,
  expectWithinTenPercent,
  indexesOfTheDrawnRows,
  listGrid,
  longFramesCounted,
  memoryAfterGarbageCollection,
  oneMegabyte,
  pageSize,
  pagesInTheWindow,
  placeholders,
  pretendEveryCountIs,
  pretendTheTaskListHas,
  recordListRequests,
  rowHeight,
  scrollFromTopToBottom,
  scrollTo,
  scrollToTheRow,
  startCountingLongFrames,
  textOfTheCapNotice,
  turnTheWheel,
  usedHeapAfterGarbageCollection,
  visiblePlaceholders,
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

test('SRCH-015 scrolling up and down shows no empty rows', async ({ page }) => {
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await scrollToTheRow(page, 12_000);
  await waitUntilEveryRowHasItsData(page);

  // Down and up, a few rows at a time, looking at the visible rows after each turn of the wheel.
  const emptyRowsSeen: number[] = [];
  await listGrid(page).hover();
  for (const direction of [1, -1, 1, -1]) {
    for (let turn = 0; turn < 25; turn++) {
      await page.mouse.wheel(0, direction * 3 * rowHeight);
      await page.waitForTimeout(40);
      emptyRowsSeen.push(await visiblePlaceholders(page));
    }
  }

  expect(emptyRowsSeen.filter((emptyRows) => emptyRows > 0)).toEqual([]);
});

test('SRCH-016 ten seconds of wheel scrolling has few long frames and no placeholder', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'long-animation-frame exists in Chromium only.');
  test.setTimeout(60_000);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await startCountingLongFrames(page);

  // About ten seconds of reading: three rows every 50 ms, looking at the visible rows each time.
  const emptyRowsSeen: number[] = [];
  await listGrid(page).hover();
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    await page.mouse.wheel(0, 3 * rowHeight);
    await page.waitForTimeout(50);
    emptyRowsSeen.push(await visiblePlaceholders(page));
  }

  expect(emptyRowsSeen.filter((emptyRows) => emptyRows > 0)).toEqual([]);
  const longFrames = await longFramesCounted(page);
  console.log(`Ten seconds of wheel scrolling had ${longFrames} frames longer than 50 ms.`);
  expect(longFrames).toBeLessThanOrEqual(5);

  // A fast drag may show placeholders, but each one gets its data soon after the scrolling stops.
  await scrollTo(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await dragTheScrollBarToTheEnd(page);
  await expect(placeholders(page)).toHaveCount(0, { timeout: 3_000 });
  await expect(drawnRows(page).last()).toHaveAttribute('aria-rowindex', String(openTasks + 1));
});

test('SRCH-017 down and up three times keeps heap and DOM within 10 %', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The Chrome DevTools Protocol exists in Chromium only.');
  test.setTimeout(180_000);
  // The whole list is scrolled slowly, row by row, so it is a list of 2,000 tasks.
  const numberOfTasks = 2_000;
  await forgetAllUserTasksAndCases(page.request);
  await reportBulkData(page.request, numberOfTasks, 0);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const heightOfAllRows = numberOfTasks * rowHeight;

  const downAndUpSlowlyAndThenFast = async () => {
    for (const direction of [1, -1]) {
      await turnTheWheel(page, Math.ceil(heightOfAllRows / 400), direction * 400, 10);
    }
    await waitUntilEveryRowHasItsData(page);
    for (const direction of [1, -1]) {
      await turnTheWheel(page, Math.ceil(heightOfAllRows / 8_000), direction * 8_000, 0);
    }
    await waitUntilEveryRowHasItsData(page);
  };

  await downAndUpSlowlyAndThenFast();
  const afterTheFirstTime = await memoryAfterGarbageCollection(page);
  await downAndUpSlowlyAndThenFast();
  const afterTheSecondTime = await memoryAfterGarbageCollection(page);
  await downAndUpSlowlyAndThenFast();
  const afterTheThirdTime = await memoryAfterGarbageCollection(page);
  console.log('Memory after scrolling down and up once, twice and three times:', afterTheFirstTime, afterTheSecondTime, afterTheThirdTime);

  expectWithinTenPercent(afterTheSecondTime, afterTheFirstTime, 'after the second time');
  expectWithinTenPercent(afterTheThirdTime, afterTheFirstTime, 'after the third time');
});

test('SRCH-018 leaving the list again frees heap and DOM', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The Chrome DevTools Protocol exists in Chromium only.');
  test.setTimeout(120_000);
  const header = page.getByRole('banner');
  const openTheListAndScrollThroughIt = async () => {
    await header.getByRole('button', { name: /^All tasks/ }).click();
    await waitUntilEveryRowHasItsData(page);
    await scrollFromTopToBottom(page, openTasks);
  };
  // The user leaves the list inside the page, by the toggle in the header, never by a reload. The
  // case list takes its place; it holds no rows, because the bulk data has user tasks only.
  const leaveTheList = async () => {
    await header.getByRole('button', { name: /^Cases/ }).click();
    await expect(page.getByRole('table', { name: 'Cases' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'All tasks' })).toHaveCount(0);
  };
  await page.goto('/workflows');

  // The first visit loads code that stays on purpose, so the base is the memory after leaving once.
  await openTheListAndScrollThroughIt();
  await leaveTheList();
  const afterLeavingOnce = await memoryAfterGarbageCollection(page);
  await openTheListAndScrollThroughIt();
  await leaveTheList();
  const afterLeavingAgain = await memoryAfterGarbageCollection(page);
  console.log('Memory after leaving the list once and again:', afterLeavingOnce, afterLeavingAgain);

  expectWithinTenPercent(afterLeavingAgain, afterLeavingOnce, 'after leaving the list again');
});

test('SRCH-019 jumps of the scroll bar fill every row within 3 seconds', async ({ page }) => {
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  for (const share of [0.37, 0.71, 0.12]) {
    await listGrid(page).evaluate((grid, part) => {
      grid.scrollTop = (grid.scrollHeight - grid.clientHeight) * part;
    }, share);
    const expectedRow = Math.floor(openTasks * share);
    const jumpedAt = Date.now();
    // The list draws the rows of the new place first, then they get their data.
    await expect
      .poll(async () => Math.abs((await indexesOfTheDrawnRows(page))[0] - expectedRow), { timeout: 3_000 })
      .toBeLessThan(100);
    await expect(placeholders(page), `the rows at ${share * 100} %`).toHaveCount(0, { timeout: 3_000 });
    expect(Date.now() - jumpedAt, `the time until the rows at ${share * 100} % have their data`).toBeLessThan(3_000);
  }
});

test('SRCH-020 a fast drag asks only for the pages where it stops', async ({ page }) => {
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const requests = recordListRequests(page);

  await dragTheScrollBarToTheEnd(page);
  await waitUntilEveryRowHasItsData(page);

  const windowWhereItStopped = await pagesInTheWindow(page);
  const pagesAsked = requests.map(({ pageNumber }) => pageNumber).sort((first, second) => first - second);
  expect(pagesAsked).toEqual(windowWhereItStopped);
});

test('SRCH-021 no page is asked again while on its way or in the window', async ({ page }) => {
  // Slow answers, so pages are on their way while the user scrolls on.
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.fallback();
  });
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const requests = recordListRequests(page);
  const countRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/count')) {
      countRequests.push(request.url());
    }
  });

  // Down and up again within a few pages, faster than the answers come.
  await turnTheWheel(page, 10, 3 * rowHeight, 30);
  await turnTheWheel(page, 10, -3 * rowHeight, 30);
  await turnTheWheel(page, 10, 3 * rowHeight, 30);
  await waitUntilEveryRowHasItsData(page);

  // A page may be asked again only after the answer to the first request has come.
  expect(requests.length).toBeGreaterThan(2);
  requests.forEach((request, index) => {
    const earlierOfTheSamePage = requests.slice(0, index).filter(({ pageNumber }) => pageNumber === request.pageNumber);
    for (const earlier of earlierOfTheSamePage) {
      expect(earlier.answeredAt, `page ${request.pageNumber} was asked again while on its way`).toBeLessThanOrEqual(request.sentAt);
    }
  });

  // A small move asks for no page of the window.
  await scrollToTheRow(page, 9_000);
  await waitUntilEveryRowHasItsData(page);
  const windowBefore = await pagesInTheWindow(page);
  const requestsBefore = requests.length;
  await scrollToTheRow(page, 9_005);
  await waitUntilEveryRowHasItsData(page);
  const pagesAskedAfterTheMove = requests.slice(requestsBefore).map(({ pageNumber }) => pageNumber);
  expect(pagesAskedAfterTheMove.filter((pageNumber) => windowBefore.includes(pageNumber))).toEqual([]);
  // The answer to a page starts no other request, for example no count.
  expect(countRequests).toEqual([]);
});

test('SRCH-022 a list over 100,000 entries lists only that many and counts the total', async ({ page }) => {
  await pretendTheTaskListHas(page, 150_000, openTasks);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  await expect(page.getByRole('table', { name: 'All tasks' })).toHaveAttribute('aria-rowcount', '100001');
  await expect(primaryFilters(page).getByRole('button', { name: /^Open/ })).toHaveText('Open (150,000)');
  await listGrid(page).evaluate((grid) => {
    grid.scrollTop = grid.scrollHeight;
  });
  await waitUntilEveryRowHasItsData(page);
  await expect(drawnRows(page).last()).toHaveAttribute('aria-rowindex', '100001');
});

test('SRCH-023 only a capped list shows the notice row', async ({ page }) => {
  // A list below the limit ends with its last entry.
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  await expect(drawnRows(page).last()).toHaveAttribute('aria-rowindex', String(openTasks + 1));
  await expect(capNotice(page)).toHaveCount(0);

  // A capped list shows the notice after its last entry.
  await pretendTheTaskListHas(page, 150_000, openTasks);
  await page.reload();
  await waitUntilEveryRowHasItsData(page);
  await expect(capNotice(page)).toHaveCount(0);
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  const notice = capNotice(page);
  await expect(notice).toBeInViewport();
  await expect(notice).toHaveText(textOfTheCapNotice);
  const lastEntry = drawnRows(page).last();
  await expect(lastEntry).toHaveAttribute('aria-rowindex', '100001');
  expect(await notice.evaluate((row) => row.previousElementSibling?.getAttribute('aria-rowindex'))).toBe('100001');
  // It spans all columns.
  const columns = await page.getByRole('table', { name: 'All tasks' }).locator('thead th').count();
  await expect(notice.locator('td')).toHaveAttribute('colspan', String(columns));
  // It cannot be selected, and a click or a double click opens nothing.
  await expect(notice.getByRole('checkbox')).toHaveCount(0);
  await expect(notice).not.toHaveAttribute('aria-selected');
  const address = page.url();
  await notice.click();
  await notice.dblclick();
  expect(page.url()).toBe(address);
  await expect(notice).toBeVisible();
});

test('SRCH-024 a count above the cap shows the notice on mouse-over', async ({ page }) => {
  await pretendTheTaskListHas(page, 150_000, openTasks);
  await pretendEveryCountIs(page, 250_000);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  // The count of the chosen primary filter, the counts of the other filters, and the toggle of the
  // header.
  const countsAboveTheCap = [
    primaryFilters(page).getByRole('button', { name: /^Open \(150,000\)/ }),
    primaryFilters(page).getByRole('button', { name: /^All open \(250,000\)/ }),
    page.getByRole('banner').getByRole('button', { name: /^All tasks \(250,000\)/ }),
  ];
  for (const count of countsAboveTheCap) {
    await count.locator('span').first().hover();
    await expect(page.getByRole('tooltip')).toHaveText(textOfTheCapNotice);
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  }
});

test('SRCH-024 a count at or below the cap shows no notice on mouse-over', async ({ page }) => {
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await primaryFilters(page).getByRole('button', { name: /^Open \(30,000\)/ }).locator('span').first().hover();
  await page.waitForTimeout(500);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
});

test('SRCH-025 with 1,000,000 entries the wheel scrolling of SRCH-016 still passes', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'long-animation-frame exists in Chromium only.');
  test.setTimeout(60_000);
  await pretendTheTaskListHas(page, 1_000_000, openTasks);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await scrollToTheRow(page, 50_000);
  await waitUntilEveryRowHasItsData(page);
  await startCountingLongFrames(page);

  const emptyRowsSeen: number[] = [];
  await listGrid(page).hover();
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    await page.mouse.wheel(0, 3 * rowHeight);
    await page.waitForTimeout(50);
    emptyRowsSeen.push(await visiblePlaceholders(page));
  }

  expect(emptyRowsSeen.filter((emptyRows) => emptyRows > 0)).toEqual([]);
  expect(await longFramesCounted(page)).toBeLessThanOrEqual(5);
  await scrollTo(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await dragTheScrollBarToTheEnd(page);
  await expect(placeholders(page)).toHaveCount(0, { timeout: 3_000 });
});

test('SRCH-025 with 1,000,000 entries the user reaches the notice row', async ({ page }) => {
  await pretendTheTaskListHas(page, 1_000_000, openTasks);
  // The list is opened fresh and then scrolled to its end, see the note on Chromium in the skill.
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);

  await expect(capNotice(page)).toBeInViewport();
  await expect(primaryFilters(page).getByRole('button', { name: /^Open/ })).toHaveText('Open (1,000,000)');
});

test('SRCH-028 the loading sign shows on the first load only', async ({ page }) => {
  // Every answer takes a while, so a loading sign would be seen.
  await page.route(/\/gui\/api\/v1\/usertask(\?.*)?$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fallback();
  });
  await page.goto('/tasks');
  const loadingSign = page.getByRole('progressbar', { name: 'The list is loading' });
  await expect(loadingSign).toBeVisible();
  await waitUntilEveryRowHasItsData(page);
  await expect(loadingSign).toHaveCount(0);

  // Loading more pages shows the placeholders of the rows, never the loading sign.
  const requests = recordListRequests(page);
  await scrollToTheRow(page, 10_000);
  await expect(placeholders(page).first()).toBeVisible();
  await expect(loadingSign).toHaveCount(0);
  await waitUntilEveryRowHasItsData(page);
  await expect(loadingSign).toHaveCount(0);
  expect(requests.length).toBeGreaterThan(0);
});

test('I18N-007 the number in the notice of a capped list uses the separators of the language', async ({ page }) => {
  await pretendTheTaskListHas(page, 150_000, openTasks);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  await expect(capNotice(page)).toContainText('the first 100,000 entries');

  await chooseLanguage(page, 'Deutsch');

  await expect(capNotice(page)).toContainText('die ersten 100.000 Einträge');
});

// The sources of the user interface, without the generated client and the tests.
function sourcesOfTheUserInterface() {
  const folder = join(import.meta.dirname, '..', 'packages', 'ui', 'src');
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('generated') && !file.endsWith('.test.ts'))
    .map((file) => ({ file: file.replaceAll('\\', '/'), text: readFileSync(join(folder, file), 'utf8') }));
}

test('SRCH-030 the cap is one constant and requests go into a queue', () => {
  const sources = sourcesOfTheUserInterface();
  const textOf = (file: string) => sources.find((source) => source.file === file)?.text ?? '';

  // The cap is one named constant in a file of its own, and no other file holds the number.
  expect(sources.filter(({ text }) => /export const MAX_LIST_ENTRIES\b/.test(text)).map(({ file }) => file)).toEqual(['lists/listLimits.ts']);
  expect(sources.filter(({ text }) => /\b100_?000\b/.test(text)).map(({ file }) => file)).toEqual(['lists/listLimits.ts']);
  // The window of every list reads it, and every list loads through the window.
  expect(textOf('lists/window/pageWindow.ts')).toMatch(/import \{[^}]*MAX_LIST_ENTRIES[^}]*\} from '\.\.\/listLimits'/);
  expect(textOf('lists/useListPage.ts')).toContain('new PageWindow<Row>(');

  // A request for a page goes into a queue, never into a value that keeps only its latest state.
  expect(textOf('lists/window/pageRequests.ts')).toMatch(/private readonly queue: number\[\] = \[\]/);
  expect(textOf('lists/window/pageWindow.ts')).toContain('new PageRequests()');

  // The window outlives no list: the list closes it when it goes, and closing frees its rows.
  expect(textOf('lists/useListPage.ts')).toMatch(/return \(\) => pageWindow\?\.close\(\);/);
  expect(textOf('lists/window/pageWindow.ts')).toMatch(/close\(\) \{[^}]*this\.pages = new Map\(\);/);
});

test('SRCH-032 the scroll bar is sized from the capped total', async ({ page }) => {
  const heightOf = async () =>
    listGrid(page).evaluate((grid) => ({
      ofAllRows: grid.scrollHeight - (grid.querySelector('thead')?.getBoundingClientRect().height ?? 0),
      ofEachDrawnRow: [...grid.querySelectorAll('tbody tr')].map((row) => row.getBoundingClientRect().height),
    }));

  // Below the limit: one fixed row height per entry.
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);
  const belowTheLimit = await heightOf();
  expect(belowTheLimit.ofAllRows).toBe(openTasks * rowHeight);
  expect(new Set(belowTheLimit.ofEachDrawnRow)).toEqual(new Set([rowHeight]));

  // Above the limit: the limit, and one row for the notice.
  await pretendTheTaskListHas(page, 1_000_000, openTasks);
  await page.reload();
  await waitUntilEveryRowHasItsData(page);
  expect((await heightOf()).ofAllRows).toBe((100_000 + 1) * rowHeight);
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
  const atTheEnd = await heightOf();
  expect(new Set(atTheEnd.ofEachDrawnRow)).toEqual(new Set([rowHeight]));
  await expect(capNotice(page)).toBeInViewport();
});

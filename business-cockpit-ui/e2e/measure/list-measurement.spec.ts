// The measurement of every list. Anyone can run it again, see README.md in this folder. It scrolls
// the way users do and writes down, after a forced garbage collection, what the page holds and what
// it asked the server. The values go into a table on the console and into a JSON file attached to
// the test.

import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures/login.ts';
import {
  dragTheScrollBar,
  listGrid,
  memoryAfterGarbageCollection,
  oneMegabyte,
  recordListRequests,
  rowHeight,
  scrollTo,
  turnTheWheel,
  visiblePlaceholders,
  waitUntilEveryRowHasItsData,
} from '../fixtures/lists.ts';
import { forgetAllUserTasksAndCases, reportBulkData } from '../fixtures/reports.ts';

// The data of the memory test: 30,000 open and 30,000 closed tasks of four simulated modules.
const openTasks = 30_000;
const closedTasks = 30_000;
// `Q-MEMORY-LIMIT`
const memoryLimit = 150 * oneMegabyte;

interface ValueOfAStep {
  step: string;
  heapInMegabytes: number;
  domNodes: number;
  eventListeners: number;
  pageRequests: number;
  pagesAsked: string;
  emptyRowsAtOnce: number;
  emptyRowsAfterThreeSeconds: number;
}

// Each list that scrolls through many rows, with the toggle button of the header that opens it.
const lists = [
  { name: 'All tasks', button: /^All tasks/ },
  { name: 'My tasks', button: /^My tasks/ },
];

// The pages a list asked for, in short: single pages and ranges, for example `0-3, 700-703`.
function inShort(pageNumbers: number[]) {
  const sorted = [...new Set(pageNumbers)].sort((first, second) => first - second);
  const ranges: string[] = [];
  for (let index = 0; index < sorted.length; index++) {
    const first = sorted[index];
    while (index + 1 < sorted.length && sorted[index + 1] === sorted[index] + 1) {
      index++;
    }
    ranges.push(first === sorted[index] ? `${first}` : `${first}-${sorted[index]}`);
  }
  return ranges.join(', ');
}

async function heightOfTheList(page: Page) {
  return listGrid(page).evaluate((grid) => grid.scrollHeight - grid.clientHeight);
}

test.beforeEach(async ({ page, loginAs }) => {
  await forgetAllUserTasksAndCases(page.request);
  await reportBulkData(page.request, openTasks, closedTasks);
  await loginAs('jane');
});

test.afterAll(async ({ request }) => {
  await forgetAllUserTasksAndCases(request);
});

for (const list of lists) {
  test(`SRCH-031 every list has a measurement anyone can run again: ${list.name}`, async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'The Chrome DevTools Protocol exists in Chromium only.');
    test.setTimeout(420_000);
    const header = page.getByRole('banner');
    const requests = recordListRequests(page);
    const values: ValueOfAStep[] = [];
    let requestsBefore = 0;

    const writeDown = async (step: string) => {
      const emptyRowsAtOnce = await visiblePlaceholders(page);
      await page.waitForTimeout(3_000);
      const emptyRowsAfterThreeSeconds = await visiblePlaceholders(page);
      const memory = await memoryAfterGarbageCollection(page);
      const requestsOfTheStep = requests.slice(requestsBefore);
      requestsBefore = requests.length;
      values.push({
        step,
        heapInMegabytes: Math.round((memory.usedHeap / oneMegabyte) * 10) / 10,
        domNodes: memory.domNodes,
        eventListeners: memory.eventListeners,
        pageRequests: requestsOfTheStep.length,
        pagesAsked: inShort(requestsOfTheStep.map(({ pageNumber }) => pageNumber)),
        emptyRowsAtOnce,
        emptyRowsAfterThreeSeconds,
      });
    };
    const openTheList = async () => {
      await header.getByRole('button', { name: list.button }).click();
      await expect(page.getByRole('table', { name: list.name })).toBeVisible();
      await waitUntilEveryRowHasItsData(page);
    };
    const goToAnotherScreenAndBack = async () => {
      await header.getByRole('button', { name: /^Cases/ }).click();
      await expect(page.getByRole('table', { name: 'Cases' })).toBeVisible();
      await expect(page.getByRole('table', { name: list.name })).toHaveCount(0);
      await openTheList();
    };

    // 1. The list has loaded.
    await page.goto('/workflows');
    await openTheList();
    await writeDown('loaded');

    // 2. Slowly to the end and back up, with the mouse wheel: 15 rows a turn, so each turn stays next
    //    to the window and its pages load at once, as while reading.
    const height = await heightOfTheList(page);
    const slowTurn = 15 * rowHeight;
    const turnsToTheEnd = Math.ceil(height / slowTurn);
    await turnTheWheel(page, turnsToTheEnd, slowTurn, 0);
    await writeDown('slowly to the end');
    await turnTheWheel(page, turnsToTheEnd, -slowTurn, 0);
    await writeDown('slowly back up');

    // 3. Fast to the end and back up, with a drag of the scroll bar.
    await dragTheScrollBar(page, 1);
    await writeDown('fast to the end');
    await dragTheScrollBar(page, 0);
    await writeDown('fast back up');

    // 4. Jumps of the scroll bar.
    for (const share of [0.37, 0.71, 0.12]) {
      await scrollTo(page, height * share);
      await writeDown(`jump to ${share * 100} %`);
    }

    // 5. Another screen and back to the list, twice.
    await goToAnotherScreenAndBack();
    await writeDown('back from another screen, first time');
    await goToAnotherScreenAndBack();
    await writeDown('back from another screen, second time');

    console.log(`The measurement of the list "${list.name}":`);
    console.table(values);
    const file = testInfo.outputPath(`measurement-${list.name.replaceAll(' ', '-').toLowerCase()}.json`);
    writeFileSync(file, JSON.stringify(values, null, 2));
    await testInfo.attach('measurement', { path: file, contentType: 'application/json' });

    // Every value keeps to the memory limit, and no empty row stays.
    for (const value of values) {
      expect(value.heapInMegabytes * oneMegabyte, value.step).toBeLessThan(memoryLimit);
      expect(value.emptyRowsAfterThreeSeconds, value.step).toBe(0);
    }
    // Coming back the second time holds no more than coming back the first time, within 10 %.
    const [firstTime, secondTime] = values.slice(-2);
    expect(secondTime.heapInMegabytes).toBeLessThanOrEqual(firstTime.heapInMegabytes * 1.1);
    expect(secondTime.domNodes).toBeLessThanOrEqual(firstTime.domNodes * 1.1);
  });
}

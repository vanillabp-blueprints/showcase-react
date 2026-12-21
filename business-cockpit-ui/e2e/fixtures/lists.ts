// Helpers for the tests of long lists: what the list asked the server, where it scrolls, and how
// much memory the page holds.

import { expect, type CDPSession, type Page, type Request } from '@playwright/test';

// The row height of the user interface, in pixels (`ROW_HEIGHT` of `listLimits.ts`).
export const rowHeight = 41;
export const pageSize = 20;

export interface ListRequest {
  pageNumber: number;
  pageSize: number;
  mode?: string;
  initialTimestamp: string | null;
  serverTimestamp?: Promise<string | undefined>;
  sentAt: number;
  // When the answer came or the request failed; undefined while it is on its way.
  answeredAt?: number;
}

// The paths of the pages of the task lists and of the case list.
export const pathOfTheTaskLists = /\/gui\/api\/v1(\/current-user)?\/usertask$/;
export const pathOfTheCaseList = /\/gui\/api\/v1\/workflow$/;

// Writes down every request for a page of a list, in the order the browser sent them. Without a
// path, the requests of the task lists.
export function recordListRequests(page: Page, pathOfTheList = pathOfTheTaskLists) {
  const requests: ListRequest[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !pathOfTheList.test(new URL(request.url()).pathname)) {
      return;
    }
    const body = request.postDataJSON() as { pageNumber: number; pageSize: number; mode?: string };
    const listRequest: ListRequest = {
      pageNumber: body.pageNumber,
      pageSize: body.pageSize,
      mode: body.mode,
      initialTimestamp: new URL(request.url()).searchParams.get('initialTimestamp'),
      serverTimestamp: request
        .response()
        .then(async (response) => ((await response?.json()) as { serverTimestamp?: string } | undefined)?.serverTimestamp)
        .catch(() => undefined),
      sentAt: Date.now(),
    };
    requests.push(listRequest);
    const noteTheAnswer = (finished: Request) => {
      if (finished === request) {
        listRequest.answeredAt = Date.now();
      }
    };
    page.on('requestfinished', noteTheAnswer);
    page.on('requestfailed', noteTheAnswer);
  });
  return requests;
}

export function listGrid(page: Page) {
  return page.locator('[data-list-grid]');
}

export function drawnRows(page: Page) {
  return listGrid(page).locator('tbody tr[data-row-id]');
}

export function placeholders(page: Page) {
  return listGrid(page).locator('tbody tr[data-placeholder]');
}

// The pages the list holds in its window.
export async function pagesInTheWindow(page: Page) {
  const pages = (await listGrid(page).getAttribute('data-pages-in-window')) ?? '';
  return pages === '' ? [] : pages.split(',').map(Number).sort((first, second) => first - second);
}

// The rows the list draws now, by their index in the whole list, from 0.
export async function indexesOfTheDrawnRows(page: Page) {
  const indexes = await listGrid(page)
    .locator('tbody tr[aria-rowindex]')
    .evaluateAll((rows) => rows.map((row) => Number(row.getAttribute('aria-rowindex')) - 2));
  return indexes.sort((first, second) => first - second);
}

// Waits until every row the list draws shows its data.
export async function waitUntilEveryRowHasItsData(page: Page, timeout = 5_000) {
  await expect(drawnRows(page).first()).toBeVisible({ timeout });
  await expect(placeholders(page)).toHaveCount(0, { timeout });
}

// The list draws the rows of a new scroll position in the next frame of the screen. So the helper
// waits for two frames; a check right after it would see the rows of the old position, which still
// have their data.
export async function scrollTo(page: Page, scrollTop: number) {
  await listGrid(page).evaluate(async (element, top) => {
    element.scrollTop = top;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, scrollTop);
}

export async function scrollToTheRow(page: Page, index: number) {
  await scrollTo(page, index * rowHeight);
}

// Scrolls from the top of the list to its bottom, as a user who looks for something: in jumps of a
// few thousand rows, each time waiting until the rows have their data, and a turn of the mouse
// wheel at each stop.
export async function scrollFromTopToBottom(page: Page, numberOfRows: number) {
  const stops = 20;
  await listGrid(page).hover();
  for (let stop = 1; stop <= stops; stop++) {
    await scrollToTheRow(page, Math.floor((numberOfRows * stop) / stops));
    await waitUntilEveryRowHasItsData(page);
    await page.mouse.wheel(0, 5 * rowHeight);
  }
  await scrollTo(page, Number.MAX_SAFE_INTEGER);
  await waitUntilEveryRowHasItsData(page);
}

// One forced garbage collection may leave objects behind that the next one frees, for example those
// that waited for a finalizer. So the heap is read after three of them, a moment apart.
async function collectAllGarbage(devTools: CDPSession) {
  for (let round = 0; round < 3; round++) {
    await devTools.send('HeapProfiler.collectGarbage');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

// The used JavaScript heap of the page after a forced garbage collection, in bytes. The Chrome
// DevTools Protocol exists in Chromium only.
export async function usedHeapAfterGarbageCollection(page: Page) {
  const devTools = await page.context().newCDPSession(page);
  try {
    await collectAllGarbage(devTools);
    const { usedSize } = await devTools.send('Runtime.getHeapUsage');
    return usedSize;
  } finally {
    await devTools.detach();
  }
}

export const oneMegabyte = 1024 * 1024;

// The placeholders the user sees now: those inside the visible part of the list, below its header.
export async function visiblePlaceholders(page: Page) {
  return listGrid(page).evaluate((grid) => {
    const area = grid.getBoundingClientRect();
    const header = grid.querySelector('thead')?.getBoundingClientRect();
    const top = header ? header.bottom : area.top;
    return [...grid.querySelectorAll('tbody tr[data-placeholder]')].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.bottom > top + 1 && box.top < area.bottom - 1;
    }).length;
  });
}

export interface MemoryOfThePage {
  usedHeap: number;
  domNodes: number;
  eventListeners: number;
}

// Heap, DOM nodes and event listeners after a forced garbage collection.
export async function memoryAfterGarbageCollection(page: Page): Promise<MemoryOfThePage> {
  const devTools = await page.context().newCDPSession(page);
  try {
    await collectAllGarbage(devTools);
    const { usedSize } = await devTools.send('Runtime.getHeapUsage');
    const { nodes, jsEventListeners } = await devTools.send('Memory.getDOMCounters');
    return { usedHeap: usedSize, domNodes: nodes, eventListeners: jsEventListeners };
  } finally {
    await devTools.detach();
  }
}

export function expectWithinTenPercent(measured: MemoryOfThePage, base: MemoryOfThePage, when: string) {
  expect(measured.usedHeap, `the heap ${when}`).toBeLessThanOrEqual(base.usedHeap * 1.1);
  expect(measured.domNodes, `the DOM nodes ${when}`).toBeLessThanOrEqual(base.domNodes * 1.1);
}

// Turns the mouse wheel over the list, a few rows at a time, the way a user reads.
export async function turnTheWheel(page: Page, turns: number, pixelsPerTurn: number, pauseBetweenTurns: number) {
  await listGrid(page).hover();
  for (let turn = 0; turn < turns; turn++) {
    await page.mouse.wheel(0, pixelsPerTurn);
    await page.waitForTimeout(pauseBetweenTurns);
  }
}

// Drags the scroll bar fast from where it is to a share of its way, 0 for the top and 1 for the
// end: many scroll events in a short time, with no pause long enough for the list to load.
export async function dragTheScrollBar(page: Page, toShare: number, steps = 40) {
  await listGrid(page).evaluate(
    async (grid, { share, numberOfSteps }) => {
      const target = (grid.scrollHeight - grid.clientHeight) * share;
      const start = grid.scrollTop;
      for (let step = 1; step <= numberOfSteps; step++) {
        grid.scrollTop = start + ((target - start) * step) / numberOfSteps;
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
    },
    { share: toShare, numberOfSteps: steps },
  );
}

export async function dragTheScrollBarToTheEnd(page: Page, steps = 40) {
  await dragTheScrollBar(page, 1, steps);
}

// Starts to count the frames that took longer than 50 ms. Only Chromium knows `long-animation-frame`.
export async function startCountingLongFrames(page: Page) {
  await page.evaluate(() => {
    const counted = { longFrames: 0 };
    (window as unknown as { longFramesOfTheTest: typeof counted }).longFramesOfTheTest = counted;
    new PerformanceObserver((entries) => {
      counted.longFrames += entries.getEntries().filter((entry) => entry.duration > 50).length;
    }).observe({ type: 'long-animation-frame', buffered: false });
  });
}

export async function longFramesCounted(page: Page) {
  return page.evaluate(() => (window as unknown as { longFramesOfTheTest: { longFrames: number } }).longFramesOfTheTest.longFrames);
}

// Makes a task list as long as `totalElements` without a large backend. The browser's requests
// still go to the simulator: page `n` gets the rows of page `n` modulo the real number of pages, and
// the answer names the larger total.
export async function pretendTheTaskListHas(page: Page, totalElements: number, realNumberOfRows: number) {
  const realPages = Math.ceil(realNumberOfRows / pageSize);
  await page.route(/\/gui\/api\/v1(\/current-user)?\/usertask(\?.*)?$/, async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') {
      await route.fallback();
      return;
    }
    const asked = request.postDataJSON() as { pageNumber: number; pageSize: number };
    const response = await route.fetch({ postData: JSON.stringify({ ...asked, pageNumber: asked.pageNumber % realPages }) });
    const answer = (await response.json()) as { page: Record<string, number> };
    answer.page = {
      ...answer.page,
      number: asked.pageNumber,
      totalElements,
      totalPages: Math.ceil(totalElements / asked.pageSize),
    };
    await route.fulfill({ response, json: answer });
  });
}

// Makes every answer of a count endpoint name this count.
export async function pretendEveryCountIs(page: Page, count: number) {
  await page.route(/\/gui\/api\/v1(\/current-user)?\/(usertask|workflow)\/count$/, async (route) => {
    const response = await route.fetch();
    const answer = (await response.json()) as { counts: Array<{ key: string; count: number }> };
    answer.counts = answer.counts.map((counted) => ({ ...counted, count }));
    await route.fulfill({ response, json: answer });
  });
}

export function capNotice(page: Page) {
  return listGrid(page).locator('tbody tr[data-cap-notice]');
}

export const textOfTheCapNotice =
  'Only the first 100,000 entries in the current sort order are listed. Please narrow down the list with more criteria.';

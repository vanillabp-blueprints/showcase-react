// Helpers for the tests of long lists: what the list asked the server, where it scrolls, and how
// much memory the page holds.

import { expect, type Page, type Request } from '@playwright/test';

// The row height of the user interface, in pixels (`ROW_HEIGHT` of `listLimits.ts`).
export const rowHeight = 41;
export const pageSize = 20;

export interface ListRequest {
  pageNumber: number;
  pageSize: number;
  mode?: string;
  initialTimestamp: string | null;
  serverTimestamp?: Promise<string | undefined>;
}

function isAListRequest(request: Request) {
  return request.method() === 'POST' && /\/gui\/api\/v1(\/current-user)?\/usertask$/.test(new URL(request.url()).pathname);
}

// Writes down every request for a page of a task list, in the order the browser sent them.
export function recordListRequests(page: Page) {
  const requests: ListRequest[] = [];
  page.on('request', (request) => {
    if (!isAListRequest(request)) {
      return;
    }
    const body = request.postDataJSON() as { pageNumber: number; pageSize: number; mode?: string };
    requests.push({
      pageNumber: body.pageNumber,
      pageSize: body.pageSize,
      mode: body.mode,
      initialTimestamp: new URL(request.url()).searchParams.get('initialTimestamp'),
      serverTimestamp: request
        .response()
        .then(async (response) => ((await response?.json()) as { serverTimestamp?: string } | undefined)?.serverTimestamp)
        .catch(() => undefined),
    });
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

export async function scrollTo(page: Page, scrollTop: number) {
  await listGrid(page).evaluate((element, top) => {
    element.scrollTop = top;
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

// The used JavaScript heap of the page after a forced garbage collection, in bytes. The Chrome
// DevTools Protocol exists in Chromium only.
export async function usedHeapAfterGarbageCollection(page: Page) {
  const devTools = await page.context().newCDPSession(page);
  try {
    await devTools.send('HeapProfiler.collectGarbage');
    const { usedSize } = await devTools.send('Runtime.getHeapUsage');
    return usedSize;
  } finally {
    await devTools.detach();
  }
}

export const oneMegabyte = 1024 * 1024;

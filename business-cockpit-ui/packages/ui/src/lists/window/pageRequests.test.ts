import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIGHEST_ELEMENT_OF_FIREFOX, MAX_LIST_ENTRIES, PAGE_SIZE, ROW_HEIGHT } from '../listLimits';
import { drawnRangeAt, heightOfAllRows } from './drawnRange';
import { PageRequests } from './pageRequests';
import { PageWindow, rowAt, type AnsweredPage } from './pageWindow';

interface Row {
  id: string;
  version: number;
}

// A server in memory with `totalElements` entries. It answers when the test lets it, so a test
// decides which requests are on their way.
function aServer(totalElements: number) {
  const asked: Array<{ pageNumber: number; startedAt?: string }> = [];
  const waiting = new Map<number, Array<(page: AnsweredPage<Row>) => void>>();
  const server = {
    asked,
    totalElements,
    askForAPage: (pageNumber: number, startedAt: string | undefined) => {
      asked.push({ pageNumber, startedAt });
      return new Promise<AnsweredPage<Row>>((resolve) => {
        waiting.set(pageNumber, [...(waiting.get(pageNumber) ?? []), resolve]);
      });
    },
    async answer(pageNumber: number) {
      const rows = Array.from({ length: PAGE_SIZE }, (_, index) => ({ id: `row-${pageNumber * PAGE_SIZE + index}`, version: 1 }))
        .filter((_, index) => pageNumber * PAGE_SIZE + index < server.totalElements);
      const resolvers = waiting.get(pageNumber) ?? [];
      waiting.delete(pageNumber);
      resolvers.forEach((resolve) => resolve({ rows, totalElements: server.totalElements, serverTimestamp: 'the start' }));
      await Promise.resolve();
      await Promise.resolve();
    },
    async answerAll() {
      while (waiting.size > 0) {
        await server.answer([...waiting.keys()][0]);
      }
    },
    pagesAsked: () => asked.map(({ pageNumber }) => pageNumber),
  };
  return server;
}

function aWindow(server: ReturnType<typeof aServer>) {
  return new PageWindow<Row>({ askForAPage: server.askForAPage, queryKey: 'the query' });
}

// The rows of one page, for a range of the list.
function rowsOfPage(pageNumber: number) {
  return [pageNumber * PAGE_SIZE, pageNumber * PAGE_SIZE + PAGE_SIZE - 1] as const;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SRCH-029 unit tests with fake timers prove the page loading', () => {
  describe('the requests of a list', () => {
    it('keeps every page asked for fast, one after the other, until it goes out', () => {
      const requests = new PageRequests();
      requests.add([3]);
      requests.add([4]);
      requests.add([5]);

      expect([requests.takeTheNext(), requests.takeTheNext(), requests.takeTheNext(), requests.takeTheNext()]).toEqual([3, 4, 5, undefined]);
    });

    it('forgets a page on its way when its answer comes', () => {
      const requests = new PageRequests();
      requests.sent('page 3');
      expect(requests.isOnItsWay('page 3')).toBe(true);

      requests.answered('page 3');

      expect(requests.isOnItsWay('page 3')).toBe(false);
    });
  });

  describe('the window of a list', () => {
    it('loads all pages asked for fast, one after the other', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);

      // Turns of the mouse wheel, each a few rows further, while no answer has come yet.
      pageWindow.drawnRangeChanged(0, 25);
      pageWindow.drawnRangeChanged(15, 40);
      pageWindow.drawnRangeChanged(35, 60);
      pageWindow.drawnRangeChanged(55, 80);
      await server.answerAll();

      expect(server.pagesAsked()).toEqual([0, 1, 2, 3, 4, 5]);
      expect([...pageWindow.getContent().pages.keys()].sort()).toEqual([1, 2, 3, 4, 5]);
    });

    it('sends the first request without a start timestamp and every further one with it', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      // Before the first answer, the list knows no total, so it wants only the first page.
      pageWindow.drawnRangeChanged(0, 25);
      expect(server.asked).toEqual([{ pageNumber: 0, startedAt: undefined }]);
      await server.answer(0);

      // With the total known, the list draws its rows and tells the window again.
      pageWindow.drawnRangeChanged(0, 25);
      await server.answerAll();

      expect(server.asked).toEqual([
        { pageNumber: 0, startedAt: undefined },
        { pageNumber: 1, startedAt: 'the start' },
        { pageNumber: 2, startedAt: 'the start' },
      ]);
    });

    it('does not ask again for a page on its way or in the window', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);
      pageWindow.drawnRangeChanged(0, 25);
      // Pages 0 and 1 are in the window now, page 2 is on its way.
      await server.answer(1);
      pageWindow.drawnRangeChanged(3, 28);
      pageWindow.drawnRangeChanged(6, 31);
      pageWindow.drawnRangeChanged(3, 28);

      expect(server.pagesAsked()).toEqual([0, 1, 2]);
    });

    it('starts no other request when an answer comes', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);
      pageWindow.drawnRangeChanged(...rowsOfPage(0));
      await server.answerAll();
      const asked = server.pagesAsked().length;

      await server.answerAll();

      expect(server.pagesAsked()).toHaveLength(asked);
    });

    it('loads only the range drawn after the pause when fast scroll events leave the window', async () => {
      const server = aServer(1_000_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);
      pageWindow.drawnRangeChanged(...rowsOfPage(0));
      await server.answerAll();
      const askedBeforeTheDrag = server.pagesAsked().length;

      // A drag of the scroll bar: a scroll event every 16 ms, each far from the window.
      for (let step = 1; step <= 30; step++) {
        pageWindow.drawnRangeChanged(step * 1_000, step * 1_000 + 25);
        vi.advanceTimersByTime(16);
      }
      expect(server.pagesAsked()).toHaveLength(askedBeforeTheDrag);
      vi.advanceTimersByTime(100);
      await server.answerAll();

      expect(server.pagesAsked().slice(askedBeforeTheDrag)).toEqual([1500, 1501, 1499, 1502]);
    });

    it('adds no second subscription when the list opens twice, and frees its rows when it closes', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      const listener = vi.fn();
      pageWindow.subscribe(listener);
      pageWindow.open();
      pageWindow.open();
      await server.answerAll();
      listener.mockClear();

      pageWindow.drawnRangeChanged(...rowsOfPage(3));
      vi.advanceTimersByTime(100);
      await server.answer(3);
      const changesSeen = listener.mock.calls.length;
      expect(changesSeen).toBeGreaterThan(0);
      expect(pageWindow.getContent().pages.size).toBeGreaterThan(0);

      pageWindow.close();

      expect(pageWindow.getContent().pages.size).toBe(0);
      expect(pageWindow.getContent().totalElements).toBeUndefined();
    });

    it('throws away an answer that comes after the list closed', async () => {
      const server = aServer(10_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      pageWindow.close();

      await server.answerAll();

      expect(pageWindow.getContent().pages.size).toBe(0);
    });
  });

  describe('a capped list', () => {
    it('is not longer than the limit and shows the real total', async () => {
      const server = aServer(1_000_000);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);

      const content = pageWindow.getContent();
      expect(content.length).toBe(MAX_LIST_ENTRIES);
      expect(content.totalElements).toBe(1_000_000);
      expect(content.isCapped).toBe(true);
    });

    it('cuts the page that crosses the limit and asks for no page beyond it', async () => {
      const pageSizeThatDoesNotDivideTheLimit = 30_000;
      const server = aServer(1_000_000);
      const pageWindow = new PageWindow<Row>({ askForAPage: server.askForAPage, queryKey: 'the query', pageSize: 7 });
      pageWindow.open();
      await server.answer(0);
      const lastPage = Math.floor((MAX_LIST_ENTRIES - 1) / 7);

      pageWindow.drawnRangeChanged(MAX_LIST_ENTRIES - 10, MAX_LIST_ENTRIES + pageSizeThatDoesNotDivideTheLimit);
      vi.advanceTimersByTime(100);
      await server.answerAll();

      expect(Math.max(...server.pagesAsked())).toBe(lastPage);
      const rowsOfTheLastPage = pageWindow.getContent().pages.get(lastPage) ?? [];
      expect(lastPage * 7 + rowsOfTheLastPage.length).toBe(MAX_LIST_ENTRIES);
    });

    it('keeps its rows when a later answer names a larger total', async () => {
      const server = aServer(MAX_LIST_ENTRIES + 5);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);
      pageWindow.drawnRangeChanged(...rowsOfPage(0));
      // A live update added rows, so the next page reports more entries.
      server.totalElements = MAX_LIST_ENTRIES + 50;
      await server.answerAll();

      const content = pageWindow.getContent();
      expect(rowAt(content, 0)).toEqual({ id: 'row-0', version: 1 });
      expect(content.totalElements).toBe(MAX_LIST_ENTRIES + 50);
      expect(content.length).toBe(MAX_LIST_ENTRIES);
    });

    it('counts exactly below the limit', async () => {
      const server = aServer(MAX_LIST_ENTRIES - 1);
      const pageWindow = aWindow(server);
      pageWindow.open();
      await server.answer(0);

      const content = pageWindow.getContent();
      expect(content.length).toBe(MAX_LIST_ENTRIES - 1);
      expect(content.isCapped).toBe(false);
    });

    it('fits into the highest element of Firefox', () => {
      expect(heightOfAllRows(MAX_LIST_ENTRIES, true)).toBeLessThan(HIGHEST_ELEMENT_OF_FIREFOX);
    });
  });

  describe('the notice row of a capped list', () => {
    const place = { heightOfTheArea: 600, heightOfTheHeader: 37, length: MAX_LIST_ENTRIES };

    it('shows only after the last row', () => {
      const atTheTop = drawnRangeAt({ ...place, scrollTop: 0 });
      const atTheEnd = drawnRangeAt({ ...place, scrollTop: heightOfAllRows(MAX_LIST_ENTRIES, true) });

      expect(atTheTop.drawsTheRowAfterTheLast).toBe(false);
      expect(atTheEnd.drawsTheRowAfterTheLast).toBe(true);
      expect(atTheEnd.lastDrawnRow).toBe(MAX_LIST_ENTRIES - 1);
    });

    it('takes one row of room only for a capped list', () => {
      expect(heightOfAllRows(500, false)).toBe(500 * ROW_HEIGHT);
      expect(heightOfAllRows(MAX_LIST_ENTRIES, true)).toBe((MAX_LIST_ENTRIES + 1) * ROW_HEIGHT);
    });
  });
});

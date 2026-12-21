import { describe, expect, it } from 'vitest';
import { rowsOf, PageWindow, type AnsweredPage } from './pageWindow';

interface Row {
  id: string;
  version: number;
  note?: string;
}

const row = (id: string, note?: string): Row => ({ id, version: 1, ...(note && { note }) });

// Lets every promise of the window settle.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// A server whose rows a test changes between two reads. It answers the first form page by page,
// and the second form with a shell for each known row.
function aServer(rows: Row[]) {
  const server = {
    rows,
    secondFormsAsked: [] as Array<{ size: number; knownIds: string[] }>,
    pagesAsked: [] as number[],
    askForAPage: async (pageNumber: number): Promise<AnsweredPage<Row>> => {
      server.pagesAsked.push(pageNumber);
      return { rows: server.rows.slice(pageNumber * 3, (pageNumber + 1) * 3), totalElements: server.rows.length, serverTimestamp: '2026-12-21T08:00:00Z' };
    },
    askForTheTop: async (size: number, knownIds: string[]): Promise<AnsweredPage<Row>> => {
      server.secondFormsAsked.push({ size, knownIds });
      const top = server.rows.slice(0, size).map((each) => (knownIds.includes(each.id) ? { id: each.id, version: 0 } : each));
      return { rows: top, totalElements: server.rows.length };
    },
  };
  return server;
}

async function anOpenWindow(server: ReturnType<typeof aServer>) {
  const pageWindow = new PageWindow<Row>({ askForAPage: server.askForAPage, askForTheTop: server.askForTheTop, queryKey: 'the query', pageSize: 3 });
  pageWindow.open();
  await settle();
  return pageWindow;
}

describe('LIVE-004 the window reads its rows again after a change', () => {
  it('asks the top with the second form, keeps the known rows and takes the changed one in full', async () => {
    const server = aServer([row('a'), row('b'), row('c')]);
    const pageWindow = await anOpenWindow(server);
    const rowA = rowsOf(pageWindow.getContent())[0];

    server.rows = [row('a'), row('b', 'changed'), row('c')];
    pageWindow.readAgain([{ id: 'b', isOwn: false }]);
    await settle();

    expect(server.secondFormsAsked).toEqual([{ size: 6, knownIds: ['a', 'c'] }]);
    const rows = rowsOf(pageWindow.getContent());
    expect(rows.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(rows[0]).toBe(rowA);
    expect(rows[1].note).toBe('changed');
    expect([...pageWindow.getContent().changes.changedByOthers]).toEqual(['b']);
  });

  it('puts a new row where the server sorts it, and keeps a row the server no longer returns in its place', async () => {
    const server = aServer([row('a'), row('b'), row('c')]);
    const pageWindow = await anOpenWindow(server);

    server.rows = [row('new'), row('a'), row('c')];
    pageWindow.readAgain([{ id: 'new', isOwn: false }, { id: 'b', isOwn: false }]);
    await settle();

    const content = pageWindow.getContent();
    expect(rowsOf(content).map(({ id }) => id)).toEqual(['new', 'a', 'b', 'c']);
    expect([...content.changes.removed]).toEqual(['b']);
    // The removed row still counts as a row of the list, so it keeps its place in the scroller.
    expect(content.length).toBe(4);
  });

  it('marks nothing as changed by others when every change of a row was the user’s own', async () => {
    const server = aServer([row('a')]);
    const pageWindow = await anOpenWindow(server);

    pageWindow.readAgain([{ id: 'a', isOwn: true }, { id: 'a', isOwn: true }]);
    await settle();

    expect(pageWindow.getContent().changes.changedByOthers.size).toBe(0);
  });

  it('reads the pages of a window further down with the first form', async () => {
    const server = aServer(Array.from({ length: 12 }, (_, index) => row(`row-${index}`)));
    const pageWindow = await anOpenWindow(server);
    pageWindow.drawnRangeChanged(7, 8);
    // A range far from the window loads after the scrolling paused.
    await new Promise((resolve) => setTimeout(resolve, 150));
    server.pagesAsked.length = 0;

    pageWindow.readAgain([{ id: 'row-7', isOwn: false }]);
    await settle();

    expect(server.secondFormsAsked).toEqual([]);
    expect(server.pagesAsked).toEqual([1, 2, 3]);
  });
});

import { useCallback, useRef, useSyncExternalStore } from 'react';
import { PAGE_SIZE } from '../listLimits';
import { rowsOf, type PageWindow, type WindowContent, type WindowSummary } from './pageWindow';

function subscribeToNothing() {
  return () => {};
}

const nothingLoaded: WindowContent<never> = {
  pageSize: PAGE_SIZE,
  pages: new Map(),
  removedRows: [],
  length: 0,
  isCapped: false,
  isFirstLoadRunning: false,
  failedLoads: 0,
  changes: { changedByOthers: new Set(), removed: new Set() },
};

// The pages of the window, for the part that draws the rows. It draws again for every page that
// comes or goes.
export function useWindowContent<Row>(pageWindow: PageWindow<Row> | undefined): WindowContent<Row> {
  return useSyncExternalStore(pageWindow?.subscribe ?? subscribeToNothing, pageWindow?.getContent ?? (() => nothingLoaded));
}

// The counts and the start timestamp of the window, for the parts around the rows.
export function useWindowSummary(pageWindow: PageWindow<unknown> | undefined): WindowSummary {
  return useSyncExternalStore(pageWindow?.subscribe ?? subscribeToNothing, pageWindow?.getSummary ?? (() => nothingLoaded));
}

function areTheSameRows<Row>(first: Row[], second: Row[]) {
  return first.length === second.length && first.every((row, index) => row === second[index]);
}

// The rows of the window that pass `isWanted`, for example the selected rows of the toolbar. The
// answer stays the same array while these rows stay the same, so the toolbar does not draw again for
// every page that comes. `isWanted` must keep its identity as long as its answers stay the same.
export function useRowsOfTheWindow<Row>(pageWindow: PageWindow<Row> | undefined, isWanted: (row: Row) => boolean): Row[] {
  const lastAnswer = useRef<{ content?: WindowContent<Row>; isWanted?: (row: Row) => boolean; rows: Row[] }>({ rows: [] });
  const wantedRowsNow = useCallback(() => {
    const content = pageWindow?.getContent();
    const last = lastAnswer.current;
    if (content === last.content && isWanted === last.isWanted) {
      return last.rows;
    }
    const rows = content ? rowsOf(content).filter(isWanted) : [];
    lastAnswer.current = { content, isWanted, rows: areTheSameRows(rows, last.rows) ? last.rows : rows };
    return lastAnswer.current.rows;
  }, [pageWindow, isWanted]);
  return useSyncExternalStore(pageWindow?.subscribe ?? subscribeToNothing, wantedRowsNow);
}

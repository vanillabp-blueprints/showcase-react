import { useCallback, useEffect, useMemo, useRef } from 'react';
import { GuiApiError } from '../api/client';
import type { SearchQuery } from '../api/generated/official-gui-api';
import type { ListKind, ListPageRequest, PageOfAList, RowOfAList } from './listKind';
import { PAGE_SIZE } from './listLimits';
import { PageWindow, type WindowSummary } from './window/pageWindow';
import { useWindowSummary } from './window/windowHooks';

// A request that is on its way, by list and query. A second ask for the same page while the first
// one runs gets the same answer, so React's strict mode, which opens every list twice, still sends
// one request.
const pagesOnTheirWay = new Map<string, Promise<PageOfAList<unknown>>>();

function askForThePage<Row extends RowOfAList, Mode extends string>(
  kind: KindOfThePages<Row, Mode>,
  request: ListPageRequest<Mode>,
  initialTimestamp: string | undefined,
) {
  const key = JSON.stringify([kind.settings, request, initialTimestamp]);
  let page = pagesOnTheirWay.get(key) as Promise<PageOfAList<Row>> | undefined;
  if (!page) {
    page = kind.askForAPage(request, initialTimestamp);
    pagesOnTheirWay.set(key, page);
    page.finally(() => pagesOnTheirWay.delete(key)).catch(() => {});
  }
  return page;
}

// What the window of pages needs of the kind of its rows.
type KindOfThePages<Row extends RowOfAList, Mode extends string> = Pick<ListKind<Row, Mode, string, unknown>, 'settings' | 'askForAPage' | 'askForTheTop'>;

export interface ListPage<Row> extends WindowSummary {
  // The pages around the visible area. The part that draws the rows reads them.
  pageWindow?: PageWindow<Row>;
  // Draws a change into the loaded rows, for example the effect of the user's own action.
  changeRows: (ids: string[], change: (row: Row) => Row) => void;
}

// What the user chose to narrow down and order the list. Empty searches and no sort are left out of
// the request, so the server takes its default order.
export interface ListQuery {
  searchQueries: SearchQuery[];
  sort?: string;
  sortAscending?: boolean;
}

function requestOf<Mode extends string>(pageNumber: number, primaryFilter: Mode, { searchQueries, sort, sortAscending }: ListQuery): ListPageRequest<Mode> {
  return {
    pageNumber,
    pageSize: PAGE_SIZE,
    mode: primaryFilter,
    ...(searchQueries.length > 0 && { searchQueries }),
    ...(sort !== undefined && { sort, sortAscending }),
  };
}

// The window of loaded pages of a list, for the primary filter the user chose, once that is known,
// and for the searches and the sort of the list. The list starts again when the user opens another
// list, chooses another primary filter, searches for something else or sorts anew. Then the first
// request sends no start timestamp and the server takes a new one. Leaving the list frees its rows.
// A lost login is no failure: the client loads the page again for the login.
//
// The server may refuse a sort with 400, for example one which names two fields that each hold a
// list. That is no failed load: `whenTheSortIsRefused` gets the text of the answer, which the server
// writes for the user, and the list goes back to its default order.
export function useListPage<Row extends RowOfAList, Mode extends string>(
  kind: KindOfThePages<Row, Mode>,
  primaryFilter: Mode | undefined,
  query: ListQuery,
  whenTheSortIsRefused: (textOfTheServer: string) => void,
): ListPage<Row> {
  // A new object with the same searches and sort must not load the list again.
  const queryAsText = JSON.stringify(query);
  // A new function from the caller must not load the list again either.
  const tellThatTheSortIsRefused = useRef(whenTheSortIsRefused);
  tellThatTheSortIsRefused.current = whenTheSortIsRefused;

  const pageWindow = useMemo(() => {
    if (!primaryFilter) {
      return undefined;
    }
    const parsedQuery: ListQuery = JSON.parse(queryAsText);
    return new PageWindow<Row>({
      queryKey: JSON.stringify([kind.settings, primaryFilter, queryAsText]),
      askForAPage: (pageNumber, startedAt) => askForThePage(kind, requestOf(pageNumber, primaryFilter, parsedQuery), startedAt),
      askForTheTop:
        kind.askForTheTop &&
        ((size, knownIds, startedAt) => {
          const { pageNumber: _pageNumber, pageSize: _pageSize, ...filtersAndSort } = requestOf(0, primaryFilter, parsedQuery);
          return kind.askForTheTop!({ ...filtersAndSort, size, knownIds }, startedAt);
        }),
      whenALoadFails: (error) => {
        const isARefusedSort = parsedQuery.sort !== undefined && error instanceof GuiApiError && error.status === 400;
        if (isARefusedSort && typeof error.body === 'string') {
          tellThatTheSortIsRefused.current(error.body);
          return true;
        }
        return false;
      },
    });
  }, [kind, primaryFilter, queryAsText]);

  useEffect(() => {
    pageWindow?.open();
    return () => pageWindow?.close();
  }, [pageWindow]);

  const summary = useWindowSummary(pageWindow);

  const changeRows = useCallback(
    (ids: string[], change: (row: Row) => Row) => pageWindow?.changeRows(({ id }) => ids.includes(id), change),
    [pageWindow],
  );

  return useMemo(() => ({ ...summary, pageWindow, changeRows }), [summary, pageWindow, changeRows]);
}

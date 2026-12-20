import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { GuiApiError } from '../api/client';
import { OfficialTasklistApi, usersOwnTasksClient } from '../api/clients';
import type { SearchQuery, UserTask, UserTaskRetrieveMode, UserTasks, UserTasksRequest } from '../api/generated/official-gui-api';
import { PAGE_SIZE } from '../lists/listLimits';
import { PageWindow, rowsOf, type WindowContent } from '../lists/window/pageWindow';

export type TaskListName = 'allTasks' | 'myTasks';

// Each list asks its own base path. The backend decides which tasks belong to it, so `My tasks` is
// never `All tasks` with a filter on the assignee.
export const tasklistOf: Record<TaskListName, OfficialTasklistApi> = {
  allTasks: new OfficialTasklistApi(),
  myTasks: new OfficialTasklistApi({ client: usersOwnTasksClient }),
};

// A request that is on its way, by list and query. A second ask for the same page while the first
// one runs gets the same answer, so React's strict mode, which opens every list twice, still sends
// one request.
const pagesOnTheirWay = new Map<string, Promise<UserTasks>>();

function askForThePage(list: TaskListName, userTasksRequest: UserTasksRequest, initialTimestamp: string | undefined) {
  const key = JSON.stringify([list, userTasksRequest, initialTimestamp]);
  let page = pagesOnTheirWay.get(key);
  if (!page) {
    page = tasklistOf[list].getUserTasks({ userTasksRequest, ...(initialTimestamp !== undefined && { initialTimestamp }) });
    pagesOnTheirWay.set(key, page);
    page.finally(() => pagesOnTheirWay.delete(key)).catch(() => {});
  }
  return page;
}

export interface TaskPage extends WindowContent<UserTask> {
  // The rows of the window, in their order.
  userTasks: UserTask[];
  // The moment the user started to look at the list, as the server answered it with the first page.
  // Further requests of the same list send it, so the list does not move under the reader.
  startedAt?: string;
  // Draws a change into the loaded rows, for example the effect of the user's own action.
  changeRows: (userTaskIds: string[], change: (userTask: UserTask) => UserTask) => void;
  drawnRangeChanged: (firstRow: number, lastRow: number) => void;
}

// What the user chose to narrow down and order the list. Empty searches and no sort are left out of
// the request, so the server takes its default order.
export interface TaskListQuery {
  searchQueries: SearchQuery[];
  sort?: string;
  sortAscending?: boolean;
}

function requestOf(pageNumber: number, primaryFilter: UserTaskRetrieveMode, { searchQueries, sort, sortAscending }: TaskListQuery): UserTasksRequest {
  return {
    pageNumber,
    pageSize: PAGE_SIZE,
    mode: primaryFilter,
    ...(searchQueries.length > 0 && { searchQueries }),
    ...(sort !== undefined && { sort, sortAscending }),
  };
}

const nothingLoaded: WindowContent<UserTask> = {
  pages: new Map(),
  length: 0,
  isCapped: false,
  isFirstLoadRunning: false,
  failedLoads: 0,
};

// The window of loaded pages of a task list, for the primary filter the user chose, once that is
// known, and for the searches and the sort of the list. The list starts again when the user opens
// another list, chooses another primary filter, searches for something else or sorts anew. Then
// the first request sends no start timestamp and the server takes a new one. Leaving the list
// frees its rows. A lost login is no failure: the client loads the page again for the login.
//
// The server may refuse a sort with 400, for example one which names two fields that each hold a
// list. That is no failed load: `whenTheSortIsRefused` gets the text of the answer, which the server
// writes for the user, and the list goes back to its default order.
export function useTaskPage(
  list: TaskListName,
  primaryFilter: UserTaskRetrieveMode | undefined,
  query: TaskListQuery,
  whenTheSortIsRefused: (textOfTheServer: string) => void,
): TaskPage {
  // A new object with the same searches and sort must not load the list again.
  const queryAsText = JSON.stringify(query);
  // A new function from the caller must not load the list again either.
  const tellThatTheSortIsRefused = useRef(whenTheSortIsRefused);
  tellThatTheSortIsRefused.current = whenTheSortIsRefused;

  const pageWindow = useMemo(() => {
    if (!primaryFilter) {
      return undefined;
    }
    const parsedQuery: TaskListQuery = JSON.parse(queryAsText);
    return new PageWindow<UserTask>({
      queryKey: JSON.stringify([list, primaryFilter, queryAsText]),
      askForAPage: (pageNumber, startedAt) =>
        askForThePage(list, requestOf(pageNumber, primaryFilter, parsedQuery), startedAt).then((answer) => ({
          rows: answer.userTasks,
          totalElements: answer.page.totalElements,
          serverTimestamp: answer.serverTimestamp,
        })),
      whenALoadFails: (error) => {
        const isARefusedSort = parsedQuery.sort !== undefined && error instanceof GuiApiError && error.status === 400;
        if (isARefusedSort && typeof error.body === 'string') {
          tellThatTheSortIsRefused.current(error.body);
          return true;
        }
        return false;
      },
    });
  }, [list, primaryFilter, queryAsText]);

  useEffect(() => {
    pageWindow?.open();
    return () => pageWindow?.close();
  }, [pageWindow]);

  const content = useSyncExternalStore(
    pageWindow?.subscribe ?? subscribeToNothing,
    pageWindow?.getContent ?? (() => nothingLoaded),
  );

  const changeRows = useCallback(
    (userTaskIds: string[], change: (userTask: UserTask) => UserTask) =>
      pageWindow?.changeRows(({ id }) => userTaskIds.includes(id), change),
    [pageWindow],
  );
  const drawnRangeChanged = useCallback(
    (firstRow: number, lastRow: number) => pageWindow?.drawnRangeChanged(firstRow, lastRow),
    [pageWindow],
  );

  return useMemo(
    () => ({ ...content, userTasks: rowsOf(content), changeRows, drawnRangeChanged }),
    [content, changeRows, drawnRangeChanged],
  );
}

function subscribeToNothing() {
  return () => {};
}

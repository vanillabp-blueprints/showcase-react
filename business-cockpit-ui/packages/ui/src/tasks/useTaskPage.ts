import { useCallback, useEffect, useMemo, useState } from 'react';
import { OfficialTasklistApi, usersOwnTasksClient } from '../api/clients';
import type { SearchQuery, UserTask, UserTaskRetrieveMode, UserTasks, UserTasksRequest } from '../api/generated/official-gui-api';

export type TaskListName = 'allTasks' | 'myTasks';

// Each list asks its own base path. The backend decides which tasks belong to it, so `My tasks` is
// never `All tasks` with a filter on the assignee.
export const tasklistOf: Record<TaskListName, OfficialTasklistApi> = {
  allTasks: new OfficialTasklistApi(),
  myTasks: new OfficialTasklistApi({ client: usersOwnTasksClient }),
};

// The number of rows of one page (`Q-PAGE-SIZE`).
export const pageSize = 20;

// A request that is on its way, by list and query. A second ask for the same page while the first
// one runs gets the same answer, so React's strict mode, which runs every effect twice, still sends
// one request.
const pagesOnTheirWay = new Map<string, Promise<UserTasks>>();

function askForThePage(list: TaskListName, userTasksRequest: UserTasksRequest) {
  const key = JSON.stringify([list, userTasksRequest]);
  let page = pagesOnTheirWay.get(key);
  if (!page) {
    page = tasklistOf[list].getUserTasks({ userTasksRequest });
    pagesOnTheirWay.set(key, page);
    page.finally(() => pagesOnTheirWay.delete(key)).catch(() => {});
  }
  return page;
}

interface LoadedPage {
  userTasks: UserTask[];
  totalElements?: number;
  // The moment the user started to look at the list, as the server answered it with the first page.
  // Further requests of the same list send it, so the list does not move under the reader.
  startedAt?: string;
  // Counts the loads that failed, so the list shows each failure.
  failedLoads: number;
}

export interface TaskPage extends LoadedPage {
  // Draws a change into the loaded rows, for example the effect of the user's own action.
  changeRows: (userTaskIds: string[], change: (userTask: UserTask) => UserTask) => void;
}

// What the user chose to narrow down and order the list. Empty searches and no sort are left out of
// the request, so the server takes its default order.
export interface TaskListQuery {
  searchQueries: SearchQuery[];
  sort?: string;
  sortAscending?: boolean;
}

function requestOf(primaryFilter: UserTaskRetrieveMode, { searchQueries, sort, sortAscending }: TaskListQuery): UserTasksRequest {
  return {
    pageNumber: 0,
    pageSize,
    mode: primaryFilter,
    ...(searchQueries.length > 0 && { searchQueries }),
    ...(sort !== undefined && { sort, sortAscending }),
  };
}

// The first page of a task list for the primary filter the user chose, once that is known, and for
// the searches and the sort of the list. It loads again when the user opens another list, chooses
// another primary filter, searches for something else or sorts anew, also after a load failed. Each
// such load starts the list again, so it sends no start timestamp and the server takes a new one. A
// failed load shows no rows. A lost login is no failure: the client loads the page again for the
// login.
export function useTaskPage(list: TaskListName, primaryFilter: UserTaskRetrieveMode | undefined, query: TaskListQuery): TaskPage {
  const [page, setPage] = useState<LoadedPage>({ userTasks: [], failedLoads: 0 });
  // A new object with the same searches and sort must not load the list again.
  const queryAsText = JSON.stringify(query);

  useEffect(() => {
    if (!primaryFilter) {
      return;
    }
    let isStillWanted = true;
    askForThePage(list, requestOf(primaryFilter, JSON.parse(queryAsText))).then(
      (answer) => {
        if (isStillWanted) {
          setPage((earlier) => ({
            ...earlier,
            userTasks: answer.userTasks,
            totalElements: answer.page.totalElements,
            startedAt: answer.serverTimestamp,
          }));
        }
      },
      (error: unknown) => {
        console.warn('A page of the task list could not be loaded.', error);
        if (isStillWanted) {
          setPage((earlier) => ({ userTasks: [], failedLoads: earlier.failedLoads + 1 }));
        }
      },
    );
    return () => {
      isStillWanted = false;
    };
  }, [list, primaryFilter, queryAsText]);

  const changeRows = useCallback((userTaskIds: string[], change: (userTask: UserTask) => UserTask) => {
    setPage((earlier) => ({
      ...earlier,
      userTasks: earlier.userTasks.map((userTask) => (userTaskIds.includes(userTask.id) ? change(userTask) : userTask)),
    }));
  }, []);

  return useMemo(() => ({ ...page, changeRows }), [page, changeRows]);
}

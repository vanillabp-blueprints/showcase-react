import { useEffect, useState } from 'react';
import { OfficialTasklistApi, usersOwnTasksClient } from '../api/clients';
import type { UserTask, UserTaskRetrieveMode } from '../api/generated/official-gui-api';

export type TaskListName = 'allTasks' | 'myTasks';

// Each list asks its own base path. The backend decides which tasks belong to it, so `My tasks` is
// never `All tasks` with a filter on the assignee.
const tasklistOf: Record<TaskListName, OfficialTasklistApi> = {
  allTasks: new OfficialTasklistApi(),
  myTasks: new OfficialTasklistApi({ client: usersOwnTasksClient }),
};

// The number of rows of one page (`Q-PAGE-SIZE`).
export const pageSize = 20;

export interface TaskPage {
  userTasks: UserTask[];
  totalElements?: number;
}

// The first page of a task list for the primary filter the user chose. It loads again when the user
// opens another list or chooses another primary filter.
export function useTaskPage(list: TaskListName, primaryFilter: UserTaskRetrieveMode): TaskPage {
  const [page, setPage] = useState<TaskPage>({ userTasks: [] });

  useEffect(() => {
    let isStillWanted = true;
    tasklistOf[list]
      .getUserTasks({ userTasksRequest: { pageNumber: 0, pageSize, mode: primaryFilter } })
      .then((answer) => {
        if (isStillWanted) {
          setPage({ userTasks: answer.userTasks, totalElements: answer.page.totalElements });
        }
      });
    return () => {
      isStillWanted = false;
    };
  }, [list, primaryFilter]);

  return page;
}

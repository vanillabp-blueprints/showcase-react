import { OfficialTasklistApi, usersOwnTasksClient } from '../api/clients';
import type { ListOfSettings } from '../settings/settingKeys';

export type TaskListName = 'allTasks' | 'myTasks';

// Each list asks its own base path. The backend decides which tasks belong to it, so `My tasks` is
// never `All tasks` with a filter on the assignee.
export const tasklistOf: Record<TaskListName, OfficialTasklistApi> = {
  allTasks: new OfficialTasklistApi(),
  myTasks: new OfficialTasklistApi({ client: usersOwnTasksClient }),
};

// The name under which each task list keeps its settings.
export const settingsOfTheList: Record<TaskListName, ListOfSettings> = { allTasks: 'all-tasks', myTasks: 'my-tasks' };

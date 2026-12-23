import type { UserTask } from '../../api/generated/official-gui-api';
import { tasksThatAllow, type TaskAction } from '../../tasks/actionAvailability';
import { stateOf } from '../rowLook';

// The bulk actions that change who works on a task. With an ended or a suspended task in the
// selection they ask first, because the server refuses the whole request with 409 for such a task.
// The user decides whether the rest goes out without them.
const actionsThatAskFirst: TaskAction[] = ['claim', 'propose'];

export type ActionThatAsksFirst = 'claim' | 'propose';

// What a bulk action does with the selected tasks. Follow-up and note leave out the ended tasks
// without a question, and read and unread go out for all tasks; `tasksThatAllow` knows both.
export function planOfTheBulkAction(action: TaskAction, selectedTasks: UserTask[]) {
  const tasksToSend = tasksThatAllow(selectedTasks, action);
  const holdsEndedOrSuspendedTasks = selectedTasks.some((userTask) => stateOf(userTask) !== 'active');
  return {
    tasksToSend,
    asksFirst: actionsThatAskFirst.includes(action) && holdsEndedOrSuspendedTasks && tasksToSend.length > 0,
  };
}

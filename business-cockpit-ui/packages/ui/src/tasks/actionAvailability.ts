import type { UserTask } from '../api/generated/official-gui-api';
import { stateOf } from '../lists/rowLook';

export type TaskAction = 'claim' | 'giveBack' | 'propose' | 'removeCandidate' | 'followUp' | 'note' | 'markAsRead';

// The actions that change who works on a task. Nobody can work on a suspended task.
const actionsOnTheWork: TaskAction[] = ['claim', 'giveBack', 'propose', 'removeCandidate'];

// An ended task is a record: the server refuses every change to it with 409, so the user interface
// does not offer one. Only the read marker still changes, because it only switches off the bold row.
// A suspended task keeps follow-up, note and the read marker, because they organise the user's own
// work and do not touch the task in the BPMS.
export function mayActOn(userTask: UserTask, action: TaskAction) {
  switch (stateOf(userTask)) {
    case 'completed':
    case 'cancelled':
      return action === 'markAsRead';
    case 'suspended':
      return !actionsOnTheWork.includes(action);
    case 'active':
      return true;
  }
}

export function tasksThatAllow(userTasks: UserTask[], action: TaskAction) {
  return userTasks.filter((userTask) => mayActOn(userTask, action));
}

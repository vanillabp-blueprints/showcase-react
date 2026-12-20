import type { UserTask } from '../api/generated/official-gui-api';
import { stateOf } from '../lists/rowLook';

export type TaskAction = 'claim' | 'giveBack' | 'propose' | 'removeCandidate' | 'followUp' | 'note' | 'markAsRead';

// An ended task is a record: the server refuses every change to it with 409, so the user interface
// does not offer one. Only the read marker still changes, because it only switches off the bold row.
export function mayActOn(userTask: UserTask, action: TaskAction) {
  const state = stateOf(userTask);
  const hasEnded = state === 'completed' || state === 'cancelled';
  return !hasEnded || action === 'markAsRead';
}

export function tasksThatAllow(userTasks: UserTask[], action: TaskAction) {
  return userTasks.filter((userTask) => mayActOn(userTask, action));
}

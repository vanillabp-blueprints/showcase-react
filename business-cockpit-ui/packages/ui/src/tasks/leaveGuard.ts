import type { User, UserTask } from '../api/generated/official-gui-api';

// The user may lose input only on a task they can still change: it is active, that is neither
// completed nor cancelled, and the user holds it. For any other task the cockpit does not ask.
export function mayLoseInput(userTask: UserTask, currentUser: User) {
  return !userTask.endedAt && userTask.assignee?.id === currentUser.id;
}

// The browser asks before the tab closes or reloads. It shows its own text, so the page gives none.
function warnOnLeave(event: BeforeUnloadEvent) {
  event.preventDefault();
}

let isInputAtRisk = false;

/**
 * Warns on closing the task tab while input may be lost, and stops warning as soon as it may not,
 * for example right after the task ended or left the user. The task tab holds one task only.
 */
export function guardTheInput(mayInputBeLost: boolean) {
  if (mayInputBeLost === isInputAtRisk) return;
  isInputAtRisk = mayInputBeLost;
  if (mayInputBeLost) {
    window.addEventListener('beforeunload', warnOnLeave);
  } else {
    window.removeEventListener('beforeunload', warnOnLeave);
  }
}

/** Whether input may be lost now, checked at the moment of the click. */
export function isInputAtRiskNow() {
  return isInputAtRisk;
}

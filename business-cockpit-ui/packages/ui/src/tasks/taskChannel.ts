// The channel between the tabs of the cockpit. The task tab names a task on it when the user
// changed it there, so a list in another tab reads that row again at once. The update stream comes
// later and sends nothing at all for read and unread.

const nameOfTheChannel = 'bc-cockpit';

interface TaskChanged {
  type: 'task-changed';
  userTaskId: string;
}

// One channel for the whole page. A message reaches every other channel of the same name, in every
// tab of the cockpit, but not the channel that sent it.
let channel: BroadcastChannel | undefined;

function theChannel() {
  channel ??= new BroadcastChannel(nameOfTheChannel);
  return channel;
}

/** Tells the lists in the other tabs that the server accepted a change of this task. */
export function tellTheListsThatTheTaskChanged(userTaskId: string) {
  const message: TaskChanged = { type: 'task-changed', userTaskId };
  theChannel().postMessage(message);
}

/** Calls the listener with the id of each task another tab changed. The answer stops listening. */
export function listenToTasksChangedInOtherTabs(listener: (userTaskId: string) => void) {
  const takeTheMessage = (event: MessageEvent) => {
    const message = event.data as Partial<TaskChanged> | undefined;
    if (message?.type === 'task-changed' && typeof message.userTaskId === 'string') {
      listener(message.userTaskId);
    }
  };
  theChannel().addEventListener('message', takeTheMessage);
  return () => theChannel().removeEventListener('message', takeTheMessage);
}

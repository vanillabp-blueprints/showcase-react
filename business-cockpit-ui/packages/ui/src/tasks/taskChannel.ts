// The channel between the tabs of the cockpit. The task tab names a task on it when the user
// changed it there, so a list in another tab reads that row again at once. The update stream comes
// later and sends nothing at all for read and unread. The task tab also asks on it whether a list is
// alive, when it goes back to the list and has no opener to find it. The channel works without any
// reference to another window, so also in a tab opened with "open in new tab".

const nameOfTheChannel = 'bc-cockpit';

interface TaskChanged {
  type: 'task-changed';
  userTaskId: string;
}

interface ListPing {
  type: 'list-ping';
  id: string;
}

interface ListPong {
  type: 'list-pong';
  id: string;
  visible: boolean;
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

/** Answers every question of a task tab whether a list is alive, with whether this list is seen. The answer stops answering. */
export function answerAsAList() {
  const answerThePing = (event: MessageEvent) => {
    const message = event.data as Partial<ListPing> | undefined;
    if (message?.type === 'list-ping' && typeof message.id === 'string') {
      const answer: ListPong = { type: 'list-pong', id: message.id, visible: document.visibilityState === 'visible' };
      theChannel().postMessage(answer);
    }
  };
  theChannel().addEventListener('message', answerThePing);
  return () => theChannel().removeEventListener('message', answerThePing);
}

/** Whether a list in another tab answers within the time. The first answer is enough. */
export function isAListAlive(timeoutInMilliseconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const takeTheAnswer = (event: MessageEvent) => {
      const message = event.data as Partial<ListPong> | undefined;
      if (message?.type === 'list-pong' && message.id === id) {
        stopWaiting(true);
      }
    };
    const timer = setTimeout(() => stopWaiting(false), timeoutInMilliseconds);
    function stopWaiting(isAlive: boolean) {
      clearTimeout(timer);
      theChannel().removeEventListener('message', takeTheAnswer);
      resolve(isAlive);
    }
    theChannel().addEventListener('message', takeTheAnswer);
    const question: ListPing = { type: 'list-ping', id };
    theChannel().postMessage(question);
  });
}

import { guiApiBasePath } from '../api/basePath';
import type { UserTaskUpdate } from '../api/generated/cockpit-gui-api';

type UserTaskUpdateListener = (update: UserTaskUpdate) => void;

const listeners = new Set<UserTaskUpdateListener>();
let stream: EventSource | undefined;
let pauseBeforeTheNextTry = 1000;
const longestPause = 15000;

function tellTheListeners(message: MessageEvent<string>) {
  const updates = JSON.parse(message.data) as UserTaskUpdate[];
  for (const update of updates) {
    listeners.forEach((listener) => listener(update));
  }
}

// One stream per browser tab. A stream the server closed connects again after a pause that grows
// with every failed try, up to 15 seconds. The browser tries again on its own after a lost
// connection, as long as the stream is not closed.
function connect() {
  stream = new EventSource(`${guiApiBasePath}/updates`);
  stream.addEventListener('UserTask', tellTheListeners);
  stream.addEventListener('open', () => {
    pauseBeforeTheNextTry = 1000;
  });
  stream.addEventListener('error', () => {
    if (stream?.readyState === EventSource.CLOSED) {
      stream = undefined;
      setTimeout(() => listeners.size > 0 && !stream && connect(), pauseBeforeTheNextTry);
      pauseBeforeTheNextTry = Math.min(pauseBeforeTheNextTry * 2, longestPause);
    }
  });
}

// Listens to the events `UserTask` of the update stream. An event only names a task; whoever
// listens reads the task again. The stream opens with the first listener.
export function listenToUserTaskUpdates(listener: UserTaskUpdateListener) {
  listeners.add(listener);
  if (!stream) {
    connect();
  }
  return () => {
    listeners.delete(listener);
  };
}

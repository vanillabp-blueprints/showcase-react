import { guiApiBasePath } from '../api/basePath';
import type { UserTaskUpdate, WorkflowUpdate } from '../api/generated/cockpit-gui-api';

type UpdateListener<Update> = (update: Update) => void;

// The listeners of each event of the stream: `UserTask` for user tasks, `Workflow` for cases.
const listenersOf = {
  UserTask: new Set<UpdateListener<UserTaskUpdate>>(),
  Workflow: new Set<UpdateListener<WorkflowUpdate>>(),
};
type NameOfAnEvent = keyof typeof listenersOf;

let stream: EventSource | undefined;
let pauseBeforeTheNextTry = 1000;
const longestPause = 15000;

const hasListeners = () => listenersOf.UserTask.size > 0 || listenersOf.Workflow.size > 0;

function tellTheListenersOf(name: NameOfAnEvent) {
  return (message: MessageEvent<string>) => {
    const updates = JSON.parse(message.data) as Array<UserTaskUpdate & WorkflowUpdate>;
    for (const update of updates) {
      listenersOf[name].forEach((listener) => listener(update));
    }
  };
}

// One stream per browser tab. A stream the server closed connects again after a pause that grows
// with every failed try, up to 15 seconds. The browser tries again on its own after a lost
// connection, as long as the stream is not closed.
function connect() {
  stream = new EventSource(`${guiApiBasePath}/updates`);
  stream.addEventListener('UserTask', tellTheListenersOf('UserTask'));
  stream.addEventListener('Workflow', tellTheListenersOf('Workflow'));
  stream.addEventListener('open', () => {
    pauseBeforeTheNextTry = 1000;
  });
  stream.addEventListener('error', () => {
    if (stream?.readyState === EventSource.CLOSED) {
      stream = undefined;
      setTimeout(() => hasListeners() && !stream && connect(), pauseBeforeTheNextTry);
      pauseBeforeTheNextTry = Math.min(pauseBeforeTheNextTry * 2, longestPause);
    }
  });
}

function listenTo<Update>(listeners: Set<UpdateListener<Update>>, listener: UpdateListener<Update>) {
  listeners.add(listener);
  if (!stream) {
    connect();
  }
  return () => {
    listeners.delete(listener);
  };
}

// Listens to the events `UserTask` of the update stream. An event only names a task; whoever
// listens reads the task again. The stream opens with the first listener.
export function listenToUserTaskUpdates(listener: UpdateListener<UserTaskUpdate>) {
  return listenTo(listenersOf.UserTask, listener);
}

// Listens to the events `Workflow` of the update stream, in the same way, for cases.
export function listenToWorkflowUpdates(listener: UpdateListener<WorkflowUpdate>) {
  return listenTo(listenersOf.Workflow, listener);
}

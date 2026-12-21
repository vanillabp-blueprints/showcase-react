import { guiApiBasePath } from '../api/basePath';
import type { UserTaskUpdate, WorkflowUpdate } from '../api/generated/cockpit-gui-api';

// A `RELOAD` of the stream, with the connection it came on. Every connection starts with one.
export interface ReloadOfTheStream {
  connection: number;
  isTheFirstOfTheConnection: boolean;
}

type UpdateListener<Update> = (update: Update, reload?: ReloadOfTheStream) => void;
type DeliveryListener = () => void;

// The listeners of each event of the stream: `UserTask` for user tasks, `Workflow` for cases. A
// listener of updates hears each entry of a delivery, a listener of deliveries hears each delivery
// once, however many entries it holds.
const listenersOf = {
  UserTask: { updates: new Set<UpdateListener<UserTaskUpdate>>(), deliveries: new Set<DeliveryListener>() },
  Workflow: { updates: new Set<UpdateListener<WorkflowUpdate>>(), deliveries: new Set<DeliveryListener>() },
};
export type NameOfAnEvent = keyof typeof listenersOf;

let stream: EventSource | undefined;
// Counts the connections, so a list can tell the first `RELOAD` of the connection it started with.
let connection = 0;
let isOpen = false;
const kindsWithAReloadOnThisConnection = new Set<NameOfAnEvent>();
const firstPause = 1000;
const longestPause = 15000;
let pauseAfterAFailedTry = firstPause;

const hasListeners = () => Object.values(listenersOf).some(({ updates, deliveries }) => updates.size > 0 || deliveries.size > 0);

function tellTheListenersOf(name: NameOfAnEvent) {
  return (message: MessageEvent<string>) => {
    const updates = JSON.parse(message.data) as Array<UserTaskUpdate & WorkflowUpdate>;
    for (const update of updates) {
      let reload: ReloadOfTheStream | undefined;
      if (update.event.type === 'RELOAD') {
        reload = { connection, isTheFirstOfTheConnection: !kindsWithAReloadOnThisConnection.has(name) };
        kindsWithAReloadOnThisConnection.add(name);
      }
      listenersOf[name].updates.forEach((listener) => listener(update, reload));
    }
    listenersOf[name].deliveries.forEach((listener) => listener());
  };
}

// One stream per browser tab. A stream ends in order when its login expires or the server shuts
// down. That is normal, and the tab connects again at once, not after the pause of the browser. A
// try that fails waits before the next one, longer after each failure, up to 15 seconds.
function connect() {
  connection += 1;
  isOpen = false;
  kindsWithAReloadOnThisConnection.clear();
  const thisStream = new EventSource(`${guiApiBasePath}/updates`);
  stream = thisStream;
  thisStream.addEventListener('UserTask', tellTheListenersOf('UserTask'));
  thisStream.addEventListener('Workflow', tellTheListenersOf('Workflow'));
  thisStream.addEventListener('open', () => {
    isOpen = true;
    pauseAfterAFailedTry = firstPause;
  });
  thisStream.addEventListener('error', () => {
    if (stream !== thisStream) return;
    const wasOpen = isOpen;
    thisStream.close();
    stream = undefined;
    isOpen = false;
    const pause = wasOpen ? 0 : pauseAfterAFailedTry;
    if (!wasOpen) {
      pauseAfterAFailedTry = Math.min(pauseAfterAFailedTry * 2, longestPause);
    }
    setTimeout(() => hasListeners() && !stream && connect(), pause);
  });
}

function listenTo<Listener>(listeners: Set<Listener>, listener: Listener) {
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
  return listenTo(listenersOf.UserTask.updates, listener);
}

// Listens to the events `Workflow` of the update stream, in the same way, for cases.
export function listenToWorkflowUpdates(listener: UpdateListener<WorkflowUpdate>) {
  return listenTo(listenersOf.Workflow.updates, listener);
}

// Listens to the events of one kind, `UserTask` or `Workflow`, for a part that serves both kinds,
// such as the one list component.
export function listenToUpdatesOf(name: NameOfAnEvent, listener: UpdateListener<UserTaskUpdate | WorkflowUpdate>) {
  return listenTo(listenersOf[name].updates as Set<UpdateListener<UserTaskUpdate | WorkflowUpdate>>, listener);
}

// Hears once per delivery of one kind, for example to ask the counts again.
export function listenToDeliveriesOf(name: NameOfAnEvent, listener: DeliveryListener) {
  return listenTo(listenersOf[name].deliveries, listener);
}

// Decides for one list which `RELOAD` it takes. Call it when the list sends its first request. A
// new stream starts with a `RELOAD`, only for a list that loaded before the stream was open. A list
// whose first request went out on an open stream has seen every change since, so it skips that
// first `RELOAD`. A stream that connects again starts with a `RELOAD` every list takes, because
// changes may have fallen into the gap.
export function whichReloadsToTake() {
  const connectionAtTheFirstRequest = connection;
  const wasOpenAtTheFirstRequest = isOpen;
  return ({ connection: connectionOfTheReload, isTheFirstOfTheConnection }: ReloadOfTheStream) =>
    !(wasOpenAtTheFirstRequest && isTheFirstOfTheConnection && connectionOfTheReload === connectionAtTheFirstRequest);
}

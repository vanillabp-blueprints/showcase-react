import { guiApiBasePath } from '../api/basePath';
import { doBeforeEveryRequest, loadThePageAgainForTheLogin, unauthorized } from '../api/client';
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

// Counts the connections, so a list can tell the first `RELOAD` of the connection it started with.
let connection = 0;
let isConnecting = false;
let isOpen = false;
// After a 401 the page goes to the login, and the stream tries no more.
let hasLostTheLogin = false;
let nextTry: ReturnType<typeof setTimeout> | undefined;
const kindsWithAReloadOnThisConnection = new Set<NameOfAnEvent>();
const firstPause = 1000;
const longestPause = 15000;
let pauseBeforeTheNextTry = firstPause;

const hasListeners = () => Object.values(listenersOf).some(({ updates, deliveries }) => updates.size > 0 || deliveries.size > 0);

function tellTheListenersOf(name: NameOfAnEvent, data: string) {
  const updates = JSON.parse(data) as Array<UserTaskUpdate & WorkflowUpdate>;
  for (const update of updates) {
    let reload: ReloadOfTheStream | undefined;
    if (update.event.type === 'RELOAD') {
      reload = { connection, isTheFirstOfTheConnection: !kindsWithAReloadOnThisConnection.has(name) };
      kindsWithAReloadOnThisConnection.add(name);
    }
    listenersOf[name].updates.forEach((listener) => listener(update, reload));
  }
  listenersOf[name].deliveries.forEach((listener) => listener());
}

// One event of the stream, as the lines between two empty lines carry it: its name and its data.
function takeTheEvent(lines: string) {
  let name = 'message';
  const data: string[] = [];
  for (const line of lines.split(/\r?\n/)) {
    const field = line.slice(0, line.indexOf(':') < 0 ? line.length : line.indexOf(':'));
    const value = line.slice(field.length + 1).replace(/^ /, '');
    if (field === 'event') name = value;
    if (field === 'data') data.push(value);
  }
  if (name in listenersOf && data.length > 0) {
    tellTheListenersOf(name as NameOfAnEvent, data.join('\n'));
  }
}

// Reads the events until the server ends the stream. A lost connection throws.
async function readTheEvents(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const events = (rest + decoder.decode(value, { stream: true })).split(/\r?\n\r?\n/);
    rest = events.pop() ?? '';
    events.forEach(takeTheEvent);
  }
}

function tryAgainIn(pause: number) {
  nextTry = setTimeout(() => {
    nextTry = undefined;
    if (hasListeners()) void connect();
  }, pause);
}

// One stream per browser tab, read with `fetch`, so the tab sees the status of the answer and can
// tell an end in order from a lost connection. A stream ends in order when its login expires or the
// server shuts down. That is normal, and the tab connects again at once. After a lost connection or
// a failed try it waits, 1 second first and twice as long after each failure, up to 15 seconds. A
// 401 means the login is gone: the stream stops, and the page goes to the login like on any other
// 401.
async function connect() {
  connection += 1;
  isConnecting = true;
  isOpen = false;
  kindsWithAReloadOnThisConnection.clear();
  try {
    const answer = await fetch(`${guiApiBasePath}/updates`, { headers: { Accept: 'text/event-stream' }, cache: 'no-store' });
    if (answer.status === unauthorized) {
      hasLostTheLogin = true;
      loadThePageAgainForTheLogin();
      return;
    }
    if (!answer.ok || !answer.body) {
      throw new Error(`The update stream answered ${answer.status}.`);
    }
    isOpen = true;
    pauseBeforeTheNextTry = firstPause;
    await readTheEvents(answer.body);
    isOpen = false;
    tryAgainIn(0);
  } catch {
    isOpen = false;
    tryAgainIn(pauseBeforeTheNextTry);
    pauseBeforeTheNextTry = Math.min(pauseBeforeTheNextTry * 2, longestPause);
  } finally {
    isConnecting = false;
  }
}

// Before every ordinary request, a stream that waits for its next try connects at once. Otherwise a
// change the request causes could fall into the gap.
function connectAtOnceIfWaiting() {
  if (nextTry === undefined) return;
  clearTimeout(nextTry);
  nextTry = undefined;
  void connect();
}

doBeforeEveryRequest(connectAtOnceIfWaiting);

function listenTo<Listener>(listeners: Set<Listener>, listener: Listener) {
  listeners.add(listener);
  if (!isConnecting && !isOpen && nextTry === undefined && !hasLostTheLogin) {
    void connect();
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

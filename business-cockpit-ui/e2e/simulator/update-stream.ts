// The update stream of the simulator, `GET /gui/api/v1/updates`, a short form of the stream of the
// cockpit. It starts with a `RELOAD` of each kind, sends a ping, and then an event `UserTask` for
// each change of a user task, and an event `Workflow` for each change of a case. When the follow-up
// date of a user task comes, it sends a `FOLLOWUP`. It sends every
// change to every stream: an event only names the task or the case, and the user interface asks the
// server, which answers only what the user may see.

import type { ServerResponse } from 'node:http';
import type { InitiatorKind, UserTaskUpdate, WorkflowUpdate } from './generated/cockpit-gui-api/types.gen.ts';
import type { UserTaskChangeListener, WorkflowChangeListener } from './store.ts';

const openStreams = new Set<ServerResponse>();
// While a test holds the events back, changes reach no stream, as in the gap of a lost connection.
let areTheEventsHeldBack = false;

// Like the cockpit, the simulator indents the JSON, so the data of one event spans several
// `data:` lines.
function send(response: ServerResponse, name: string, data: unknown) {
  const dataLines = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `data: ${line}\n`)
    .join('');
  response.write(`event: ${name}\n${dataLines}\n`);
}

function userTaskUpdate(id: string, type: UserTaskUpdate['event']['type'], initiatorKind?: InitiatorKind, initiator?: string): UserTaskUpdate {
  return { event: { id, name: 'UserTask', type, initiatorKind, initiator }, source: 'UserTask', timestamp: Date.now() };
}

// A test may hold the first `RELOAD` of new streams back for a while, so that a list surely sends
// its first request on a stream that is open but has not sent its `RELOAD` yet.
let delayOfTheFirstReload = 0;

export function delayTheFirstReload(milliseconds: number) {
  delayOfTheFirstReload = milliseconds;
}

export function openUpdateStream(response: ServerResponse) {
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  response.flushHeaders();
  openStreams.add(response);
  response.on('close', () => openStreams.delete(response));
  // A new stream starts with a `RELOAD` for every kind.
  const sendTheFirstReloads = () => {
    if (!openStreams.has(response)) return;
    send(response, 'UserTask', [userTaskUpdate('', 'RELOAD')]);
    send(response, 'Workflow', [workflowReload()]);
  };
  if (delayOfTheFirstReload > 0) {
    setTimeout(sendTheFirstReloads, delayOfTheFirstReload);
  } else {
    sendTheFirstReloads();
  }
  setTimeout(() => {
    if (openStreams.has(response)) {
      send(response, 'ping', { id: 'ping', name: 'ping' });
    }
  }, 300);
}

function workflowReload(): WorkflowUpdate {
  return { event: { id: '', name: 'Workflow', type: 'RELOAD' }, source: 'Workflow', timestamp: Date.now() };
}

// A test asks every stream to load its lists of one kind again, as the cockpit does when a stream
// had to forget ids.
export function sendReload(kind: 'UserTask' | 'Workflow') {
  for (const response of openStreams) {
    send(response, kind, [kind === 'UserTask' ? userTaskUpdate('', 'RELOAD') : workflowReload()]);
  }
}

// Ends every stream in order, as the cockpit does when a login expires or the server shuts down.
export function endAllStreams() {
  for (const response of openStreams) {
    response.end();
  }
  openStreams.clear();
}

// Breaks every stream off, as a lost connection does: the browser sees no end in order.
export function breakAllStreams() {
  for (const response of openStreams) {
    response.destroy();
  }
  openStreams.clear();
}

// An event a test made up: it names user tasks and who changed them, with nothing changed. All
// entries go out as one delivery.
export interface MadeUpEvent {
  id: string;
  initiatorKind?: InitiatorKind;
  initiator?: string;
}

export function sendMadeUpEvents(events: MadeUpEvent[]) {
  const updates = events.map(({ id, initiatorKind, initiator }) => userTaskUpdate(id, 'UPDATE', initiatorKind, initiator));
  for (const response of openStreams) {
    send(response, 'UserTask', updates);
  }
}

export function holdTheEventsBack(holdBack: boolean) {
  areTheEventsHeldBack = holdBack;
}

// The follow-up date of a user task has come: it belongs to the open tasks without follow-up again.
// Such an event names nobody who made a change.
export const sendFollowUp = (userTaskId: string, workflowModuleId: string | undefined) => {
  if (areTheEventsHeldBack) return;
  for (const response of openStreams) {
    send(response, 'UserTask', [{ ...userTaskUpdate(userTaskId, 'FOLLOWUP'), workflowModuleId }]);
  }
};

export const sendUserTaskChange: UserTaskChangeListener = (userTaskId, workflowModuleId, initiator) => {
  if (areTheEventsHeldBack) return;
  const update = {
    ...userTaskUpdate(userTaskId, 'UPDATE', initiator ? 'USER' : 'SYSTEM', initiator),
    workflowModuleId,
  };
  for (const response of openStreams) {
    send(response, 'UserTask', [update]);
  }
};

export const sendWorkflowChange: WorkflowChangeListener = (workflowId, workflowModuleId, initiator) => {
  if (areTheEventsHeldBack) return;
  const update: WorkflowUpdate = {
    event: { id: workflowId, name: 'Workflow', type: 'UPDATE', initiatorKind: initiator ? 'USER' : 'SYSTEM', initiator },
    source: 'Workflow',
    timestamp: Date.now(),
    workflowModuleId,
  };
  for (const response of openStreams) {
    send(response, 'Workflow', [update]);
  }
};

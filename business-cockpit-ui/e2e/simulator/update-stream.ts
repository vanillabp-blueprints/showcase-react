// The update stream of the simulator, `GET /gui/api/v1/updates`, a short form of the stream of the
// cockpit. It starts with a `RELOAD` of user tasks, sends a ping, and then an event `UserTask` for
// each change of a user task. It sends every change to every stream: an event only names the task,
// and the user interface asks the server, which answers only what the user may see.

import type { ServerResponse } from 'node:http';
import type { InitiatorKind, UserTaskUpdate } from './generated/cockpit-gui-api/types.gen.ts';
import type { UserTaskChangeListener } from './store.ts';

const openStreams = new Set<ServerResponse>();

function send(response: ServerResponse, name: string, data: unknown) {
  response.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

function userTaskUpdate(id: string, type: UserTaskUpdate['event']['type'], initiatorKind?: InitiatorKind, initiator?: string): UserTaskUpdate {
  return { event: { id, name: 'UserTask', type, initiatorKind, initiator }, source: 'UserTask', timestamp: Date.now() };
}

export function openUpdateStream(response: ServerResponse) {
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  openStreams.add(response);
  response.on('close', () => openStreams.delete(response));
  send(response, 'UserTask', [userTaskUpdate('', 'RELOAD')]);
  setTimeout(() => {
    if (openStreams.has(response)) {
      send(response, 'ping', { id: 'ping', name: 'ping' });
    }
  }, 300);
}

export const sendUserTaskChange: UserTaskChangeListener = (userTaskId, workflowModuleId, initiator) => {
  const update = {
    ...userTaskUpdate(userTaskId, 'UPDATE', initiator ? 'USER' : 'SYSTEM', initiator),
    workflowModuleId,
  };
  for (const response of openStreams) {
    send(response, 'UserTask', [update]);
  }
};

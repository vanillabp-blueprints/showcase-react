// The paths of the dev shell simulator API that belong to the simulator alone: the choice of a
// made-up user below `/dev-shell/user`, and what a test reads, resets or fills below
// `/simulator-api`.
// They follow `dev-shell-simulator-api.yaml` of the Business Cockpit. None needs a login. The paths
// below `/simulator-api/updates` are the simulator's own: they steer the update stream for the
// tests of the live updates.

import { reportBulkData } from './bulkData.ts';
import { workflowModuleAsTheCockpitAnswersIt } from './gui-api.ts';
import type { SimulatorStore } from './store.ts';
import { breakAllStreams, delayTheFirstReload, endAllStreams, holdTheEventsBack, sendMadeUpEvents, sendReload, type MadeUpEvent } from './update-stream.ts';
import { testUserById, testUsers, type TestUser } from './users.ts';

export const signOutUserId = '---';

export interface DevShellAnswer {
  status: number;
  json?: unknown;
  text?: string;
  // The id of the user the login cookie names from now on, or null to remove the cookie.
  signedInUserId?: string | null;
}

function asDevShellUser(user: TestUser) {
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, groups: user.groups };
}

export function answerDevShellRequest(
  store: SimulatorStore,
  currentUser: TestUser | undefined,
  method: string,
  path: string,
  query: URLSearchParams,
  body?: unknown,
): DevShellAnswer | undefined {
  if (method === 'GET' && path === '/dev-shell/user/all/id') {
    return { status: 200, json: testUsers.map((user) => user.id) };
  }
  if (method === 'GET' && path === '/dev-shell/user/all') {
    return { status: 200, json: testUsers.map(asDevShellUser) };
  }
  if (method === 'GET' && path === '/dev-shell/user/') {
    return currentUser ? { status: 200, text: currentUser.id } : { status: 404 };
  }
  if (method === 'GET' && path === '/dev-shell/user/details') {
    return currentUser ? { status: 200, json: asDevShellUser(currentUser) } : { status: 404 };
  }
  const userIdOfPath = /^\/dev-shell\/user\/([^/]*)$/.exec(path)?.[1];
  if (userIdOfPath !== undefined) {
    const userId = decodeURIComponent(userIdOfPath);
    if (method === 'POST' && userId === signOutUserId) {
      return { status: 200, signedInUserId: null };
    }
    if (method === 'POST' && userId.trim() === '') {
      return { status: 400 };
    }
    const user = testUserById(userId);
    if (method === 'GET') {
      return user ? { status: 200, json: asDevShellUser(user) } : { status: 404 };
    }
    if (method === 'POST') {
      return user ? { status: 200, signedInUserId: user.id } : { status: 404 };
    }
  }
  if (method === 'GET' && path === '/simulator-api/workflow-module') {
    const user = testUserById(query.get('user') ?? undefined);
    if (!user) {
      return { status: 404 };
    }
    return { status: 200, json: { modules: store.workflowModulesVisibleTo(user.groups).map(workflowModuleAsTheCockpitAnswersIt) } };
  }
  const registeredModuleId = /^\/simulator-api\/workflow-module\/([^/]+)$/.exec(path)?.[1];
  if (method === 'DELETE' && registeredModuleId) {
    return { status: store.forgetWorkflowModule(decodeURIComponent(registeredModuleId)) ? 204 : 404 };
  }
  if (method === 'DELETE' && path === '/simulator-api/data') {
    store.forgetAllUserTasksAndCases();
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/bulk-data') {
    const numbers = ['openUserTasks', 'closedUserTasks', 'openCases', 'closedCases'].map((name) => Number(query.get(name) ?? 0));
    if (numbers.some((number) => !Number.isInteger(number) || number < 0)) {
      return { status: 400, text: "'openUserTasks', 'closedUserTasks', 'openCases' and 'closedCases' are numbers of rows, 0 or more." };
    }
    const [openUserTasks, closedUserTasks, openCases, closedCases] = numbers;
    reportBulkData(store, { openUserTasks, closedUserTasks, openCases, closedCases });
    return { status: 204 };
  }
  // The update stream, for the tests of the live updates.
  if (method === 'POST' && path === '/simulator-api/updates/reload') {
    const kind = query.get('kind') === 'Workflow' ? 'Workflow' : 'UserTask';
    sendReload(kind);
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/updates/end') {
    endAllStreams();
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/updates/break') {
    breakAllStreams();
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/updates/send') {
    if (!Array.isArray(body)) {
      return { status: 400, text: 'The body is a list of events, each with an id and optionally initiatorKind and initiator.' };
    }
    sendMadeUpEvents(body as MadeUpEvent[]);
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/updates/first-reload-delay') {
    delayTheFirstReload(Number(query.get('milliseconds') ?? 0));
    return { status: 204 };
  }
  if (method === 'POST' && path === '/simulator-api/updates/hold-back') {
    holdTheEventsBack(query.get('holdBack') !== 'false');
    return { status: 204 };
  }
  const reportedUserTaskId = /^\/simulator-api\/usertask\/([^/]+)\/report$/.exec(path)?.[1];
  if (method === 'GET' && reportedUserTaskId) {
    const report = store.lastReportOfUserTask(decodeURIComponent(reportedUserTaskId));
    return report ? { status: 200, json: report } : { status: 404 };
  }
  return undefined;
}

// The GUI API of the simulator, under `/gui/api/v1`, and the same API below
// `/official-api/gui/api/v1` for the dev shells. It answers what the end-to-end tests need.

import type { AppInformation } from './generated/cockpit-gui-api/types.gen.ts';
import type { User, WorkflowModule } from './generated/official-gui-api/types.gen.ts';
import type { RegisteredWorkflowModule, SimulatorStore } from './store.ts';
import type { TestUser } from './users.ts';

export const guiApiBasePath = '/gui/api/v1';
export const officialGuiApiBasePath = '/official-api/gui/api/v1';

export interface GuiApiAnswer {
  status: number;
  json?: unknown;
}

const appInformation: AppInformation = {
  titleShort: 'Cockpit',
  titleLong: 'ACME Business Cockpit',
  version: 'simulator',
};

const unauthorized: GuiApiAnswer = { status: 401 };

export function userAsTheCockpitAnswersIt(store: SimulatorStore, user: TestUser): User {
  return {
    id: user.id,
    display: `${user.firstName} ${user.lastName}`,
    displayShort: user.firstName,
    email: user.email,
    groups: store.groupsWithHierarchy(user.groups).map((group) => ({ id: group })),
  };
}

// The path below which a user interface reaches the module, as in the cockpit.
export function workflowModuleAsTheCockpitAnswersIt(module: RegisteredWorkflowModule): WorkflowModule {
  return {
    id: module.workflowModuleId,
    version: module.version,
    uri: (module.uri ? `/wm/${module.workflowModuleId}` : null) as string,
  };
}

// Answers a request below the base path of the GUI API, or undefined for a path the simulator
// does not know yet. The server logs such a path, so a missing answer shows at once.
export function answerGuiApiRequest(
  store: SimulatorStore,
  currentUser: TestUser | undefined,
  method: string,
  path: string,
): GuiApiAnswer | undefined {
  if (method === 'GET' && path === '/app/info') {
    return { status: 200, json: appInformation };
  }
  // Open to everybody, so the user interface can ask before anybody signed in.
  if (method === 'GET' && path === '/app/current-user') {
    return { status: 200, json: currentUser ? userAsTheCockpitAnswersIt(store, currentUser) : undefined };
  }
  if (!currentUser) {
    return unauthorized;
  }
  const visibleModules = () => store.workflowModulesVisibleTo(currentUser.groups);
  if (method === 'GET' && path === '/workflow-module') {
    return { status: 200, json: { modules: visibleModules().map(workflowModuleAsTheCockpitAnswersIt) } };
  }
  const workflowModuleId = /^\/workflow-module\/([^/]+)$/.exec(path)?.[1];
  if (method === 'GET' && workflowModuleId) {
    const module = visibleModules().find(({ workflowModuleId: id }) => id === decodeURIComponent(workflowModuleId));
    return module ? { status: 200, json: workflowModuleAsTheCockpitAnswersIt(module) } : { status: 404 };
  }
  return undefined;
}

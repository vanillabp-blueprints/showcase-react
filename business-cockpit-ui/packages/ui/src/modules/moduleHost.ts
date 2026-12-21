// The one module host of the user interface. Every list, page and the header asks it for the parts
// of the workflow modules, and nothing else loads a part. It also answers the requests of the parts
// with the GUI API of the cockpit.
import { createContext, useContext } from 'react';
import { BcRefusedError, createModuleHost, type ActionHandler, type ModuleHost } from '@acme/bc-module-host';
import { ACTIONS } from '@acme/bc-module-kit';
import { OfficialTasklistApi, OfficialWorkflowModulesApi } from '../api/clients';
import { GuiApiError } from '../api/client';
import type { User } from '../api/generated/official-gui-api';

const tasklist = new OfficialTasklistApi();
const workflowModules = new OfficialWorkflowModulesApi();
const notFound = 404;

// The registry reads the modules through the client of the GUI API, so a lost login loads the page
// again as for every other request.
const registrySources = {
  loadModules: async () => (await workflowModules.getWorkflowModules()).modules ?? [],
  loadModule: async (workflowModuleId: string) => {
    try {
      return await workflowModules.getWorkflowModule({ workflowModuleId });
    } catch (error) {
      // 404: the module does not exist, or the user may not see it. Then it has nothing to load.
      if (error instanceof GuiApiError && error.status === notFound) {
        return undefined;
      }
      throw error;
    }
  },
};

/** A refusal of the server reaches the part as REFUSED with the HTTP status; any other fault as FAILED. */
async function refusedWithItsStatus(request: () => Promise<unknown>) {
  try {
    await request();
  } catch (error) {
    if (error instanceof GuiApiError) {
      throw new BcRefusedError(error.status);
    }
    throw error;
  }
}

const userTaskIdOf = (args: Record<string, unknown>) => String(args.userTaskId);

// The four actions resolve with nothing once the server accepted the change. The part gets the new
// state of the user task when the host sets its property again.
const actionsOnUserTasks: Record<string, ActionHandler> = {
  [ACTIONS.USER_TASK_CLAIM]: (args) => refusedWithItsStatus(() => tasklist.claimTask({ userTaskId: userTaskIdOf(args) })),
  [ACTIONS.USER_TASK_UNCLAIM]: (args) => refusedWithItsStatus(() => tasklist.claimTask({ userTaskId: userTaskIdOf(args), unclaim: true })),
  [ACTIONS.USER_TASK_ASSIGN]: (args) =>
    refusedWithItsStatus(() => tasklist.assignTask({ userTaskId: userTaskIdOf(args), userId: String(args.userId) })),
  [ACTIONS.USER_TASK_UNASSIGN]: (args) =>
    refusedWithItsStatus(() => tasklist.assignTask({ userTaskId: userTaskIdOf(args), userId: String(args.userId), unassign: true })),
};

export function createTheModuleHost(currentUser: User, language: string): ModuleHost {
  return createModuleHost({
    ...registrySources,
    actions: actionsOnUserTasks,
    properties: { currentUser, language },
  });
}

export const ModuleHostContext = createContext<ModuleHost | undefined>(undefined);

export function useModuleHost(): ModuleHost {
  const moduleHost = useContext(ModuleHostContext);
  if (!moduleHost) {
    throw new Error('useModuleHost is used outside of the frame, which creates the module host once the user is known.');
  }
  return moduleHost;
}

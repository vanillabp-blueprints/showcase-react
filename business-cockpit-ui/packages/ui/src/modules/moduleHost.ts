// The one module host of the user interface. Every list, page and the header asks it for the parts
// of the workflow modules, and nothing else loads a part. It also answers the requests of the parts
// with the GUI API of the cockpit.
import { createContext, useContext } from 'react';
import { BcRefusedError, createModuleHost, type ActionHandler, type ModuleHost } from '@acme/bc-module-host';
import { ACTIONS } from '@acme/bc-module-kit';
import { OfficialTasklistApi, OfficialWorkflowlistApi, OfficialWorkflowModulesApi } from '../api/clients';
import { GuiApiError } from '../api/client';
import type { User } from '../api/generated/official-gui-api';
import { openTaskInATabOfItsOwn } from '../tasks/openTaskTab';
import { cockpitSurface, type NotificationLevel } from './cockpitSurface';

const tasklist = new OfficialTasklistApi();
const workflowlist = new OfficialWorkflowlistApi();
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
async function refusedWithItsStatus<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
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
  [ACTIONS.USER_TASK_CLAIM]: async (args) => {
    await refusedWithItsStatus(() => tasklist.claimTask({ userTaskId: userTaskIdOf(args) }));
  },
  [ACTIONS.USER_TASK_UNCLAIM]: async (args) => {
    await refusedWithItsStatus(() => tasklist.claimTask({ userTaskId: userTaskIdOf(args), unclaim: true }));
  },
  [ACTIONS.USER_TASK_ASSIGN]: async (args) => {
    await refusedWithItsStatus(() => tasklist.assignTask({ userTaskId: userTaskIdOf(args), userId: String(args.userId) }));
  },
  [ACTIONS.USER_TASK_UNASSIGN]: async (args) => {
    await refusedWithItsStatus(() => tasklist.assignTask({ userTaskId: userTaskIdOf(args), userId: String(args.userId), unassign: true }));
  },
  // A part opens a task the same way as the title of a task in a list.
  [ACTIONS.USER_TASK_OPEN]: (args) => openTaskInATabOfItsOwn(cockpitSurface.paths().task(userTaskIdOf(args))),
  // The part knows only the user task, so the cockpit reads it to know its case.
  [ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW]: async (args) => {
    const { workflowId } = await refusedWithItsStatus(() => tasklist.getUserTask({ userTaskId: userTaskIdOf(args) }));
    if (workflowId === undefined) {
      throw new Error(`The user task ${userTaskIdOf(args)} belongs to no case.`);
    }
    cockpitSurface.navigate(cockpitSurface.paths().workflow(workflowId));
  },
};

const actionsOnCases: Record<string, ActionHandler> = {
  [ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW]: ({ workflowId }) => cockpitSurface.navigate(cockpitSurface.paths().workflow(String(workflowId))),
  // `llatcup` true: only the user tasks this user may work on; false: every user task of the case.
  [ACTIONS.WORKFLOW_GET_USER_TASKS]: ({ workflowId, activeOnly, limitListAccordingToCurrentUsersPermissions }) =>
    refusedWithItsStatus(() =>
      workflowlist.getUserTasksOfWorkflow({
        workflowId: String(workflowId),
        llatcup: Boolean(limitListAccordingToCurrentUsersPermissions),
        userTasksRequest: { mode: activeOnly ? 'OpenTasksWithFollowUp' : 'All' },
      }),
    ),
};

const notificationLevels: NotificationLevel[] = ['info', 'success', 'warning', 'error'];

const actionsOnTheCockpit: Record<string, ActionHandler> = {
  [ACTIONS.COCKPIT_SHOW_NOTIFICATION]: ({ level, text, sticky }) => {
    const knownLevel = notificationLevels.find((known) => known === level) ?? 'info';
    cockpitSurface.showNotification({ level: knownLevel, text: String(text ?? ''), sticky: sticky === true });
  },
};

export function createTheModuleHost(currentUser: User, language: string): ModuleHost {
  return createModuleHost({
    ...registrySources,
    actions: { ...actionsOnUserTasks, ...actionsOnCases, ...actionsOnTheCockpit },
    openDialogFrame: cockpitSurface.openDialogFrame,
    // A fault of the module, which the user cannot fix, so the note stays until it is clicked away.
    whenADialogFails: ({ problem, moduleId, entry, element }) =>
      cockpitSurface.showNotification({ level: 'error', problem: { problem, moduleId, entry, element }, sticky: true }),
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

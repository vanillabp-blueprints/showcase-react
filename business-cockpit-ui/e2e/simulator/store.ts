// The data of the simulator, in memory only, like the dev shell simulator of VanillaBP.
// A user task is kept by its `userTaskId` and a case by its `workflowId`, as in the cockpit.
// The `id` of a report is the id of the event, never the key of a record.

import type {
  RegisterWorkflowModuleEvent,
  UserTaskLifecycleEvent,
  UserTaskUpdatedEvent,
  WorkflowLifecycleEvent,
  WorkflowUpdatedEvent,
} from './generated/bpms-api/types.gen.ts';

export type EndReason = 'COMPLETED' | 'CANCELLED';

export interface StoredUserTask extends Partial<UserTaskUpdatedEvent> {
  userTaskId: string;
  createdAt: string;
  endedAt?: string;
  endReason?: EndReason;
  suspendedAt?: string;
  // Written in the cockpit only, never by a report of a module.
  note?: string;
}

export interface StoredWorkflow extends Partial<WorkflowUpdatedEvent> {
  workflowId: string;
  createdAt: string;
  endedAt?: string;
  endReason?: EndReason;
  suspendedAt?: string;
  // Written in the cockpit only, never by a report of a module.
  note?: string;
}

export interface RegisteredWorkflowModule extends RegisterWorkflowModuleEvent {
  workflowModuleId: string;
  // Counts the registrations of the module: the first one is 0, each later one adds 1.
  version: number;
}

// Fields of a report that describe the event and not the record.
function withoutEventFields<T extends { id?: string; createdAt?: string }>(report: T) {
  const { id: _eventId, createdAt: _createdAt, ...record } = report;
  return record;
}

// Hears of every change of a user task: its id, its workflow module and the user who made it. A
// change reported by a workflow module names no user.
export type UserTaskChangeListener = (userTaskId: string, workflowModuleId: string | undefined, initiator?: string) => void;

// Hears of every change of a case, in the same way.
export type WorkflowChangeListener = (workflowId: string, workflowModuleId: string | undefined, initiator?: string) => void;

// Hears when the follow-up date of a user task has come.
export type FollowUpListener = (userTaskId: string, workflowModuleId: string | undefined) => void;

export class SimulatorStore {
  private readonly userTaskChangeListeners: UserTaskChangeListener[] = [];

  listenToUserTaskChanges(listener: UserTaskChangeListener) {
    this.userTaskChangeListeners.push(listener);
  }

  tellAboutUserTaskChange(userTaskId: string, initiator?: string) {
    this.changesOfTheData += 1;
    const workflowModuleId = this.userTasks.get(userTaskId)?.workflowModuleId;
    this.userTaskChangeListeners.forEach((listener) => listener(userTaskId, workflowModuleId, initiator));
    this.waitForTheFollowUpDate(userTaskId);
  }

  private readonly followUpListeners: FollowUpListener[] = [];
  private readonly followUpTimers = new Map<string, NodeJS.Timeout>();

  listenToFollowUps(listener: FollowUpListener) {
    this.followUpListeners.push(listener);
  }

  // Like the cockpit, the simulator tells when the follow-up date of an open user task has come.
  // It waits only for dates within the next hour; a test never waits longer.
  private waitForTheFollowUpDate(userTaskId: string) {
    clearTimeout(this.followUpTimers.get(userTaskId));
    this.followUpTimers.delete(userTaskId);
    const userTask = this.userTasks.get(userTaskId);
    const waitFor = userTask?.followUpDate === undefined ? Number.NaN : Date.parse(userTask.followUpDate) - Date.now();
    if (!userTask || userTask.endedAt !== undefined || !(waitFor > 0 && waitFor < 3_600_000)) {
      return;
    }
    const timer = setTimeout(() => {
      this.followUpTimers.delete(userTaskId);
      this.changesOfTheData += 1;
      this.followUpListeners.forEach((listener) => listener(userTaskId, userTask.workflowModuleId));
    }, waitFor);
    timer.unref();
    this.followUpTimers.set(userTaskId, timer);
  }

  private readonly workflowChangeListeners: WorkflowChangeListener[] = [];

  listenToWorkflowChanges(listener: WorkflowChangeListener) {
    this.workflowChangeListeners.push(listener);
  }

  tellAboutWorkflowChange(workflowId: string, initiator?: string) {
    this.changesOfTheData += 1;
    const workflowModuleId = this.workflows.get(workflowId)?.workflowModuleId;
    this.workflowChangeListeners.forEach((listener) => listener(workflowId, workflowModuleId, initiator));
  }

  // Counts every change of the user tasks and cases. A sorted list kept for paging is valid as long
  // as this number stays the same.
  changesOfTheData = 0;

  readonly workflowModules = new Map<string, RegisteredWorkflowModule>();
  readonly userTasks = new Map<string, StoredUserTask>();
  readonly workflows = new Map<string, StoredWorkflow>();
  // The settings of each user, by user id and key, as `customSettings` of the cockpit.
  readonly settingsOfUsers = new Map<string, Map<string, unknown>>();
  // When each user read a user task, by task and user id. The cockpit answers `read` per user.
  private readonly readsOfUserTasks = new Map<string, Map<string, string>>();
  // The last report which created, updated or ended a user task, exactly as it came in.
  private readonly lastReportsOfUserTasks = new Map<string, object>();

  // A test that counts or pages rows starts without the rows of earlier tests. The modules and the
  // settings stay.
  forgetAllUserTasksAndCases() {
    this.changesOfTheData += 1;
    this.followUpTimers.forEach((timer) => clearTimeout(timer));
    this.followUpTimers.clear();
    this.userTasks.clear();
    this.workflows.clear();
    this.lastReportsOfUserTasks.clear();
    this.readsOfUserTasks.clear();
  }

  whenUserReadTask(userTaskId: string, userId: string) {
    return this.readsOfUserTasks.get(userTaskId)?.get(userId);
  }

  markUserTaskAsRead(userTaskId: string, userId: string, read: boolean) {
    let reads = this.readsOfUserTasks.get(userTaskId);
    if (!reads) {
      reads = new Map();
      this.readsOfUserTasks.set(userTaskId, reads);
    }
    if (read) {
      reads.set(userId, new Date().toISOString());
    } else {
      reads.delete(userId);
    }
  }

  settingsOf(userId: string) {
    let settings = this.settingsOfUsers.get(userId);
    if (!settings) {
      settings = new Map();
      this.settingsOfUsers.set(userId, settings);
    }
    return settings;
  }

  lastReportOfUserTask(userTaskId: string) {
    return this.lastReportsOfUserTasks.get(userTaskId);
  }

  registerWorkflowModule(workflowModuleId: string, registration: RegisterWorkflowModuleEvent) {
    const earlierRegistration = this.workflowModules.get(workflowModuleId);
    const version = earlierRegistration ? earlierRegistration.version + 1 : 0;
    this.workflowModules.set(workflowModuleId, { ...registration, workflowModuleId, version });
  }

  // A test that registered a module takes it back, so later tests see the modules they expect.
  forgetWorkflowModule(workflowModuleId: string) {
    return this.workflowModules.delete(workflowModuleId);
  }

  // The groups of a user, completed by the group hierarchies of all registered modules, as the
  // cockpit does it: a member of `group` gets each of its `targets` as well.
  groupsWithHierarchy(groups: string[]) {
    const allGroups = new Set(groups);
    const hierarchies = [...this.workflowModules.values()].flatMap((module) => module.groupHierarchy ?? []);
    let grown = true;
    while (grown) {
      grown = false;
      for (const { group, targets } of hierarchies) {
        for (const target of group && allGroups.has(group) ? targets ?? [] : []) {
          grown ||= !allGroups.has(target);
          allGroups.add(target);
        }
      }
    }
    return [...allGroups];
  }

  // A module which registered groups is listed for a member of one of them. A module which
  // registered no groups, or an empty list, is listed for nobody.
  workflowModulesVisibleTo(groups: string[]) {
    const allGroups = new Set(this.groupsWithHierarchy(groups));
    return [...this.workflowModules.values()]
      .filter((module) => (module.accessibleToGroups ?? []).some((group) => allGroups.has(group)))
      .sort((first, second) => first.workflowModuleId.localeCompare(second.workflowModuleId));
  }

  // A creation, an update and an end all carry the whole task. An end may overtake the creation;
  // then the task starts at `createdAt` of the end, or at its timestamp.
  reportUserTask(report: UserTaskUpdatedEvent & { createdAt?: string }, end?: EndReason) {
    this.lastReportsOfUserTasks.set(report.userTaskId, report);
    const known = this.userTasks.get(report.userTaskId);
    const userTask: StoredUserTask = {
      ...known,
      ...withoutEventFields(report),
      createdAt: known?.createdAt ?? report.createdAt ?? report.timestamp,
    };
    if (end) {
      userTask.endedAt = report.timestamp;
      userTask.endReason = end;
    }
    this.userTasks.set(report.userTaskId, userTask);
    this.tellAboutUserTaskChange(report.userTaskId);
  }

  suspendUserTask(report: UserTaskLifecycleEvent, suspended: boolean) {
    const userTask = this.userTasks.get(report.userTaskId);
    if (userTask) {
      userTask.suspendedAt = suspended ? report.timestamp : undefined;
      this.tellAboutUserTaskChange(report.userTaskId);
    }
  }

  reportWorkflow(report: WorkflowUpdatedEvent & { createdAt?: string }, end?: EndReason) {
    const known = this.workflows.get(report.workflowId);
    const workflow: StoredWorkflow = {
      ...known,
      ...withoutEventFields(report),
      createdAt: known?.createdAt ?? report.createdAt ?? report.timestamp,
    };
    if (end) {
      workflow.endedAt = report.timestamp;
      workflow.endReason = end;
    }
    this.workflows.set(report.workflowId, workflow);
    this.tellAboutWorkflowChange(report.workflowId);
  }

  suspendWorkflow(report: WorkflowLifecycleEvent, suspended: boolean) {
    const workflow = this.workflows.get(report.workflowId);
    if (workflow) {
      workflow.suspendedAt = suspended ? report.timestamp : undefined;
      this.tellAboutWorkflowChange(report.workflowId);
    }
  }
}

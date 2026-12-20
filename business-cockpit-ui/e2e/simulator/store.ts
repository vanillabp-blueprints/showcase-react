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
}

export interface StoredWorkflow extends Partial<WorkflowUpdatedEvent> {
  workflowId: string;
  createdAt: string;
  endedAt?: string;
  endReason?: EndReason;
  suspendedAt?: string;
}

export interface RegisteredWorkflowModule extends RegisterWorkflowModuleEvent {
  workflowModuleId: string;
}

// Fields of a report that describe the event and not the record.
function withoutEventFields<T extends { id?: string; createdAt?: string }>(report: T) {
  const { id: _eventId, createdAt: _createdAt, ...record } = report;
  return record;
}

export class SimulatorStore {
  readonly workflowModules = new Map<string, RegisteredWorkflowModule>();
  readonly userTasks = new Map<string, StoredUserTask>();
  readonly workflows = new Map<string, StoredWorkflow>();

  registerWorkflowModule(workflowModuleId: string, registration: RegisterWorkflowModuleEvent) {
    this.workflowModules.set(workflowModuleId, { ...registration, workflowModuleId });
  }

  // A creation, an update and an end all carry the whole task. An end may overtake the creation;
  // then the task starts at `createdAt` of the end, or at its timestamp.
  reportUserTask(report: UserTaskUpdatedEvent & { createdAt?: string }, end?: EndReason) {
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
  }

  suspendUserTask(report: UserTaskLifecycleEvent, suspended: boolean) {
    const userTask = this.userTasks.get(report.userTaskId);
    if (userTask) {
      userTask.suspendedAt = suspended ? report.timestamp : undefined;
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
  }

  suspendWorkflow(report: WorkflowLifecycleEvent, suspended: boolean) {
    const workflow = this.workflows.get(report.workflowId);
    if (workflow) {
      workflow.suspendedAt = suspended ? report.timestamp : undefined;
    }
  }
}

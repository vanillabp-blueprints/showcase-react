// Sets up the data of a test the way a workflow module does: it reports user tasks and cases to
// the BPMS API of the simulator over HTTP. Every id is new, so tests do not see each other's rows
// by accident.

import { expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const bpmsApiBasePath = '/bpms/api/v1_1';

export interface UserTaskReport {
  assignee?: string;
  candidateUsers?: string[];
  candidateGroups?: string[];
  followUpDate?: string;
}

export interface WorkflowReport {
  accessibleToUsers?: string[];
  accessibleToGroups?: string[];
}

export async function reportUserTask(request: APIRequestContext, userTask: UserTaskReport) {
  const userTaskId = `task-${randomUUID()}`;
  const answer = await request.post(`${bpmsApiBasePath}/usertask/created`, {
    data: {
      id: `event-${randomUUID()}`,
      userTaskId,
      timestamp: new Date().toISOString(),
      workflowModuleId: 'test-module',
      bpmnProcessId: 'test-process',
      taskDefinition: 'check',
      title: { en: 'Check the order', de: 'Bestellung prüfen' },
      uiUriPath: '/',
      uiUriType: 'ES_MODULES',
      ...userTask,
    },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  return userTaskId;
}

export async function reportWorkflow(request: APIRequestContext, workflow: WorkflowReport) {
  const workflowId = `workflow-${randomUUID()}`;
  const answer = await request.post(`${bpmsApiBasePath}/workflow/created`, {
    data: {
      id: `event-${randomUUID()}`,
      workflowId,
      timestamp: new Date().toISOString(),
      workflowModuleId: 'test-module',
      bpmnProcessId: 'test-process',
      title: { en: 'Order', de: 'Bestellung' },
      uiUriPath: '/',
      uiUriType: 'ES_MODULES',
      ...workflow,
    },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  return workflowId;
}

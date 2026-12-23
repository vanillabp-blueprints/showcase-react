// Sets up the data of a test the way a workflow module does: it reports user tasks and cases to
// the BPMS API of the simulator over HTTP. Every id is new, so tests do not see each other's rows
// by accident.

import { expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { againstARunningCockpit, bpmsApiHeaders, forgetAllUserTasksAndCasesOfTheRunningCockpit } from './target.ts';

const bpmsApiBasePath = '/bpms/api/v1_1';

export interface UserTaskReport {
  assignee?: string;
  candidateUsers?: string[];
  candidateGroups?: string[];
  excludedCandidateUsers?: string[];
  admittedUsers?: string[];
  workflowModuleId?: string;
  // The case the user task belongs to.
  workflowId?: string;
  bpmnProcessId?: string;
  taskDefinition?: string;
  uiUriPath?: string;
  uiUriType?: string;
  businessId?: string;
  title?: Record<string, string>;
  workflowTitle?: Record<string, string>;
  dueDate?: string;
  followUpDate?: string;
  // The full text the module puts together itself, for the full-text search of the lists.
  detailsFulltextSearch?: string;
  details?: Record<string, unknown>;
}

// A test that reads a list starts from an empty list. Otherwise the rows of earlier tests fill the
// first page, and a count holds them too.
export async function forgetAllUserTasksAndCases(request: APIRequestContext) {
  if (againstARunningCockpit) {
    forgetAllUserTasksAndCasesOfTheRunningCockpit();
    return;
  }
  const answer = await request.delete('/simulator-api/data');
  expect(answer.status(), 'the simulator forgets the user tasks and cases').toBe(204);
}

export interface WorkflowReport {
  accessibleToUsers?: string[];
  accessibleToGroups?: string[];
  workflowModuleId?: string;
  bpmnProcessId?: string;
  businessId?: string;
  title?: Record<string, string>;
  uiUriPath?: string;
  uiUriType?: string;
  // The full text the module puts together itself, for the full-text search of the lists.
  detailsFulltextSearch?: string;
  details?: Record<string, unknown>;
}

function userTaskEvent(userTaskId: string, userTask: UserTaskReport) {
  return {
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
  };
}

export async function reportUserTask(request: APIRequestContext, userTask: UserTaskReport) {
  const userTaskId = `task-${randomUUID()}`;
  const answer = await request.post(`${bpmsApiBasePath}/usertask/created`, { data: userTaskEvent(userTaskId, userTask), headers: bpmsApiHeaders() });
  expect(answer.status(), await answer.text()).toBe(200);
  return userTaskId;
}

// Reports a user task that has already ended, as a module reports the end: with the whole task.
export async function reportEndedUserTask(request: APIRequestContext, userTask: UserTaskReport, end: 'completed' | 'cancelled') {
  const userTaskId = await reportUserTask(request, userTask);
  const answer = await request.post(`${bpmsApiBasePath}/usertask/${userTaskId}/${end}`, { data: userTaskEvent(userTaskId, userTask), headers: bpmsApiHeaders() });
  expect(answer.status(), await answer.text()).toBe(200);
  return userTaskId;
}

// The BPMS suspended or activated the process instance of a user task.
export async function suspendUserTask(request: APIRequestContext, userTaskId: string, suspended = true) {
  const answer = await request.post(`${bpmsApiBasePath}/usertask/${userTaskId}/${suspended ? 'suspended' : 'activated'}`, {
    data: { id: `event-${randomUUID()}`, userTaskId, timestamp: new Date().toISOString() },
    headers: bpmsApiHeaders(),
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

function workflowEvent(workflowId: string, workflow: WorkflowReport) {
  return {
    id: `event-${randomUUID()}`,
    workflowId,
    timestamp: new Date().toISOString(),
    workflowModuleId: 'test-module',
    bpmnProcessId: 'test-process',
    title: { en: 'Order', de: 'Bestellung' },
    uiUriPath: '/',
    uiUriType: 'ES_MODULES',
    ...workflow,
  };
}

export async function reportWorkflow(request: APIRequestContext, workflow: WorkflowReport) {
  const workflowId = `workflow-${randomUUID()}`;
  const answer = await request.post(`${bpmsApiBasePath}/workflow/created`, { data: workflowEvent(workflowId, workflow), headers: bpmsApiHeaders() });
  expect(answer.status(), await answer.text()).toBe(200);
  return workflowId;
}

// Reports a case that has already ended, as a module reports the end: with the whole case.
export async function reportEndedWorkflow(request: APIRequestContext, workflow: WorkflowReport, end: 'completed' | 'cancelled') {
  const workflowId = await reportWorkflow(request, workflow);
  const answer = await request.post(`${bpmsApiBasePath}/workflow/${workflowId}/${end}`, { data: workflowEvent(workflowId, workflow), headers: bpmsApiHeaders() });
  expect(answer.status(), await answer.text()).toBe(200);
  return workflowId;
}

// The BPMS suspended or activated the process instance of a case.
export async function suspendWorkflow(request: APIRequestContext, workflowId: string, suspended = true) {
  const answer = await request.post(`${bpmsApiBasePath}/workflow/${workflowId}/${suspended ? 'suspended' : 'activated'}`, {
    data: { id: `event-${randomUUID()}`, workflowId, timestamp: new Date().toISOString() },
    headers: bpmsApiHeaders(),
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

// Fills the simulator with a lot of data: open and closed user tasks, and if asked cases, of four
// simulated modules, which `jane` sees. The tests of paging, memory and scrolling need it.
export async function reportBulkData(request: APIRequestContext, openUserTasks: number, closedUserTasks: number, cases = { open: 0, closed: 0 }) {
  const numbers = `openUserTasks=${openUserTasks}&closedUserTasks=${closedUserTasks}&openCases=${cases.open}&closedCases=${cases.closed}`;
  const answer = await request.post(`/simulator-api/bulk-data?${numbers}`, {
    timeout: 120_000,
  });
  expect(answer.status(), await answer.text()).toBe(204);
}

// A lot of data for the tests of paging, memory and scrolling: user tasks and cases of four
// simulated workflow modules, open ones and closed ones. A test switches it on with `POST /simulator-api/bulk-data`.
// Each report goes through the BPMS API of the simulator, with the same checks against `v1_1.yaml`
// as a report of a real module, only without the way over HTTP. So 60,000 reports take seconds and
// not minutes.
//
// The modules differ the way modules differ in production: each one reports a title of its own
// and other keys in its business data. The modules are not registered. A task needs no registered
// module to be listed, and a registered module would make the user interface load its parts.

import { answerBpmsApiRequest } from './bpms-api.ts';
import type { SimulatorStore } from './store.ts';

interface SimulatedModule {
  workflowModuleId: string;
  bpmnProcessId: string;
  title: { en: string; de: string };
  workflowTitle: { en: string; de: string };
  detailsOfTask: (taskNumber: number) => Record<string, unknown>;
}

const simulatedModules: SimulatedModule[] = [
  {
    workflowModuleId: 'react-module',
    bpmnProcessId: 'loan-approval',
    title: { en: 'Assess the risk', de: 'Risiko bewerten' },
    workflowTitle: { en: 'Loan approval', de: 'Kreditantrag' },
    detailsOfTask: (taskNumber) => ({ amount: 1000 + (taskNumber % 97) * 250, customer: `Customer ${taskNumber % 1013}` }),
  },
  {
    workflowModuleId: 'vue-module',
    bpmnProcessId: 'order-handling',
    title: { en: 'Check the order', de: 'Bestellung prüfen' },
    workflowTitle: { en: 'Order', de: 'Bestellung' },
    detailsOfTask: (taskNumber) => ({ orderNumber: `O-${100000 + taskNumber}`, items: 1 + (taskNumber % 9) }),
  },
  {
    workflowModuleId: 'angular-module',
    bpmnProcessId: 'claim-handling',
    title: { en: 'Settle the claim', de: 'Schaden regulieren' },
    workflowTitle: { en: 'Insurance claim', de: 'Versicherungsschaden' },
    detailsOfTask: (taskNumber) => ({ policy: `P-${taskNumber % 5000}`, damage: ['glass', 'water', 'fire'][taskNumber % 3] }),
  },
  {
    workflowModuleId: 'travel-module',
    bpmnProcessId: 'travel-request',
    title: { en: 'Approve the trip', de: 'Reise genehmigen' },
    workflowTitle: { en: 'Business trip', de: 'Dienstreise' },
    detailsOfTask: (taskNumber) => ({ destination: ['Vienna', 'Berlin', 'Madrid', 'Paris'][taskNumber % 4], nights: taskNumber % 7 }),
  },
];

const oneDay = 24 * 60 * 60 * 1000;

// The test users who see the tasks: `jane` by her group, and every fifth task is assigned to her, so
// her own list is long as well.
function userTaskReport(taskNumber: number, prefix: string, now: number) {
  const module = simulatedModules[taskNumber % simulatedModules.length];
  const details = module.detailsOfTask(taskNumber);
  return {
    id: `event-${prefix}-${taskNumber}`,
    userTaskId: `${prefix}-${taskNumber}`,
    timestamp: new Date(now).toISOString(),
    workflowModuleId: module.workflowModuleId,
    bpmnProcessId: module.bpmnProcessId,
    taskDefinition: 'bulk',
    title: module.title,
    workflowTitle: module.workflowTitle,
    businessId: `${prefix.toUpperCase()}-${String(taskNumber).padStart(6, '0')}`,
    uiUriPath: '/',
    uiUriType: 'ES_MODULES',
    candidateGroups: ['RISK_ASSESSMENT'],
    ...(taskNumber % 5 === 0 && { assignee: 'jane' }),
    dueDate: new Date(now + ((taskNumber % 365) - 30) * oneDay).toISOString(),
    details,
    detailsFulltextSearch: Object.values(details).join(' '),
  };
}

// The cases of the same modules. `jane` sees them by her group.
function caseReport(caseNumber: number, prefix: string, now: number) {
  const module = simulatedModules[caseNumber % simulatedModules.length];
  const details = module.detailsOfTask(caseNumber);
  return {
    id: `event-${prefix}-${caseNumber}`,
    workflowId: `${prefix}-${caseNumber}`,
    timestamp: new Date(now).toISOString(),
    workflowModuleId: module.workflowModuleId,
    bpmnProcessId: module.bpmnProcessId,
    title: module.workflowTitle,
    businessId: `${prefix.toUpperCase()}-${String(caseNumber).padStart(6, '0')}`,
    uiUriPath: '/',
    uiUriType: 'ES_MODULES',
    accessibleToGroups: ['RISK_ASSESSMENT'],
    details,
    detailsFulltextSearch: Object.values(details).join(' '),
  };
}

function reportOrFail(store: SimulatorStore, path: string, report: object) {
  const answer = answerBpmsApiRequest(store, 'POST', path, report);
  if (answer?.status !== 200) {
    throw new Error(`The bulk data was refused at ${path}: ${answer?.status} ${answer?.body ?? ''}`);
  }
}

export interface BulkData {
  openUserTasks: number;
  closedUserTasks: number;
  openCases: number;
  closedCases: number;
}

// Reports the open tasks and cases as created, and the closed ones with their end only, as a module
// reports a task or a case that ended at once. Every third closed one was cancelled, the others
// were completed.
export function reportBulkData(store: SimulatorStore, { openUserTasks, closedUserTasks, openCases, closedCases }: BulkData) {
  const now = Date.now();
  for (let taskNumber = 0; taskNumber < openUserTasks; taskNumber += 1) {
    reportOrFail(store, '/usertask/created', userTaskReport(taskNumber, 'bulk-open', now));
  }
  for (let taskNumber = 0; taskNumber < closedUserTasks; taskNumber += 1) {
    const report = userTaskReport(taskNumber, 'bulk-closed', now);
    const end = taskNumber % 3 === 0 ? 'cancelled' : 'completed';
    reportOrFail(store, `/usertask/${report.userTaskId}/${end}`, report);
  }
  for (let caseNumber = 0; caseNumber < openCases; caseNumber += 1) {
    reportOrFail(store, '/workflow/created', caseReport(caseNumber, 'bulk-open-case', now));
  }
  for (let caseNumber = 0; caseNumber < closedCases; caseNumber += 1) {
    const report = caseReport(caseNumber, 'bulk-closed-case', now);
    const end = caseNumber % 3 === 0 ? 'cancelled' : 'completed';
    reportOrFail(store, `/workflow/${report.workflowId}/${end}`, report);
  }
}

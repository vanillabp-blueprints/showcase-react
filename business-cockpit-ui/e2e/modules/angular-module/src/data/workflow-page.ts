import type { WorkflowPageFunction } from '@acme/bc-module-kit';
import { names, PROCESS } from '../element-names';

export const workflowPage: WorkflowPageFunction = (workflow) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'RidePage', element: { all: names.workflow(PROCESS, 'page') } } : undefined;

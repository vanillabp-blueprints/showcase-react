import type { BcPageParts, WorkflowPageFunction } from '@acme/bc-module-kit';
import { names, PROCESS, PROCESS_WITH_AREAS } from '../element-names';

export const workflowPage: WorkflowPageFunction = (workflow): BcPageParts | undefined => {
  if (workflow.bpmnProcessId === PROCESS) return { entry: 'RidePage', element: { all: names.workflow(PROCESS, 'page') } };
  if (workflow.bpmnProcessId === PROCESS_WITH_AREAS) {
    return { entry: 'InvoicePage', element: { body: names.workflow(PROCESS_WITH_AREAS, 'body'), actions: names.workflow(PROCESS_WITH_AREAS, 'actions') } };
  }
  return undefined;
};

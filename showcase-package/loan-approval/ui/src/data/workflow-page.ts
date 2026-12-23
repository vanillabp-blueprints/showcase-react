// Data entry WorkflowPage: the one entry the cockpit asks for the page of every case. It looks at
// the process and names the visual entry of the page and its web components as strings. It
// imports no page, so loading it loads no Vue.
//
// A cockpit with the areas 'information' and 'actions' shows those web components. A cockpit
// without areas shows the one of 'all'.

import type { GuiApiData, WorkflowPageFunction } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, BPMN_PROCESS_ID_CREDIT_CHECK, BPMN_PROCESS_ID_OVERDRAFT, CASE_PAGE, CASE_PAGE_ELEMENTS, CREDIT_CHECK_PAGE, CREDIT_CHECK_PAGE_ELEMENTS, OVERDRAFT_PAGE, OVERDRAFT_PAGE_ELEMENTS } from '@loan-approval';

/** undefined tells the cockpit that this case is not one of this module. */
export const workflowPage: WorkflowPageFunction<GuiApiData> = (workflow) => {
  if (workflow.bpmnProcessId === BPMN_PROCESS_ID_CREDIT_CHECK) return { entry: CREDIT_CHECK_PAGE, element: CREDIT_CHECK_PAGE_ELEMENTS };
  if (workflow.bpmnProcessId === BPMN_PROCESS_ID_OVERDRAFT) return { entry: OVERDRAFT_PAGE, element: OVERDRAFT_PAGE_ELEMENTS };
  if (workflow.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return { entry: CASE_PAGE, element: CASE_PAGE_ELEMENTS };
};

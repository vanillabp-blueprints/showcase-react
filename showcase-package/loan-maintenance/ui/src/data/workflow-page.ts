// Data entry WorkflowPage: the one entry the cockpit asks for the page of every case. It looks at
// the process and names the visual entry of the page and its web components as strings. It
// imports no page, so loading it loads no Vue.
//
// A cockpit with the areas 'information' and 'actions' shows those web components. A cockpit
// without areas shows the one of 'all'. The page of a portfolio review has no actions.

import type { GuiApiData, WorkflowPageFunction } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, PORTFOLIO_REVIEW_PAGE, PORTFOLIO_REVIEW_PAGE_ELEMENTS } from '@loan-maintenance';

/** undefined tells the cockpit that this case is not one of this module. */
export const workflowPage: WorkflowPageFunction<GuiApiData> = (workflow) => {
  if (workflow.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return { entry: PORTFOLIO_REVIEW_PAGE, element: PORTFOLIO_REVIEW_PAGE_ELEMENTS };
};

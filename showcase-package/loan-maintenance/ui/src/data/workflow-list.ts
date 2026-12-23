// Data entry WorkflowList: the columns this module adds to the case list of the cockpit. Plain
// TypeScript, it imports no framework.
//
// The values come from the backend. Its @WorkflowDetailsProvider puts the kind, the number of loans,
// the number of loans at risk and the status of a portfolio review into the 'details' of every
// report of a case. The cockpit reads them there by the path of the column. The kind and the status
// are texts in both languages, so the cockpit shows the one of the user ('i18n').

import type { ColumnsOfWorkflowFunction, GuiApiData } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, CASE_DETAILS } from '@loan-maintenance';

const column = (title: { en: string; de: string }, key: string, priority: number, width: string, type?: 'i18n') => ({
  title,
  path: `details.${key}`,
  ...(type ? { type } : {}),
  priority,
  width,
  show: true,
  sortable: true,
  filterable: true,
  resizeable: true,
});

export const workflowListColumns: ColumnsOfWorkflowFunction<GuiApiData> = (workflow) => {
  if (workflow.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return [
    column({ en: 'Kind', de: 'Art' }, CASE_DETAILS.kind, 10, '10rem', 'i18n'),
    column({ en: 'Loans', de: 'Kredite' }, CASE_DETAILS.loans, 20, '8rem'),
    column({ en: 'Loans at risk', de: 'Gefährdete Kredite' }, CASE_DETAILS.loansAtRisk, 30, '10rem'),
    column({ en: 'Status', de: 'Status' }, CASE_DETAILS.status, 40, '12rem', 'i18n'),
  ];
};

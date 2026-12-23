// Data entry WorkflowList: the columns this module adds to the case list of the cockpit. Plain
// TypeScript, it imports no framework.
//
// The values come from the backend. Its @WorkflowDetailsProvider puts the customer, the amount,
// the status and the advisor of a loan request into the 'details' of every report of a case. The
// cockpit reads them there by the path of the column. The amount and the status are texts in both
// languages, so the cockpit shows the one of the user ('i18n').

import type { ColumnsOfWorkflowFunction, GuiApiData } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, BPMN_PROCESS_ID_CREDIT_CHECK, BPMN_PROCESS_ID_OVERDRAFT, DETAILS } from '@loan-approval';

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
  if (workflow.bpmnProcessId === BPMN_PROCESS_ID_OVERDRAFT) {
    return [
      column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
      column({ en: 'Requested limit', de: 'Gewünschter Rahmen' }, DETAILS.requestedLimit, 20, '12rem', 'i18n'),
      column({ en: 'Granted limit', de: 'Gewährter Rahmen' }, DETAILS.grantedLimit, 30, '12rem', 'i18n'),
      column({ en: 'Status', de: 'Status' }, DETAILS.status, 40, '12rem', 'i18n'),
    ];
  }
  if (workflow.bpmnProcessId === BPMN_PROCESS_ID_CREDIT_CHECK) {
    return [
      column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
      column({ en: 'Asked for', de: 'Angefragt für' }, DETAILS.askedFor, 20, '12rem'),
      column({ en: 'Status', de: 'Status' }, DETAILS.status, 30, '12rem', 'i18n'),
      column({ en: 'Score', de: 'Score' }, DETAILS.score, 40, '8rem'),
    ];
  }
  if (workflow.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return [
    column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
    column({ en: 'Amount', de: 'Betrag' }, DETAILS.amount, 20, '10rem', 'i18n'),
    column({ en: 'Status', de: 'Status' }, DETAILS.status, 30, '12rem', 'i18n'),
    column({ en: 'Advisor', de: 'Berater' }, DETAILS.advisor, 40, '8rem'),
  ];
};

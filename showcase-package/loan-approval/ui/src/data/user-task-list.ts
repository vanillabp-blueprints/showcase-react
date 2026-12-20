// Data entry UserTaskList: the columns this module adds to the task list of the cockpit. Plain
// TypeScript, it imports no framework.
//
// The values come from the backend. Its @UserTaskDetailsProvider puts the customer, the amount, the
// advisor, the promised answer date and, once it is known, the risk class of a loan request into the 'details' of every task. The
// cockpit reads them there by the path of the column. The amount and the risk class are texts in both languages, so
// the cockpit shows the one of the user ('i18n').

import type { ColumnsOfUserTaskFunction, GuiApiData } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, BPMN_PROCESS_ID_CREDIT_CHECK, BPMN_PROCESS_ID_DOCUMENT_CHECK, DETAILS } from '@loan-approval';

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

export const userTaskListColumns: ColumnsOfUserTaskFunction<GuiApiData> = (userTask) => {
  // The task of a credit check: who is rated and which kind of case asked for it. Both come from the backend.
  if (userTask.bpmnProcessId === BPMN_PROCESS_ID_CREDIT_CHECK) {
    return [
      column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
      column({ en: 'Asked for', de: 'Angefragt für' }, DETAILS.askedFor, 20, '12rem', 'i18n'),
    ];
  }
  // The tasks of the document check belong to the loan request and show the same columns.
  if (userTask.bpmnProcessId !== BPMN_PROCESS_ID && userTask.bpmnProcessId !== BPMN_PROCESS_ID_DOCUMENT_CHECK) return undefined;
  return [
    column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
    column({ en: 'Amount', de: 'Betrag' }, DETAILS.amount, 20, '10rem', 'i18n'),
    column({ en: 'Advisor', de: 'Berater' }, DETAILS.advisor, 30, '8rem'),
    column({ en: 'Promised answer', de: 'Zugesagte Antwort' }, DETAILS.promisedAnswerDate, 40, '10rem'),
    // Empty until the decision table has decided. Both languages come from the backend.
    column({ en: 'Risk class', de: 'Risikoklasse' }, DETAILS.riskClass, 50, '8rem', 'i18n'),
  ];
};

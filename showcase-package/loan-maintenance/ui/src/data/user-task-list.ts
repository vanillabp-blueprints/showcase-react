// Data entry UserTaskList: the columns this module adds to the task list of the cockpit. Plain
// TypeScript, it imports no framework.
//
// The values come from the backend. Its @UserTaskDetailsProvider puts the customer, the loan account
// number, the last known score and the new score of a loan at risk into the 'details' of the task.
// The cockpit reads them there by the path of the column.

import type { ColumnsOfUserTaskFunction, GuiApiData } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, DETAILS } from '@loan-maintenance';

const column = (title: { en: string; de: string }, key: string, priority: number, width: string) => ({
  title,
  path: `details.${key}`,
  priority,
  width,
  show: true,
  sortable: true,
  filterable: true,
  resizeable: true,
});

export const userTaskListColumns: ColumnsOfUserTaskFunction<GuiApiData> = (userTask) => {
  if (userTask.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return [
    column({ en: 'Customer', de: 'Kunde' }, DETAILS.customer, 10, '14rem'),
    column({ en: 'Loan account number', de: 'Kreditkontonummer' }, DETAILS.loanAccountNumber, 20, '12rem'),
    column({ en: 'Old score', de: 'Alter Score' }, DETAILS.oldScore, 30, '8rem'),
    column({ en: 'New score', de: 'Neuer Score' }, DETAILS.newScore, 40, '8rem'),
  ];
};

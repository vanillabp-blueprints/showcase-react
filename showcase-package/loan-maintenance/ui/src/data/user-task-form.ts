// Data entry UserTaskForm: the one entry the cockpit asks for the form of every user task. It looks
// at the process and at the task definition, and it names the visual entry of the form and its web
// component as strings. It imports no form, so loading it loads no Vue.

import type { BcPageParts, GuiApiData, UserTaskFormFunction } from '@acme/bc-module-kit';
import { ASSESS_LOAN_AT_RISK, ASSESS_LOAN_AT_RISK_ELEMENT, ASSESS_LOAN_AT_RISK_FORM, BPMN_PROCESS_ID } from '@loan-maintenance';

/** The forms of the process portfolio_review, by task definition. */
const forms: Record<string, BcPageParts> = {
  [ASSESS_LOAN_AT_RISK]: { entry: ASSESS_LOAN_AT_RISK_FORM, element: ASSESS_LOAN_AT_RISK_ELEMENT },
};

/** undefined tells the cockpit that this user task is not one of this module. */
export const userTaskForm: UserTaskFormFunction<GuiApiData> = (userTask) =>
  userTask.bpmnProcessId === BPMN_PROCESS_ID && Object.hasOwn(forms, userTask.taskDefinition) ? forms[userTask.taskDefinition] : undefined;

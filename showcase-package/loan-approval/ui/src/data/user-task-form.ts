// Data entry UserTaskForm: the one entry the cockpit asks for the form of every user task. It looks
// at the process and at the task definition, and it names the visual entry of the form and its web
// component as strings. It imports no form, so loading it loads no Vue.
//
// The form is one web component, the area 'all'. A cockpit with the areas 'body', 'information'
// and 'actions' takes it as it is: the case data on top, the fields and the buttons below.

import type { BcPageParts, GuiApiData, UserTaskFormFunction } from '@acme/bc-module-kit';
import {
  BPMN_PROCESS_ID,
  BPMN_PROCESS_ID_CREDIT_CHECK,
  BPMN_PROCESS_ID_DOCUMENT_CHECK,
  APPROVE_LOAN,
  APPROVE_LOAN_ELEMENT,
  APPROVE_LOAN_FORM,
  ASSESS_RISK,
  ASSESS_RISK_ELEMENT,
  ASSESS_RISK_FORM,
  CALL_CUSTOMER,
  CALL_CUSTOMER_ELEMENT,
  CALL_CUSTOMER_FORM,
  CHECK_CONTRACT,
  CHECK_CONTRACT_ELEMENT,
  CHECK_CONTRACT_FORM,
  CHECK_DOCUMENT,
  CHECK_DOCUMENT_ELEMENT,
  CHECK_DOCUMENT_FORM,
  RATE_MANUALLY,
  RATE_MANUALLY_ELEMENT,
  RATE_MANUALLY_FORM,
} from '@loan-approval';

/** The forms of the process loan_approval, by task definition. */
const loanApprovalForms: Record<string, BcPageParts> = {
  [CALL_CUSTOMER]: { entry: CALL_CUSTOMER_FORM, element: CALL_CUSTOMER_ELEMENT },
  [CHECK_CONTRACT]: { entry: CHECK_CONTRACT_FORM, element: CHECK_CONTRACT_ELEMENT },
  [ASSESS_RISK]: { entry: ASSESS_RISK_FORM, element: ASSESS_RISK_ELEMENT },
  [APPROVE_LOAN]: { entry: APPROVE_LOAN_FORM, element: APPROVE_LOAN_ELEMENT },
};

/** The forms of the process document_check, a section of the loan request, by task definition. */
const documentCheckForms: Record<string, BcPageParts> = {
  [CHECK_DOCUMENT]: { entry: CHECK_DOCUMENT_FORM, element: CHECK_DOCUMENT_ELEMENT },
};

/** The forms of the process credit_check, a case of its own, by task definition. */
const creditCheckForms: Record<string, BcPageParts> = {
  [RATE_MANUALLY]: { entry: RATE_MANUALLY_FORM, element: RATE_MANUALLY_ELEMENT },
};

/** undefined tells the cockpit that this user task is not one of this module. */
const formsOf = (bpmnProcessId: string | undefined) => {
  if (bpmnProcessId === BPMN_PROCESS_ID) return loanApprovalForms;
  if (bpmnProcessId === BPMN_PROCESS_ID_CREDIT_CHECK) return creditCheckForms;
  return bpmnProcessId === BPMN_PROCESS_ID_DOCUMENT_CHECK ? documentCheckForms : undefined;
};

export const userTaskForm: UserTaskFormFunction<GuiApiData> = (userTask) => {
  const forms = formsOf(userTask.bpmnProcessId);
  return forms !== undefined && Object.hasOwn(forms, userTask.taskDefinition) ? forms[userTask.taskDefinition] : undefined;
};

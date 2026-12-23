// The names this module shares with its backend and with the cockpit. Plain constants and the
// helper of the kit for the names of the web components: the data entries import this file, and a
// data entry must not carry a framework.

import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID, WORKFLOW_MODULE_ID } from './bc-build.js';

/**
 * The id of the workflow module. The cockpit serves the module below /wm/<id>/. It comes from
 * `config.workflowModuleId` in package.json, through src/bc-build.js.
 */
export { WORKFLOW_MODULE_ID };

/** The id of the BPMN process of a loan request, as the case list reports it. */
export const BPMN_PROCESS_ID = 'loan_approval';

/**
 * The visual entry with the button and the start form. It is a file of its own. A cockpit loads
 * it only when it draws its header, and only from the modules the user may see.
 */
export const START_FORM = 'StartForm';

/** The id of the BPMN process of an overdraft request, as the case list reports it. */
export const BPMN_PROCESS_ID_OVERDRAFT = 'overdraft_request';

/**
 * The visual entry with the button "Request an overdraft" and its form. It is a file of its own. A
 * cockpit loads it only when it draws its header, and only for an advisor.
 */
export const OVERDRAFT_FORM = 'OverdraftForm';

/** The id of the BPMN process of the document check, called from the loan request. Its tasks belong to the loan request. */
export const BPMN_PROCESS_ID_DOCUMENT_CHECK = 'document_check';

/** The id of the BPMN process of a credit check, as the case list reports it. */
export const BPMN_PROCESS_ID_CREDIT_CHECK = 'credit_check';

/** The task definition of the user task "Rate customer manually", as the BPMN file names it. */
export const RATE_MANUALLY = 'rateCustomerManually';

/**
 * The visual entry of the form of "Rate customer manually". It is a file of its own, so the
 * cockpit loads it only when somebody opens that task.
 */
export const RATE_MANUALLY_FORM = 'RateManuallyForm';

/**
 * The visual entry of the case page of a credit check. It is a file of its own, so the cockpit
 * loads it only when it shows a credit check.
 */
export const CREDIT_CHECK_PAGE = 'CreditCheckPage';

/**
 * The visual entry of the case page of an overdraft request. It is a file of its own, so the
 * cockpit loads it only when it shows an overdraft request.
 */
export const OVERDRAFT_PAGE = 'OverdraftPage';

/** The task definition of the user task "Call customer", as the BPMN file names it. */
export const CALL_CUSTOMER = 'callCustomer';

/**
 * The visual entry of the form of "Call customer". It is a file of its own, so the cockpit loads
 * it only when somebody opens that task.
 */
export const CALL_CUSTOMER_FORM = 'CallCustomerForm';

/**
 * The visual entry of the case page of a loan request. It is a file of its own, so the cockpit
 * loads it only when somebody opens a case.
 */
export const CASE_PAGE = 'LoanApprovalPage';

/** The task definition of the user task "Check document", as the BPMN file names it. */
export const CHECK_DOCUMENT = 'checkDocument';

/**
 * The visual entry of the form of "Check document". It is a file of its own, so the cockpit loads
 * it only when somebody opens that task.
 */
export const CHECK_DOCUMENT_FORM = 'CheckDocumentForm';

/** The task definition of the user task "Assess risk", as the BPMN file names it. */
export const ASSESS_RISK = 'assessRisk';

/**
 * The visual entry of the form of "Assess risk". It is a file of its own, so the cockpit loads
 * it only when somebody opens that task.
 */
export const ASSESS_RISK_FORM = 'AssessRiskForm';

/** The task definition of the user task "Check contract", as the BPMN file names it. */
export const CHECK_CONTRACT = 'checkContract';

/**
 * The visual entry of the form of "Check contract". It is a file of its own, so the cockpit loads
 * it only when somebody opens that task.
 */
export const CHECK_CONTRACT_FORM = 'CheckContractForm';

/**
 * The group whose members see the button "Request a loan". A user of another group of the module
 * sees the module, but not the button. The module checks nothing here: the cockpit only decides
 * what the user sees.
 */
export const ADVISORS = 'ADVISORS';

/**
 * Builds the names of the web components: the prefix of the module id, the id of this build, and
 * then a short name. A new build has new names, so it loads without a reload of the page.
 */
export const elementName = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);

/**
 * The web components of the visual entry. Neither shows a workflow or a user task, so their short
 * names are custom ones.
 */
export const START_FORM_ELEMENTS = {
  /** The button "Request a loan" in the header of the cockpit. */
  button: elementName.custom('request-loan-button'),
  /** The start form, which the cockpit shows in a modal dialog. */
  form: elementName.custom('request-loan-form'),
};

/** The web components of the visual entry of the overdraft request. Neither shows a workflow or a user task. */
export const OVERDRAFT_FORM_ELEMENTS = {
  /** The button "Request an overdraft" in the header of the cockpit. */
  button: elementName.custom('request-overdraft-button'),
  /** The start form, which the cockpit shows in a modal dialog. */
  form: elementName.custom('request-overdraft-form'),
};

/** The keys of the details a case reports. The backend writes them, and the columns of the case list read them. */
export const DETAILS = {
  customer: 'customer',
  amount: 'amount',
  status: 'status',
  advisor: 'advisor',
  promisedAnswerDate: 'promisedAnswerDate',
  riskClass: 'riskClass',
  askedFor: 'askedFor',
  requestedLimit: 'requestedLimit',
  grantedLimit: 'grantedLimit',
  score: 'score',
} as const;

/**
 * The web component of the form of "Call customer". The module has one component for the form,
 * the area 'all': it shows the case data on top and the fields below, so a cockpit without areas
 * and a cockpit with areas show the same form. The name is the one the kit builds for it, with the
 * module id and the id of the build in front.
 */
export const CALL_CUSTOMER_ELEMENT = elementName.userTask(BPMN_PROCESS_ID, CALL_CUSTOMER, 'form');

/** The web component of the form of "Check document", built as the one of "Call customer" is. */
export const CHECK_DOCUMENT_ELEMENT = elementName.userTask(BPMN_PROCESS_ID_DOCUMENT_CHECK, CHECK_DOCUMENT, 'form');

/** The web component of the form of "Check contract", built as the one of "Call customer" is. */
export const CHECK_CONTRACT_ELEMENT = elementName.userTask(BPMN_PROCESS_ID, CHECK_CONTRACT, 'form');

/** The web component of the form of "Assess risk", built as the one of "Call customer" is. */
export const ASSESS_RISK_ELEMENT = elementName.userTask(BPMN_PROCESS_ID, ASSESS_RISK, 'form');

/** The task definition of the user task "Approve loan", as the BPMN file names it. */
export const APPROVE_LOAN = 'approveLoan';

/**
 * The visual entry of the form of "Approve loan". It is a file of its own, so the cockpit loads
 * it only when somebody opens that task.
 */
export const APPROVE_LOAN_FORM = 'ApproveLoanForm';

/** The web component of the form of "Approve loan", built as the one of "Assess risk" is. */
export const APPROVE_LOAN_ELEMENT = elementName.userTask(BPMN_PROCESS_ID, APPROVE_LOAN, 'form');

/** The web component of the form of "Rate customer manually", built as the one of "Call customer" is. */
export const RATE_MANUALLY_ELEMENT = elementName.userTask(BPMN_PROCESS_ID_CREDIT_CHECK, RATE_MANUALLY, 'form');

/**
 * The web components of the case page of a credit check: one for the area 'all' and one for
 * 'information'. The page has no actions, so a cockpit with areas draws no 'actions' part.
 */
export const CREDIT_CHECK_PAGE_ELEMENTS = {
  all: elementName.workflow(BPMN_PROCESS_ID_CREDIT_CHECK, 'page'),
  information: elementName.workflow(BPMN_PROCESS_ID_CREDIT_CHECK, 'information'),
};

/**
 * The web components of the case page: one for the area 'all', and one for each area a cockpit
 * may have on top. 'information' shows the data of the loan request, 'body' the open tasks and the
 * process, 'actions' the actions on the whole case. A cockpit with areas draws those three, a
 * cockpit without areas the one of 'all'.
 */
export const CASE_PAGE_ELEMENTS = {
  all: elementName.workflow(BPMN_PROCESS_ID, 'page'),
  information: elementName.workflow(BPMN_PROCESS_ID, 'information'),
  body: elementName.workflow(BPMN_PROCESS_ID, 'body'),
  actions: elementName.workflow(BPMN_PROCESS_ID, 'actions'),
};

/**
 * The web components of the case page of an overdraft request: one for the area 'all' and one for
 * 'information'. The page has no actions, so a cockpit with areas draws no 'actions' part.
 */
export const OVERDRAFT_PAGE_ELEMENTS = {
  all: elementName.workflow(BPMN_PROCESS_ID_OVERDRAFT, 'page'),
  information: elementName.workflow(BPMN_PROCESS_ID_OVERDRAFT, 'information'),
};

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

/** The id of the BPMN process of a portfolio review, as the case list reports it. */
export const BPMN_PROCESS_ID = 'portfolio_review';

/**
 * The visual entry with the button "Start portfolio review" and its dialog. It is a file of its
 * own. A cockpit loads it only when it draws its header, and only for a risk manager.
 */
export const START_REVIEW = 'StartReview';

/**
 * The visual entry of the case page of a portfolio review. It is a file of its own, so the
 * cockpit loads it only when it shows a portfolio review.
 */
export const PORTFOLIO_REVIEW_PAGE = 'PortfolioReviewPage';

/** The task definition of the user task "Assess loan at risk", as the BPMN file names it. */
export const ASSESS_LOAN_AT_RISK = 'assessLoanAtRisk';

/**
 * The visual entry of the form of "Assess loan at risk". It is a file of its own, so the cockpit
 * loads it only when somebody opens that task.
 */
export const ASSESS_LOAN_AT_RISK_FORM = 'AssessLoanAtRiskForm';

/** The keys of the details a task reports. The backend writes them, and the columns of the task list read them. */
export const DETAILS = {
  customer: 'customer',
  loanAccountNumber: 'loanAccountNumber',
  oldScore: 'oldScore',
  newScore: 'newScore',
} as const;

/** The keys of the details a case reports. The backend writes them, and the columns of the case list read them. */
export const CASE_DETAILS = {
  kind: 'kind',
  loans: 'loans',
  loansAtRisk: 'loansAtRisk',
  status: 'status',
} as const;

/**
 * The group whose members see the button "Start portfolio review". A user of another group of the
 * module sees the module, but not the button. The module checks nothing here: the cockpit only
 * decides what the user sees.
 */
export const RISK_MANAGERS = 'RISK_MANAGERS';

/**
 * Builds the names of the web components: the prefix of the module id, the id of this build, and
 * then a short name. A new build has new names, so it loads without a reload of the page.
 */
export const elementName = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);

/** The web components of the visual entry. Neither shows a workflow or a user task, so their short names are custom ones. */
export const START_REVIEW_ELEMENTS = {
  /** The button "Start portfolio review" in the header of the cockpit. */
  button: elementName.custom('start-review-button'),
  /** The dialog, which the cockpit shows in a modal dialog. */
  form: elementName.custom('start-review-form'),
};

/** The web component of the form of "Assess loan at risk", named as the kit names the form of a user task. */
export const ASSESS_LOAN_AT_RISK_ELEMENT = elementName.userTask(BPMN_PROCESS_ID, ASSESS_LOAN_AT_RISK, 'form');

/**
 * The web components of the case page of a portfolio review: one for the area 'all' and one for
 * 'information'. The page has no actions, so a cockpit with areas draws no 'actions' part.
 */
export const PORTFOLIO_REVIEW_PAGE_ELEMENTS = {
  all: elementName.workflow(BPMN_PROCESS_ID, 'page'),
  information: elementName.workflow(BPMN_PROCESS_ID, 'information'),
};

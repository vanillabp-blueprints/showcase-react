import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { createApp, h } from 'vue';
import AssessLoanAtRiskForm from '@assess-loan-at-risk/AssessLoanAtRiskForm.vue';
import { header } from '@data/header';
import { userTaskForm } from '@data/user-task-form';
import { userTaskListColumns } from '@data/user-task-list';
import { workflowPage } from '@data/workflow-page';
import { workflowListColumns } from '@data/workflow-list';
import { ASSESS_LOAN_AT_RISK_ELEMENT, PORTFOLIO_REVIEW_PAGE_ELEMENTS, START_REVIEW_ELEMENTS, WORKFLOW_MODULE_ID } from '@loan-maintenance';
import PortfolioReviewAllArea from '@portfolio-review-page/PortfolioReviewAllArea.vue';
import PortfolioReviewInformationArea from '@portfolio-review-page/PortfolioReviewInformationArea.vue';
import StartReviewButton from '@portfolio-review-start/StartReviewButton.vue';
import StartReviewForm from '@portfolio-review-start/StartReviewForm.vue';
import { STYLE } from '@shared';
import { devShellPages } from './devShellPages';

// The same data entries and components which the cockpit loads as a built module, here from their
// source files. So the dev server swaps them while somebody types, and both show the same parts.
// The dev shell keeps this list of names and components for itself: no visual entry imports it.
const components = {
  [START_REVIEW_ELEMENTS.button]: StartReviewButton,
  [START_REVIEW_ELEMENTS.form]: StartReviewForm,
  [ASSESS_LOAN_AT_RISK_ELEMENT]: AssessLoanAtRiskForm,
  [PORTFOLIO_REVIEW_PAGE_ELEMENTS.all]: PortfolioReviewAllArea,
  [PORTFOLIO_REVIEW_PAGE_ELEMENTS.information]: PortfolioReviewInformationArea,
};

createApp({
  render: () => h(DevShellApp, { workflowModuleId: WORKFLOW_MODULE_ID, components, header, userTaskForm, workflowPage, userTaskListColumns, workflowListColumns, style: STYLE, devShellPages }),
}).use(devShellVuetify).mount('#app');

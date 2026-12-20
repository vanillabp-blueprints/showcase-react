import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { createApp, h } from 'vue';
import ActionsArea from '@case-page/ActionsArea.vue';
import AllArea from '@case-page/AllArea.vue';
import BodyArea from '@case-page/BodyArea.vue';
import InformationArea from '@case-page/InformationArea.vue';
import ApproveLoanForm from '@approve-loan/ApproveLoanForm.vue';
import AssessRiskForm from '@assess-risk/AssessRiskForm.vue';
import CallCustomerForm from '@call-customer/CallCustomerForm.vue';
import CreditCheckAllArea from '@credit-check-page/CreditCheckAllArea.vue';
import CreditCheckInformationArea from '@credit-check-page/CreditCheckInformationArea.vue';
import OverdraftAllArea from '@overdraft-page/OverdraftAllArea.vue';
import OverdraftInformationArea from '@overdraft-page/OverdraftInformationArea.vue';
import RequestOverdraftButton from '@overdraft-form/RequestOverdraftButton.vue';
import RequestOverdraftForm from '@overdraft-form/RequestOverdraftForm.vue';
import RateManuallyForm from '@rate-manually/RateManuallyForm.vue';
import CheckContractForm from '@check-contract/CheckContractForm.vue';
import CheckDocumentForm from '@check-document/CheckDocumentForm.vue';
import { header } from '@data/header';
import { userTaskForm } from '@data/user-task-form';
import { workflowPage } from '@data/workflow-page';
import { userTaskListColumns } from '@data/user-task-list';
import { workflowListColumns } from '@data/workflow-list';
import { APPROVE_LOAN_ELEMENT, ASSESS_RISK_ELEMENT, CALL_CUSTOMER_ELEMENT, CASE_PAGE_ELEMENTS, CHECK_CONTRACT_ELEMENT, CHECK_DOCUMENT_ELEMENT, CREDIT_CHECK_PAGE_ELEMENTS, OVERDRAFT_FORM_ELEMENTS, OVERDRAFT_PAGE_ELEMENTS, RATE_MANUALLY_ELEMENT, START_FORM_ELEMENTS, WORKFLOW_MODULE_ID } from '@loan-approval';
import { STYLE } from '@shared';
import RequestLoanButton from '@start-form/RequestLoanButton.vue';
import RequestLoanForm from '@start-form/RequestLoanForm.vue';
import { devShellPages } from './devShellPages';

// The same data entries and components which the cockpit loads as a built module, here from their
// source files. So the dev server swaps them while somebody types, and both show the same parts.
// The dev shell keeps this list of names and components for itself: no visual entry imports it.
const components = {
  [START_FORM_ELEMENTS.button]: RequestLoanButton,
  [START_FORM_ELEMENTS.form]: RequestLoanForm,
  [OVERDRAFT_FORM_ELEMENTS.button]: RequestOverdraftButton,
  [OVERDRAFT_FORM_ELEMENTS.form]: RequestOverdraftForm,
  [CALL_CUSTOMER_ELEMENT]: CallCustomerForm,
  [CHECK_DOCUMENT_ELEMENT]: CheckDocumentForm,
  [CHECK_CONTRACT_ELEMENT]: CheckContractForm,
  [ASSESS_RISK_ELEMENT]: AssessRiskForm,
  [APPROVE_LOAN_ELEMENT]: ApproveLoanForm,
  [RATE_MANUALLY_ELEMENT]: RateManuallyForm,
  [CREDIT_CHECK_PAGE_ELEMENTS.all]: CreditCheckAllArea,
  [CREDIT_CHECK_PAGE_ELEMENTS.information]: CreditCheckInformationArea,
  [OVERDRAFT_PAGE_ELEMENTS.all]: OverdraftAllArea,
  [OVERDRAFT_PAGE_ELEMENTS.information]: OverdraftInformationArea,
  [CASE_PAGE_ELEMENTS.all]: AllArea,
  [CASE_PAGE_ELEMENTS.information]: InformationArea,
  [CASE_PAGE_ELEMENTS.body]: BodyArea,
  [CASE_PAGE_ELEMENTS.actions]: ActionsArea,
};

createApp({
  render: () =>
    h(DevShellApp, {
      workflowModuleId: WORKFLOW_MODULE_ID,
      components,
      header,
      userTaskForm,
      workflowPage,
      userTaskListColumns,
      style: STYLE,
      workflowListColumns,
      devShellPages,
    }),
}).use(devShellVuetify).mount('#app');

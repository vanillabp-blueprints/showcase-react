import { describe, expect, it } from 'vitest';
import { header } from '../src/data/header';
import { userTaskForm } from '../src/data/user-task-form';
import { userTaskListColumns } from '../src/data/user-task-list';
import { workflowListColumns } from '../src/data/workflow-list';
import { workflowPage } from '../src/data/workflow-page';
import { APPROVE_LOAN_ELEMENT, ASSESS_RISK_ELEMENT, CALL_CUSTOMER_ELEMENT, CASE_PAGE_ELEMENTS, CHECK_CONTRACT_ELEMENT, CHECK_DOCUMENT_ELEMENT, CREDIT_CHECK_PAGE_ELEMENTS, OVERDRAFT_FORM_ELEMENTS, OVERDRAFT_PAGE_ELEMENTS, RATE_MANUALLY_ELEMENT, START_FORM_ELEMENTS } from '../src/loan-approval';

const userOf = (...groups: string[]) => ({ id: 'someone', groups: groups.map((id) => ({ id })) });

describe('the data entry Header', () => {
  it('names the button of the loan request and the button of the overdraft request for an advisor', () => {
    expect(header(userOf('ADVISORS'))).toEqual([
      { entry: 'StartForm', element: START_FORM_ELEMENTS.button },
      { entry: 'OverdraftForm', element: OVERDRAFT_FORM_ELEMENTS.button },
    ]);
  });

  it.each([['TEAM_LEADS'], ['BACK_OFFICE', 'RISK_TEAM'], []])('names nothing for the groups %s', (...groups) => {
    expect(header(userOf(...groups))).toBeUndefined();
  });

  it('names nothing when nobody is logged in', () => {
    expect(header(undefined)).toBeUndefined();
    expect(header({ groups: [{ id: 'ADVISORS' }] })).toBeUndefined();
  });
});

describe('the data entry WorkflowList', () => {
  it('adds customer, amount, status and advisor to the case list of a loan request', () => {
    const columns = workflowListColumns({ bpmnProcessId: 'loan_approval' });

    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.amount', 'details.status', 'details.advisor']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.amount', 'details.status']);
  });

  it('adds customer, requested limit, granted limit and status to the case list of an overdraft request', () => {
    const columns = workflowListColumns({ bpmnProcessId: 'overdraft_request' });

    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.requestedLimit', 'details.grantedLimit', 'details.status']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.requestedLimit', 'details.grantedLimit', 'details.status']);
    expect(columns?.map((column) => column.title.en)).toEqual(['Customer', 'Requested limit', 'Granted limit', 'Status']);
    expect(columns?.map((column) => column.title.de)).toEqual(['Kunde', 'Gewünschter Rahmen', 'Gewährter Rahmen', 'Status']);
  });

  it('adds customer, asked for, status and score to the case list of a credit check', () => {
    const columns = workflowListColumns({ bpmnProcessId: 'credit_check' });

    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.askedFor', 'details.status', 'details.score']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.status']);
    expect(columns?.map((column) => column.title.en)).toEqual(['Customer', 'Asked for', 'Status', 'Score']);
    expect(columns?.map((column) => column.title.de)).toEqual(['Kunde', 'Angefragt für', 'Status', 'Score']);
  });

  it('adds nothing to the cases of other processes', () => {
    expect(workflowListColumns({ bpmnProcessId: 'portfolio_review' })).toBeUndefined();
  });
});

describe('the data entry UserTaskForm', () => {
  it('names the form of "Call customer" with the entry and the web component of the build', () => {
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'callCustomer' })).toEqual({
      entry: 'CallCustomerForm',
      element: CALL_CUSTOMER_ELEMENT,
    });
    expect(CALL_CUSTOMER_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--call-customer--form$/);
  });

  it('names the form of "Check document" for the document check, a section of the loan request', () => {
    expect(userTaskForm({ bpmnProcessId: 'document_check', taskDefinition: 'checkDocument' })).toEqual({
      entry: 'CheckDocumentForm',
      element: CHECK_DOCUMENT_ELEMENT,
    });
    expect(CHECK_DOCUMENT_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-document-check--check-document--form$/);
  });

  it('names the form of "Check contract" for the loan request', () => {
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'checkContract' })).toEqual({
      entry: 'CheckContractForm',
      element: CHECK_CONTRACT_ELEMENT,
    });
    expect(CHECK_CONTRACT_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--check-contract--form$/);
    expect(userTaskForm({ bpmnProcessId: 'document_check', taskDefinition: 'checkContract' })).toBeUndefined();
  });

  it('names the form of "Rate customer manually" for the credit check, and for no other process', () => {
    expect(userTaskForm({ bpmnProcessId: 'credit_check', taskDefinition: 'rateCustomerManually' })).toEqual({
      entry: 'RateManuallyForm',
      element: RATE_MANUALLY_ELEMENT,
    });
    expect(RATE_MANUALLY_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-credit-check--rate-customer-manually--form$/);
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'rateCustomerManually' })).toBeUndefined();
  });

  it('names the form of "Approve loan" for the loan request', () => {
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'approveLoan' })).toEqual({
      entry: 'ApproveLoanForm',
      element: APPROVE_LOAN_ELEMENT,
    });
    expect(APPROVE_LOAN_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--approve-loan--form$/);
    expect(userTaskForm({ bpmnProcessId: 'document_check', taskDefinition: 'approveLoan' })).toBeUndefined();
  });

  it('names the form of "Assess risk" for the loan request', () => {
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'assessRisk' })).toEqual({
      entry: 'AssessRiskForm',
      element: ASSESS_RISK_ELEMENT,
    });
    expect(ASSESS_RISK_ELEMENT).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--assess-risk--form$/);
    expect(userTaskForm({ bpmnProcessId: 'document_check', taskDefinition: 'assessRisk' })).toBeUndefined();
  });

  it('names no form for another task or another process', () => {
    expect(userTaskForm({ bpmnProcessId: 'loan_approval', taskDefinition: 'checkDocument' })).toBeUndefined();
    expect(userTaskForm({ bpmnProcessId: 'document_check', taskDefinition: 'callCustomer' })).toBeUndefined();
    expect(userTaskForm({ bpmnProcessId: 'credit_check', taskDefinition: 'callCustomer' })).toBeUndefined();
    expect(userTaskForm({ bpmnProcessId: 'overdraft_request', taskDefinition: 'rateCustomerManually' })).toBeUndefined();
  });
});

describe('the data entry UserTaskList', () => {
  it('adds customer, amount, advisor, the promised answer date and the risk class (once known) to the tasks of a loan request', () => {
    const columns = userTaskListColumns({ bpmnProcessId: 'loan_approval' });

    expect(columns?.map((column) => column.path)).toEqual([
      'details.customer', 'details.amount', 'details.advisor', 'details.promisedAnswerDate', 'details.riskClass',
    ]);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.amount', 'details.riskClass']);
    expect(columns?.find((column) => column.path === 'details.riskClass')?.title).toEqual({ en: 'Risk class', de: 'Risikoklasse' });
  });

  it('adds the same columns to the tasks of the document check', () => {
    expect(userTaskListColumns({ bpmnProcessId: 'document_check' })?.map((column) => column.path)).toEqual([
      'details.customer', 'details.amount', 'details.advisor', 'details.promisedAnswerDate', 'details.riskClass',
    ]);
  });

  it('adds customer and the kind of case which asked to the task of a credit check', () => {
    const columns = userTaskListColumns({ bpmnProcessId: 'credit_check' });

    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.askedFor']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.askedFor']);
  });

  it('adds nothing to the tasks of other processes', () => {
    expect(userTaskListColumns({ bpmnProcessId: 'overdraft_request' })).toBeUndefined();
  });
});

describe('the data entry WorkflowPage', () => {
  it('names the page of a loan request with the entry and the web components of the build', () => {
    expect(workflowPage({ bpmnProcessId: 'loan_approval' })).toEqual({ entry: 'LoanApprovalPage', element: CASE_PAGE_ELEMENTS });
    expect(CASE_PAGE_ELEMENTS.all).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--page$/);
    expect(CASE_PAGE_ELEMENTS.information).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--information$/);
    expect(CASE_PAGE_ELEMENTS.body).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--body$/);
    expect(CASE_PAGE_ELEMENTS.actions).toMatch(/^loan-approval-[a-z0-9]+-loan-approval--actions$/);
  });

  it('names the page of a credit check, which has no actions', () => {
    expect(workflowPage({ bpmnProcessId: 'credit_check' })).toEqual({ entry: 'CreditCheckPage', element: CREDIT_CHECK_PAGE_ELEMENTS });
    expect(CREDIT_CHECK_PAGE_ELEMENTS.all).toMatch(/^loan-approval-[a-z0-9]+-credit-check--page$/);
    expect(Object.keys(CREDIT_CHECK_PAGE_ELEMENTS)).toEqual(['all', 'information']);
  });

  it('names the page of an overdraft request, which has no actions', () => {
    expect(workflowPage({ bpmnProcessId: 'overdraft_request' })).toEqual({ entry: 'OverdraftPage', element: OVERDRAFT_PAGE_ELEMENTS });
    expect(OVERDRAFT_PAGE_ELEMENTS.all).toMatch(/^loan-approval-[a-z0-9]+-overdraft-request--page$/);
    expect(Object.keys(OVERDRAFT_PAGE_ELEMENTS)).toEqual(['all', 'information']);
  });

  it('names nothing for the cases of other processes', () => {
    expect(workflowPage({ bpmnProcessId: 'portfolio_review' })).toBeUndefined();
  });
});

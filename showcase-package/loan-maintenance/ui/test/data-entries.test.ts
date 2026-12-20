import { describe, expect, it } from 'vitest';
import { header } from '../src/data/header';
import { userTaskForm } from '../src/data/user-task-form';
import { userTaskListColumns } from '../src/data/user-task-list';
import { workflowListColumns } from '../src/data/workflow-list';
import { workflowPage } from '../src/data/workflow-page';
import { ASSESS_LOAN_AT_RISK_ELEMENT, PORTFOLIO_REVIEW_PAGE_ELEMENTS, START_REVIEW_ELEMENTS } from '../src/loan-maintenance';

const userOf = (...groups: string[]) => ({ id: 'someone', groups: groups.map((id) => ({ id })) });

describe('the data entry Header', () => {
  it('AC-43 names the button "Start portfolio review" for a risk manager', () => {
    expect(header(userOf('RISK_MANAGERS'))).toEqual([{ entry: 'StartReview', element: START_REVIEW_ELEMENTS.button }]);
  });

  it('AC-43 names the button also for a user who is a risk manager among others', () => {
    expect(header(userOf('RISK_TEAM', 'RISK_MANAGERS'))).toHaveLength(1);
  });

  it.each([['RISK_TEAM'], ['ADVISORS'], ['TEAM_LEADS', 'APPROVERS'], []])('names nothing for the groups %s', (...groups) => {
    expect(header(userOf(...groups))).toBeUndefined();
  });

  it('names nothing when nobody is logged in', () => {
    expect(header(undefined)).toBeUndefined();
    expect(header({ groups: [{ id: 'RISK_MANAGERS' }] })).toBeUndefined();
  });
});

describe('the names of the web components', () => {
  it('carry the module id and are different for the button and the dialog', () => {
    expect(START_REVIEW_ELEMENTS.button).toMatch(/^loan-maintenance-/);
    expect(START_REVIEW_ELEMENTS.form).toMatch(/^loan-maintenance-/);
    expect(START_REVIEW_ELEMENTS.button).not.toBe(START_REVIEW_ELEMENTS.form);
  });
});

const taskOf = (bpmnProcessId: string, taskDefinition: string) =>
  ({ id: 'task-1', businessId: 'PR-2026-000007', bpmnProcessId, taskDefinition }) as Parameters<typeof userTaskForm>[0];

describe('the data entry UserTaskForm', () => {
  it('names the form of "Assess loan at risk"', () => {
    expect(userTaskForm(taskOf('portfolio_review', 'assessLoanAtRisk'))).toEqual({
      entry: 'AssessLoanAtRiskForm',
      element: ASSESS_LOAN_AT_RISK_ELEMENT,
    });
  });

  it.each([['portfolio_review', 'somethingElse'], ['portfolio_review', 'toString'], ['loan_approval', 'assessLoanAtRisk']])(
    'names nothing for the process %s and the task %s',
    (process, task) => {
      expect(userTaskForm(taskOf(process, task))).toBeUndefined();
    },
  );
});

describe('the data entry UserTaskList', () => {
  it('11.2 names customer, loan account number, old score and new score of a task of the portfolio review', () => {
    const columns = userTaskListColumns(taskOf('portfolio_review', 'assessLoanAtRisk'));
    expect(columns?.map((column) => column.path)).toEqual(['details.customer', 'details.loanAccountNumber', 'details.oldScore', 'details.newScore']);
  });

  it('names nothing for a task of another process', () => {
    expect(userTaskListColumns(taskOf('loan_approval', 'assessRisk'))).toBeUndefined();
  });
});

describe('the data entry WorkflowList', () => {
  it('11.5 names kind, loans, loans at risk and status of a portfolio review', () => {
    const columns = workflowListColumns({ bpmnProcessId: 'portfolio_review' });

    expect(columns?.map((column) => column.path)).toEqual(['details.kind', 'details.loans', 'details.loansAtRisk', 'details.status']);
    expect(columns?.filter((column) => column.type === 'i18n').map((column) => column.path)).toEqual(['details.kind', 'details.status']);
    expect(columns?.map((column) => column.title.en)).toEqual(['Kind', 'Loans', 'Loans at risk', 'Status']);
    expect(columns?.map((column) => column.title.de)).toEqual(['Art', 'Kredite', 'Gefährdete Kredite', 'Status']);
  });

  it('names nothing for a case of another process', () => {
    expect(workflowListColumns({ bpmnProcessId: 'loan_approval' })).toBeUndefined();
  });
});

describe('the data entry WorkflowPage', () => {
  it('names the page of a portfolio review, which has no actions', () => {
    expect(workflowPage({ bpmnProcessId: 'portfolio_review' })).toEqual({ entry: 'PortfolioReviewPage', element: PORTFOLIO_REVIEW_PAGE_ELEMENTS });
    expect(PORTFOLIO_REVIEW_PAGE_ELEMENTS.all).toMatch(/^loan-maintenance-[a-z0-9]+-portfolio-review--page$/);
    expect(Object.keys(PORTFOLIO_REVIEW_PAGE_ELEMENTS)).toEqual(['all', 'information']);
  });

  it('names nothing for a case of another process', () => {
    expect(workflowPage({ bpmnProcessId: 'loan_approval' })).toBeUndefined();
  });
});

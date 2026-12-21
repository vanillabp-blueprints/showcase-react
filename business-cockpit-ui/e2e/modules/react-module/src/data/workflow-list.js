export const workflowListColumns = (workflow) =>
  workflow.bpmnProcessId === 'LoanApproval'
    ? [{ title: { en: 'Amount', de: 'Betrag' }, path: 'details.amount', type: 'value', priority: 10, width: '', show: true, sortable: true, filterable: true, resizeable: true }]
    : undefined;

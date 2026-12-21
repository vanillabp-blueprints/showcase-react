export const workflowListColumns = (workflow) =>
  workflow.bpmnProcessId === 'CarRental'
    ? [{ title: { en: 'Car', de: 'Auto' }, path: 'details.car', type: 'value', priority: 10, width: '', show: true, sortable: true, filterable: true, resizeable: true }]
    : undefined;

import type { ColumnsOfWorkflowFunction } from '@acme/bc-module-kit';

export const workflowListColumns: ColumnsOfWorkflowFunction = (workflow) =>
  workflow.bpmnProcessId === 'TaxiRide'
    ? [{ title: { en: 'Fare', de: 'Fahrpreis' }, path: 'details.fare', type: 'value', priority: 10, width: '', show: true, sortable: true, filterable: true, resizeable: true }]
    : undefined;

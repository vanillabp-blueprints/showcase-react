import type { Column, ColumnsOfUserTaskFunction } from '@acme/bc-module-kit';

const column = (title: Column['title'], path: string, priority: number, type: Column['type']): Column => ({
  title, path, type, priority, width: '', show: true, sortable: true, filterable: true, resizeable: true,
});

export const userTaskListColumns: ColumnsOfUserTaskFunction = (userTask) =>
  userTask.bpmnProcessId === 'TaxiRide'
    ? [column({ en: 'Fare', de: 'Fahrpreis' }, 'details.fare', 10, 'value'), column({ en: 'Driver', de: 'Fahrer' }, 'details.driver', 20, 'person')]
    : undefined;

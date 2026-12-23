const column = (title, path, priority, type) => ({
  title,
  path,
  type,
  priority,
  width: '',
  show: true,
  sortable: true,
  filterable: true,
  resizeable: true,
});

export const userTaskListColumns = (userTask) =>
  userTask.bpmnProcessId === 'CarRental'
    ? [column({ en: 'Car', de: 'Auto' }, 'details.car', 10, 'value'), column({ en: 'Pick-up', de: 'Abholung' }, 'details.pickUpAt', 20, 'date-time')]
    : undefined;

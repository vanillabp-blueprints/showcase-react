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
  userTask.bpmnProcessId === 'LoanApproval'
    ? [column({ en: 'Amount', de: 'Betrag' }, 'details.amount', 10, 'value'), column({ en: 'Applicant', de: 'Antragsteller' }, 'details.applicant', 20, 'person')]
    : undefined;

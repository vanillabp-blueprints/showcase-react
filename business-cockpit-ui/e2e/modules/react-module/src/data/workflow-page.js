import { names, PROCESS } from '../element-names.js';

// One web component for the whole page, the area 'all'.
export const workflowPage = (workflow) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'LoanPage', element: names.workflow(PROCESS, 'page') } : undefined;

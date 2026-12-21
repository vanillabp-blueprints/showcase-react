import { names, PROCESS, TASK } from '../element-names.js';

// One web component for the whole form, the area 'all'.
export const userTaskForm = (userTask) =>
  userTask.bpmnProcessId === PROCESS && userTask.taskDefinition === TASK
    ? { entry: 'CheckLicenceForm', element: names.userTask(PROCESS, TASK, 'page') }
    : undefined;

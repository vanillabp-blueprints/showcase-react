import type { UserTaskFormFunction } from '@acme/bc-module-kit';
import { names, PROCESS, TASK } from '../element-names';

// One web component for the whole form, the area 'all'.
export const userTaskForm: UserTaskFormFunction = (userTask) =>
  userTask.bpmnProcessId === PROCESS && userTask.taskDefinition === TASK
    ? { entry: 'ConfirmRideForm', element: names.userTask(PROCESS, TASK, 'page') }
    : undefined;

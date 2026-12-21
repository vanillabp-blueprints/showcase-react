// Picks the form of a user task. It names the visual entry and its web components as strings and
// imports no form, so this entry stays free of React.
import { names, PROCESS, TASK } from '../element-names.js';

export const userTaskForm = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS || userTask.taskDefinition !== TASK) return undefined;
  return {
    entry: 'AssessRiskForm',
    element: {
      body: names.userTask(PROCESS, TASK, 'form'),
      information: names.userTask(PROCESS, TASK, 'information'),
      actions: names.userTask(PROCESS, TASK, 'actions'),
    },
  };
};

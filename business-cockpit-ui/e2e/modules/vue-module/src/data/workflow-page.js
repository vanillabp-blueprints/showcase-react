// The page of a case in three areas. 'all' is there as well, for a cockpit without areas.
import { names, PROCESS } from '../element-names.js';

export const workflowPage = (workflow) =>
  workflow.bpmnProcessId === PROCESS
    ? {
        entry: 'RentalPage',
        element: {
          body: names.workflow(PROCESS, 'body'),
          information: names.workflow(PROCESS, 'information'),
          actions: names.workflow(PROCESS, 'actions'),
          all: names.workflow(PROCESS, 'page'),
        },
      }
    : undefined;

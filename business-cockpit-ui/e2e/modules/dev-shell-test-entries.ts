// The test applications of the three dev shells hand over the data entries of their test module
// through this wrapper. Each call of `userTaskForm` and `workflowPage` and its answer go into the
// list `bcDevShellCalls` of the window, so a test sees that the dev shell called the module's own
// function and drew what it answered.
//
// Two task definitions get an answer the module itself never gives: a name for which the module
// handed over no component, and a name without the prefix of the module. A test reports a user
// task with one of them to see what the dev shell shows for such a mistake.
import { elementPrefix, type BcPageParts, type UserTask, type UserTaskFormFunction, type Workflow, type WorkflowPageFunction } from '@acme/bc-module-kit';

export const taskWithoutComponent = 'withoutComponent';
export const taskWithoutPrefix = 'withoutPrefix';

export interface CallOfADataEntry {
  entry: 'userTaskForm' | 'workflowPage';
  id: string;
  answer: BcPageParts | undefined;
}

interface EntriesOfTheModule {
  userTaskForm?: UserTaskFormFunction;
  workflowPage?: WorkflowPageFunction;
}

declare global {
  interface Window {
    bcDevShellCalls?: CallOfADataEntry[];
  }
}

function remember(call: CallOfADataEntry) {
  (window.bcDevShellCalls ??= []).push(call);
  return call.answer;
}

/** The entries of the module, with the calls recorded and the two mistakes of the tests. */
export function entriesForTheTests<Entries extends EntriesOfTheModule>(workflowModuleId: string, entries: Entries): Entries {
  const { userTaskForm, workflowPage } = entries;
  const answerOfTheTest = (userTask: UserTask): BcPageParts | undefined => {
    if (userTask.taskDefinition === taskWithoutComponent) {
      return { entry: 'UserTaskForm', element: `${elementPrefix(workflowModuleId)}-not-handed-over` };
    }
    if (userTask.taskDefinition === taskWithoutPrefix) {
      return { entry: 'UserTaskForm', element: 'another-module-form' };
    }
    return userTaskForm?.(userTask);
  };
  return {
    ...entries,
    userTaskForm: userTaskForm && ((userTask: UserTask) => remember({ entry: 'userTaskForm', id: userTask.id, answer: answerOfTheTest(userTask) })),
    workflowPage: workflowPage && ((workflow: Workflow) => remember({ entry: 'workflowPage', id: workflow.id, answer: workflowPage(workflow) })),
  };
}

import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { OfficialTasklistApi, OfficialWorkflowlistApi, usersOwnTasksClient } from '../api/clients';
import type { UserTaskRetrieveMode, WorkflowRetrieveMode } from '../api/generated/official-gui-api';
import { listenToDeliveriesOf } from '../updates/updateStream';

// The counts in the header toggle always use the default primary filter of the interview
// (`Q-PRIMARY-FILTERS`, `Q-WORKFLOW-FILTERS`), never the one the user chose last in a list. So a
// count means the same for every user and in every browser.
const defaultPrimaryFilterOfTasks: UserTaskRetrieveMode = 'OpenTasksWithoutFollowUp';
const defaultPrimaryFilterOfCases: WorkflowRetrieveMode = 'InProgress';

const allTasks = new OfficialTasklistApi();
const usersOwnTasks = new OfficialTasklistApi({ client: usersOwnTasksClient });
const cases = new OfficialWorkflowlistApi();

export interface ListCounts {
  myTasks?: number;
  allTasks?: number;
  cases?: number;
}

const keepTheLastValue = () => {};

async function countTasks(tasklist: OfficialTasklistApi) {
  const answer = await tasklist.countUserTasks({
    userTaskCountsRequest: { filters: [{ key: 'toggle', mode: defaultPrimaryFilterOfTasks }] },
  });
  return answer.counts[0].count;
}

async function countCases() {
  const answer = await cases.countWorkflows({
    workflowCountsRequest: { filters: [{ key: 'toggle', mode: defaultPrimaryFilterOfCases }] },
  });
  return answer.counts[0].count;
}

// The counts of the three lists in the header. They are asked again when the application opens,
// when the user opens another screen, and when the user comes back to the tab. The counts of the
// tasks are asked again once for each delivery of user tasks on the update stream, the count of the
// cases once for each delivery of cases. A count that does not load keeps its last value, so the
// toggle does not jump.
export function useCounts(): ListCounts {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState<ListCounts>({});

  const keep = useCallback((name: keyof ListCounts) => (count: number) => setCounts((earlier) => ({ ...earlier, [name]: count })), []);
  const askTheTaskCountsAgain = useCallback(() => {
    countTasks(usersOwnTasks).then(keep('myTasks'), keepTheLastValue);
    countTasks(allTasks).then(keep('allTasks'), keepTheLastValue);
  }, [keep]);
  const askTheCaseCountAgain = useCallback(() => {
    countCases().then(keep('cases'), keepTheLastValue);
  }, [keep]);
  const askAllCountsAgain = useCallback(() => {
    askTheTaskCountsAgain();
    askTheCaseCountAgain();
  }, [askTheTaskCountsAgain, askTheCaseCountAgain]);

  useEffect(askAllCountsAgain, [pathname, askAllCountsAgain]);

  useEffect(() => listenToDeliveriesOf('UserTask', askTheTaskCountsAgain), [askTheTaskCountsAgain]);
  useEffect(() => listenToDeliveriesOf('Workflow', askTheCaseCountAgain), [askTheCaseCountAgain]);

  useEffect(() => {
    const askWhenTheTabIsVisibleAgain = () => {
      if (document.visibilityState === 'visible') {
        askAllCountsAgain();
      }
    };
    document.addEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
    return () => document.removeEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
  }, [askAllCountsAgain]);

  return counts;
}

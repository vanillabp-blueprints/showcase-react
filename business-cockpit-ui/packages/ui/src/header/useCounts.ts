import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { OfficialTasklistApi, OfficialWorkflowlistApi, usersOwnTasksClient } from '../api/clients';
import type { UserTaskRetrieveMode, WorkflowRetrieveMode } from '../api/generated/official-gui-api';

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
// when the user opens another screen, and when the user comes back to the tab. A count that does
// not load keeps its last value, so the toggle does not jump.
export function useCounts(): ListCounts {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState<ListCounts>({});

  const askAllCountsAgain = useCallback(() => {
    const keep = (name: keyof ListCounts) => (count: number) => setCounts((earlier) => ({ ...earlier, [name]: count }));
    const keepTheLastValue = () => {};
    countTasks(usersOwnTasks).then(keep('myTasks'), keepTheLastValue);
    countTasks(allTasks).then(keep('allTasks'), keepTheLastValue);
    countCases().then(keep('cases'), keepTheLastValue);
  }, []);

  useEffect(askAllCountsAgain, [pathname, askAllCountsAgain]);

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

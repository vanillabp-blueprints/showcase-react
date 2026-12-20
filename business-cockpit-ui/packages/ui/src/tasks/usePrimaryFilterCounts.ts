import { useCallback, useEffect, useRef, useState } from 'react';
import type { SearchQuery, UserTaskRetrieveMode } from '../api/generated/official-gui-api';
import { offeredPrimaryFilters, type PrimaryFilterCounts } from '../lists/PrimaryFilter';
import { tasklistOf, type TaskListName } from './useTaskPage';

const closed: UserTaskRetrieveMode = 'ClosedTasksOnly';

// The counts next to the primary filters of a task list. The count of the chosen filter comes with
// its page. The other open filters ask the count endpoint of the list's own base path, in one
// request, when the list opens and when the user comes back to the tab. The count of the closed
// tasks is asked only while the mouse is over its button, and forgotten when it leaves. Every count
// takes the searches of the list, so it counts what the list would show.
export function usePrimaryFilterCounts(
  list: TaskListName,
  chosen: UserTaskRetrieveMode,
  searchQueries: SearchQuery[],
  totalOfTheChosen?: number,
) {
  // A new array with the same searches must not count again.
  const searchesAsText = JSON.stringify(searchQueries);
  const [counts, setCounts] = useState<PrimaryFilterCounts>({});
  const [closedCount, setClosedCount] = useState<number>();
  // An answer that comes after the mouse has left shows nothing.
  const isTheMouseOverClosed = useRef(false);

  const askTheOtherCounts = useCallback(() => {
    const others = offeredPrimaryFilters.filter((primaryFilter) => primaryFilter !== chosen && primaryFilter !== closed);
    if (others.length === 0) {
      return;
    }
    const searches: SearchQuery[] = JSON.parse(searchesAsText);
    const filters = others.map((mode) => ({ key: mode, mode, ...(searches.length > 0 && { searchQueries: searches }) }));
    tasklistOf[list].countUserTasks({ userTaskCountsRequest: { filters } }).then(
      (answer) => setCounts(Object.fromEntries(answer.counts.map(({ key, count }) => [key, count]))),
      // A count that does not load keeps its last value.
      (error: unknown) => console.warn('The counts of the primary filters could not be loaded.', error),
    );
  }, [list, chosen, searchesAsText]);

  useEffect(askTheOtherCounts, [askTheOtherCounts]);

  useEffect(() => {
    const askWhenTheTabIsVisibleAgain = () => {
      if (document.visibilityState === 'visible') {
        askTheOtherCounts();
      }
    };
    document.addEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
    return () => document.removeEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
  }, [askTheOtherCounts]);

  const mouseOverClosed = useCallback(
    (isOver: boolean) => {
      isTheMouseOverClosed.current = isOver;
      if (!isOver) {
        setClosedCount(undefined);
        return;
      }
      const searches: SearchQuery[] = JSON.parse(searchesAsText);
      const filters = [{ key: closed, mode: closed, ...(searches.length > 0 && { searchQueries: searches }) }];
      tasklistOf[list].countUserTasks({ userTaskCountsRequest: { filters } }).then(
        (answer) => setClosedCount(isTheMouseOverClosed.current ? answer.counts[0]?.count : undefined),
        () => setClosedCount(undefined),
      );
    },
    [list, searchesAsText],
  );

  const shown: PrimaryFilterCounts = { ...counts, [chosen]: totalOfTheChosen };
  if (chosen !== closed) {
    shown[closed] = closedCount;
  }
  return { counts: shown, mouseOverClosed };
}

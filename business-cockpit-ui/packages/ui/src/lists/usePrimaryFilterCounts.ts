import { useCallback, useEffect, useRef, useState } from 'react';
import type { SearchQuery } from '../api/generated/official-gui-api';
import { listenToDeliveriesOf } from '../updates/updateStream';
import type { CountFilter, ListKind, RowOfAList } from './listKind';
import type { PrimaryFilterCounts } from './PrimaryFilter';

// What the counts need of the kind of the rows.
type KindOfTheCounts<Mode extends string> = Pick<ListKind<RowOfAList, Mode, string, unknown>, 'count' | 'primaryFilters' | 'updates'>;

// The counts next to the primary filters of a list. The count of the chosen filter comes with its
// page, also when the page is read again after a change. The other filters ask the count endpoint
// of the list, in one request, when the list opens, once for each delivery of the update stream for
// the kind of the list, and when the user comes back to the tab. The count of a filter that is counted on mouse-over, the
// closed tasks, is asked only while the mouse is over its button, and forgotten when it leaves.
// Every count takes the searches of the list, so it counts what the list would show.
export function usePrimaryFilterCounts<Mode extends string>(
  kind: KindOfTheCounts<Mode>,
  chosen: Mode,
  searchQueries: SearchQuery[],
  totalOfTheChosen?: number,
) {
  const { count, primaryFilters, updates } = kind;
  const onMouseOver = primaryFilters.countedOnMouseOver;
  // A new array with the same searches must not count again.
  const searchesAsText = JSON.stringify(searchQueries);
  const [counts, setCounts] = useState<PrimaryFilterCounts<Mode>>({});
  const [countOnMouseOver, setCountOnMouseOver] = useState<number>();
  // An answer that comes after the mouse has left shows nothing.
  const isTheMouseOver = useRef(false);

  const filtersOf = useCallback(
    (modes: Mode[]): Array<CountFilter<Mode>> => {
      const searches: SearchQuery[] = JSON.parse(searchesAsText);
      return modes.map((mode) => ({ key: mode, mode, ...(searches.length > 0 && { searchQueries: searches }) }));
    },
    [searchesAsText],
  );

  const askTheOtherCounts = useCallback(() => {
    const others = primaryFilters.offered.filter((primaryFilter) => primaryFilter !== chosen && primaryFilter !== onMouseOver);
    if (others.length === 0) {
      return;
    }
    count(filtersOf(others)).then(
      (answer) => setCounts(Object.fromEntries(answer.map(({ key, count: number }) => [key, number])) as PrimaryFilterCounts<Mode>),
      // A count that does not load keeps its last value.
      (error: unknown) => console.warn('The counts of the primary filters could not be loaded.', error),
    );
  }, [count, primaryFilters, onMouseOver, chosen, filtersOf]);

  useEffect(askTheOtherCounts, [askTheOtherCounts]);

  useEffect(() => listenToDeliveriesOf(updates, askTheOtherCounts), [updates, askTheOtherCounts]);

  useEffect(() => {
    const askWhenTheTabIsVisibleAgain = () => {
      if (document.visibilityState === 'visible') {
        askTheOtherCounts();
      }
    };
    document.addEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
    return () => document.removeEventListener('visibilitychange', askWhenTheTabIsVisibleAgain);
  }, [askTheOtherCounts]);

  const mouseOver = useCallback(
    (isOver: boolean) => {
      isTheMouseOver.current = isOver;
      if (!onMouseOver) {
        return;
      }
      if (!isOver) {
        setCountOnMouseOver(undefined);
        return;
      }
      count(filtersOf([onMouseOver])).then(
        (answer) => setCountOnMouseOver(isTheMouseOver.current ? answer[0]?.count : undefined),
        () => setCountOnMouseOver(undefined),
      );
    },
    [count, onMouseOver, filtersOf],
  );

  const shown: PrimaryFilterCounts<Mode> = { ...counts, [chosen]: totalOfTheChosen };
  if (onMouseOver && chosen !== onMouseOver) {
    shown[onMouseOver] = countOnMouseOver;
  }
  return { counts: shown, mouseOver };
}

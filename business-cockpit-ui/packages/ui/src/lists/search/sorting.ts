import { useCallback, useMemo, useState } from 'react';

// The column a list is sorted by, by its name, and the direction. Without a column the list keeps
// the default order of the server.
export interface ChosenSort {
  column: string;
  isAscending: boolean;
}

// A click on a header sorts by its column, ascending. A second click on the same header turns the
// direction, and a third goes back to the default order of the list.
export function sortAfterAClickOn(column: string, current: ChosenSort | undefined): ChosenSort | undefined {
  if (current?.column !== column) {
    return { column, isAscending: true };
  }
  return current.isAscending ? { column, isAscending: false } : undefined;
}

export interface ListSorting {
  chosen: ChosenSort | undefined;
  clickOnHeader: (column: string) => void;
  backToTheDefaultOrder: () => void;
}

export function useListSorting(): ListSorting {
  const [chosen, setChosen] = useState<ChosenSort>();
  const clickOnHeader = useCallback((column: string) => setChosen((current) => sortAfterAClickOn(column, current)), []);
  const backToTheDefaultOrder = useCallback(() => setChosen(undefined), []);
  return useMemo(() => ({ chosen, clickOnHeader, backToTheDefaultOrder }), [chosen, clickOnHeader, backToTheDefaultOrder]);
}

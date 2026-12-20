import { useCallback, useMemo, useState } from 'react';
import type { SearchQuery } from '../../api/generated/official-gui-api';

// The searches of one list: the full-text search and one search term per column. The server
// joins two terms on the same path with OR. So the list keeps one term per path, and a new term
// replaces the old one of its column.
export interface ListSearch {
  fullText: string;
  // The term of each column, by the path the filter searches.
  termOfColumn: Readonly<Record<string, string>>;
  // What the list sends: the full-text search without a path, and one entry per filtered column.
  searchQueries: SearchQuery[];
  // The same without the full-text search. A new full-text search replaces the old one, so its
  // suggestions must not be narrowed by it.
  columnSearchQueries: SearchQuery[];
  isSearching: boolean;
  searchFullText: (text: string) => void;
  // An empty term removes the filter of the column.
  filterColumn: (path: string, term: string) => void;
  resetAll: () => void;
}

// The search ignores upper and lower case, for the full text and for a column alike. The input goes
// to the server as it was typed, because the server escapes it itself.
function searchQueriesOf(termOfColumn: Record<string, string>) {
  return Object.entries(termOfColumn).map(([path, query]): SearchQuery => ({ path, query, caseInsensitive: true }));
}

export function useListSearch(): ListSearch {
  const [fullText, setFullText] = useState('');
  const [termOfColumn, setTermOfColumn] = useState<Record<string, string>>({});

  const filterColumn = useCallback((path: string, term: string) => {
    setTermOfColumn(({ [path]: _replaced, ...otherColumns }) => (term === '' ? otherColumns : { ...otherColumns, [path]: term }));
  }, []);

  const resetAll = useCallback(() => {
    setFullText('');
    setTermOfColumn({});
  }, []);

  return useMemo(() => {
    const columnSearchQueries = searchQueriesOf(termOfColumn);
    const fullTextQueries: SearchQuery[] = fullText === '' ? [] : [{ query: fullText, caseInsensitive: true }];
    return {
      fullText,
      termOfColumn,
      searchQueries: [...fullTextQueries, ...columnSearchQueries],
      columnSearchQueries,
      isSearching: fullText !== '' || columnSearchQueries.length > 0,
      searchFullText: setFullText,
      filterColumn,
      resetAll,
    };
  }, [fullText, termOfColumn, filterColumn, resetAll]);
}

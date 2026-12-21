import { useCallback, useMemo, useState } from 'react';

interface RowWithAnId {
  id: string;
}

export interface Selection<Row extends RowWithAnId> {
  // The selected rows by their id, as the list showed them last. A row that left the window of
  // loaded rows stays selected and keeps this copy, so a bulk action still reaches it.
  selectedRows: ReadonlyMap<string, Row>;
  isSelected: (id: string) => boolean;
  toggle: (row: Row) => void;
  // Draws a change into the kept copies, for example the effect of the user's own action.
  changeRows: (ids: string[], change: (row: Row) => Row) => void;
}

// The rows the user selected for the tools of the toolbar. A list keeps its selection in its own
// state, so switching to another list starts with an empty one: an action must never reach a task
// of a list the user no longer sees.
export function useSelection<Row extends RowWithAnId>(): Selection<Row> {
  const [selectedRows, setSelectedRows] = useState<ReadonlyMap<string, Row>>(new Map());

  const toggle = useCallback((row: Row) => {
    setSelectedRows((earlier) => {
      const next = new Map(earlier);
      if (!next.delete(row.id)) {
        next.set(row.id, row);
      }
      return next;
    });
  }, []);

  const changeRows = useCallback((ids: string[], change: (row: Row) => Row) => {
    setSelectedRows((earlier) => {
      if (!ids.some((id) => earlier.has(id))) {
        return earlier;
      }
      const next = new Map(earlier);
      ids.filter((id) => next.has(id)).forEach((id) => next.set(id, change(next.get(id)!)));
      return next;
    });
  }, []);

  return useMemo(
    () => ({ selectedRows, isSelected: (id: string) => selectedRows.has(id), toggle, changeRows }),
    [selectedRows, toggle, changeRows],
  );
}

import { useCallback, useMemo, useState } from 'react';

export interface Selection {
  selectedIds: ReadonlySet<string>;
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  takeOut: (ids: string[]) => void;
}

// The rows the user selected for the tools of the toolbar. The selection is a set of ids, so it
// stays when a row is drawn again with new values. A list keeps its selection in its own state, so
// switching to another list starts with an empty one.
export function useSelection(): Selection {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());

  const toggle = useCallback((id: string) => {
    setSelectedIds((earlier) => {
      const next = new Set(earlier);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const takeOut = useCallback((ids: string[]) => {
    setSelectedIds((earlier) => new Set([...earlier].filter((id) => !ids.includes(id))));
  }, []);

  return useMemo(
    () => ({ selectedIds, isSelected: (id: string) => selectedIds.has(id), toggle, takeOut }),
    [selectedIds, toggle, takeOut],
  );
}

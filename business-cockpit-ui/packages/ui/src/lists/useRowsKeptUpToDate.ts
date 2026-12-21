import { useEffect } from 'react';
import type { ListKind, RowOfAList } from './listKind';
import type { PageWindow } from './window/pageWindow';

// What keeping the rows up to date needs of the kind of the rows.
type KindOfTheUpdates<Row extends RowOfAList> = Pick<ListKind<Row, string, string, unknown>, 'readOne' | 'listenToChanges'>;

// Reads a loaded row again when its kind tells that it changed, for example when the BPMS activated
// a suspended task. Then the row shows its new state, and its actions follow it, without a reload.
// A row the user can no longer see stays as it is.
export function useRowsKeptUpToDate<Row extends RowOfAList>(
  kind: KindOfTheUpdates<Row>,
  pageWindow: PageWindow<Row> | undefined,
  changeRows: (ids: string[], change: () => Row) => void,
) {
  const { readOne, listenToChanges } = kind;
  useEffect(() => {
    const readTheRowAgain = (id: string) => {
      if (!pageWindow?.holds((row) => row.id === id)) {
        return;
      }
      readOne(id).then(
        (rowNow) => changeRows([rowNow.id], () => rowNow),
        (error: unknown) => console.warn('A changed row could not be read again.', error),
      );
    };
    return listenToChanges(readTheRowAgain);
  }, [readOne, listenToChanges, pageWindow, changeRows]);
}

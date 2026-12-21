import { useEffect } from 'react';
import { useCurrentUser } from '../shell/currentUser';
import type { ListKind, RowOfAList } from './listKind';
import type { PageWindow } from './window/pageWindow';

// What keeping the rows up to date needs of the kind of the rows.
type KindOfTheUpdates<Row extends RowOfAList> = Pick<ListKind<Row, string, string, unknown>, 'listenToChanges'>;

// Reads the window of the list again when its kind tells that a row changed elsewhere: by somebody
// else, by the BPMS, or by the user in another tab. Then new rows show, changed rows show their new
// data and their marker, and their actions follow them, without a reload. Only the rows of the
// window are read again, never the whole list.
export function useRowsKeptUpToDate<Row extends RowOfAList>(kind: KindOfTheUpdates<Row>, pageWindow: PageWindow<Row> | undefined) {
  const { listenToChanges } = kind;
  const currentUserId = useCurrentUser().id;
  useEffect(() => {
    if (!pageWindow) return;
    return listenToChanges((change) => pageWindow.readAgain([change]), currentUserId);
  }, [listenToChanges, pageWindow, currentUserId]);
}

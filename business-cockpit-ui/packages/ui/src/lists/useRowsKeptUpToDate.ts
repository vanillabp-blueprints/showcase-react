import { useEffect } from 'react';
import { useCurrentUser } from '../shell/currentUser';
import { isTheUsersOwnChange } from '../updates/changeByOthers';
import { listenToUpdatesOf, whichReloadsToTake } from '../updates/updateStream';
import type { ListKind, RowOfAList } from './listKind';
import type { PageWindow } from './window/pageWindow';

// What keeping the rows up to date needs of the kind of the rows.
type KindOfTheUpdates<Row extends RowOfAList> = Pick<ListKind<Row, string, string, unknown>, 'updates' | 'listenToOtherTabs'>;

// Reads the window of the list again when the update stream names a row of its kind: changed by
// somebody else, by the BPMS, or by the user in another tab. Whether the change was the user's own,
// the event says, never the row read again. Then new rows show, changed rows show their new
// data and their marker, and their actions follow them, without a reload. Only the rows of the
// window are read again, never the whole list. A `RELOAD` reads all rows of the window again, with
// the same start timestamp. The window opens when it is made, so the list sends its first request
// right before it starts to listen here; that moment decides which `RELOAD` the list skips.
export function useRowsKeptUpToDate<Row extends RowOfAList>(kind: KindOfTheUpdates<Row>, pageWindow: PageWindow<Row> | undefined) {
  const { updates, listenToOtherTabs } = kind;
  const currentUserId = useCurrentUser().id;
  useEffect(() => {
    if (!pageWindow) return;
    const takesTheReload = whichReloadsToTake();
    const stopListeningToTheStream = listenToUpdatesOf(updates, ({ event }, reload) => {
      if (reload) {
        if (takesTheReload(reload)) pageWindow.reload();
      } else {
        pageWindow.readAgain([{ id: event.id, isOwn: isTheUsersOwnChange(event, currentUserId) }]);
      }
    });
    const stopListeningToTheTabs = listenToOtherTabs?.((id) => pageWindow.readAgain([{ id, isOwn: true }]));
    return () => {
      stopListeningToTheStream();
      stopListeningToTheTabs?.();
    };
  }, [updates, listenToOtherTabs, pageWindow, currentUserId]);
}

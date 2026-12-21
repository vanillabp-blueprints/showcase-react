import { useEffect } from 'react';
import { OfficialTasklistApi } from '../api/clients';
import type { UserTask } from '../api/generated/official-gui-api';
import type { PageWindow } from '../lists/window/pageWindow';
import { listenToUserTaskUpdates } from '../updates/updateStream';
import { listenToTasksChangedInOtherTabs } from './taskChannel';

const tasklist = new OfficialTasklistApi();

// Reads a loaded row again when the update stream names its task, for example when the BPMS
// activated a suspended task. Then the row shows its new state, and its actions follow it, without a
// reload. A task the user changed in its own tab is read again at once, without waiting for the
// update stream. A task the user can no longer see keeps its row as it is.
export function useRowsKeptUpToDate(pageWindow: PageWindow<UserTask> | undefined, changeRows: (ids: string[], change: () => UserTask) => void) {
  useEffect(() => {
    const readTheRowAgain = (userTaskId: string) => {
      if (!pageWindow?.holds(({ id }) => id === userTaskId)) {
        return;
      }
      tasklist.getUserTask({ userTaskId }).then(
        (userTaskNow) => changeRows([userTaskNow.id], () => userTaskNow),
        (error: unknown) => console.warn('A changed user task could not be read again.', error),
      );
    };
    const stopListeningToTheStream = listenToUserTaskUpdates(({ event }) => {
      if (event.type !== 'RELOAD') {
        readTheRowAgain(event.id);
      }
    });
    const stopListeningToTheTabs = listenToTasksChangedInOtherTabs(readTheRowAgain);
    return () => {
      stopListeningToTheStream();
      stopListeningToTheTabs();
    };
  }, [pageWindow, changeRows]);
}

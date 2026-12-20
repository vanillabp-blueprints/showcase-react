import { useEffect, useRef } from 'react';
import { OfficialTasklistApi } from '../api/clients';
import type { UserTask } from '../api/generated/official-gui-api';
import { listenToUserTaskUpdates } from '../updates/updateStream';

const tasklist = new OfficialTasklistApi();

// Reads a loaded row again when the update stream names its task, for example when the BPMS
// activated a suspended task. Then the row shows its new state, and its actions follow it, without a
// reload. A task the user can no longer see keeps its row as it is.
export function useRowsKeptUpToDate(userTasks: UserTask[], changeRows: (ids: string[], change: () => UserTask) => void) {
  const loadedIds = useRef(new Set<string>());
  loadedIds.current = new Set(userTasks.map(({ id }) => id));

  useEffect(
    () =>
      listenToUserTaskUpdates(({ event }) => {
        if (event.type === 'RELOAD' || !loadedIds.current.has(event.id)) {
          return;
        }
        tasklist.getUserTask({ userTaskId: event.id }).then(
          (userTaskNow) => changeRows([userTaskNow.id], () => userTaskNow),
          (error: unknown) => console.warn('A changed user task could not be read again.', error),
        );
      }),
    [changeRows],
  );
}

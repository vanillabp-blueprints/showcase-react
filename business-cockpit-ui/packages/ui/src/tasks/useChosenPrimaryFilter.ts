import { useCallback, useEffect, useState } from 'react';
import type { UserTaskRetrieveMode } from '../api/generated/official-gui-api';
import { defaultPrimaryFilter, offeredPrimaryFilters } from '../lists/PrimaryFilter';
import { primaryFilterSetting, type ListOfSettings } from '../settings/settingKeys';
import { settings } from '../settings/settingsService';
import type { TaskListName } from './useTaskPage';

// The name under which each task list keeps its settings.
export const settingsOfTheList: Record<TaskListName, ListOfSettings> = { allTasks: 'all-tasks', myTasks: 'my-tasks' };

// The primary filter the user chose last in this list, kept as a setting of the user, so it holds
// in every browser. Each list keeps its own. A list the user never switched takes the default of
// the interview. It is undefined while the setting loads, so the list does not load the default
// rows first.
export function useChosenPrimaryFilter(list: TaskListName): [UserTaskRetrieveMode | undefined, (chosen: UserTaskRetrieveMode) => void] {
  const [chosen, setChosen] = useState<UserTaskRetrieveMode>();
  const key = primaryFilterSetting(settingsOfTheList[list]);

  useEffect(() => {
    let isStillWanted = true;
    settings
      .read<UserTaskRetrieveMode>(key)
      .catch((error: unknown) => {
        console.warn('The primary filter chosen last could not be read, so the list shows the default.', error);
        return undefined;
      })
      .then((stored) => {
        if (isStillWanted) {
          setChosen(stored && offeredPrimaryFilters.includes(stored) ? stored : defaultPrimaryFilter);
        }
      });
    return () => {
      isStillWanted = false;
    };
  }, [key]);

  const choose = useCallback(
    (primaryFilter: UserTaskRetrieveMode) => {
      setChosen(primaryFilter);
      settings.write(key, primaryFilter);
    },
    [key],
  );

  return [chosen, choose];
}

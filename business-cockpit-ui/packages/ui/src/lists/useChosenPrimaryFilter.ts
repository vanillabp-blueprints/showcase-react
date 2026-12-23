import { useCallback, useEffect, useState } from 'react';
import { primaryFilterSetting, type ListOfSettings } from '../settings/settingKeys';
import { settings } from '../settings/settingsService';
import type { PrimaryFilters } from './listKind';

// The primary filter the user chose last in this list, kept as a setting of the user, so it holds
// in every browser. Each list keeps its own. A list the user never switched takes the default of
// the interview. It is undefined while the setting loads, so the list does not load the default
// rows first.
export function useChosenPrimaryFilter<Mode extends string>(
  list: ListOfSettings,
  primaryFilters: PrimaryFilters<Mode>,
): [Mode | undefined, (chosen: Mode) => void] {
  const [chosen, setChosen] = useState<Mode>();
  const key = primaryFilterSetting(list);

  useEffect(() => {
    let isStillWanted = true;
    settings
      .read<Mode>(key)
      .catch((error: unknown) => {
        console.warn('The primary filter chosen last could not be read, so the list shows the default.', error);
        return undefined;
      })
      .then((stored) => {
        if (isStillWanted) {
          setChosen(stored && primaryFilters.offered.includes(stored) ? stored : primaryFilters.default);
        }
      });
    return () => {
      isStillWanted = false;
    };
  }, [key, primaryFilters]);

  const choose = useCallback(
    (primaryFilter: Mode) => {
      setChosen(primaryFilter);
      settings.write(key, primaryFilter);
    },
    [key],
  );

  return [chosen, choose];
}

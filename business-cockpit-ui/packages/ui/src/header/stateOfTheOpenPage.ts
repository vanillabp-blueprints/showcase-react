import { createContext, useContext, useEffect } from 'react';
import type { RowState } from '../lists/rowLook';

// The page of an open task or case tells the application header the state of what it shows, so the
// header can take the look of that state. The frame of the cockpit keeps the state.
export const TellTheStateOfTheOpenPageContext = createContext<(state: RowState | undefined) => void>(() => {});

// Gives the header the look of this state while the page is shown, and the normal look again when
// the page goes away.
export function useHeaderInTheLookOf(state: RowState | undefined) {
  const tellTheState = useContext(TellTheStateOfTheOpenPageContext);
  useEffect(() => {
    tellTheState(state);
    return () => tellTheState(undefined);
  }, [tellTheState, state]);
}

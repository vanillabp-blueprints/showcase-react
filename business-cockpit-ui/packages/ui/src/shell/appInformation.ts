import { createContext, useContext } from 'react';
import type { AppInformation } from '../api/generated/cockpit-gui-api';

// The answer of `GET /app/info`, loaded once by the frame and read by every screen.
export const AppInformationContext = createContext<AppInformation | undefined>(undefined);

export function useAppInformation(): AppInformation {
  const appInformation = useContext(AppInformationContext);
  if (!appInformation) {
    throw new Error('useAppInformation is used outside of the frame, which loads the information about the application.');
  }
  return appInformation;
}

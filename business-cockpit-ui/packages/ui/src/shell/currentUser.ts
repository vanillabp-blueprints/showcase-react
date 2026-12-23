import { createContext, useContext } from 'react';
import type { User } from '../api/generated/official-gui-api';

// The user who is logged in, loaded once by the frame and read by every screen.
export const CurrentUserContext = createContext<User | undefined>(undefined);

export function useCurrentUser(): User {
  const user = useContext(CurrentUserContext);
  if (!user) {
    throw new Error('useCurrentUser is used outside of the frame, which loads the user who is logged in.');
  }
  return user;
}

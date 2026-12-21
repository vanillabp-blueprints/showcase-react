import { createContext, useContext } from 'react';

// The place in the application header where the page of an open task puts its actions. The page
// owns the task and its actions, the header only gives the room, so both stay in one React tree.
export const TaskHeaderPlaceContext = createContext<HTMLElement | null>(null);

export function useTaskHeaderPlace() {
  return useContext(TaskHeaderPlaceContext);
}

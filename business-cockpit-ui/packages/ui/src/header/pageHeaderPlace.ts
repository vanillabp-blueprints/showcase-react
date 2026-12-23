import { createContext, useContext } from 'react';

// The place in the application header where the page of an open task or case puts its actions. The
// page owns the task or the case and its actions, the header only gives the room, so both stay in
// one React tree.
export const PageHeaderPlaceContext = createContext<HTMLElement | null>(null);

export function usePageHeaderPlace() {
  return useContext(PageHeaderPlaceContext);
}

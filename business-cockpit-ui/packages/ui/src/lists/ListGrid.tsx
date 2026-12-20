import { Box, TableRow } from '@mui/material';
import type { ReactNode } from 'react';
import { lookOfTheRow, type RowState } from './rowLook';

// The scroll area of a list. It takes the height left on the screen and scrolls the rows in both
// directions. The header of the table sticks to its top, so it scrolls sideways with the rows.
//
// The room for both scroll bars is always reserved, whether the list scrolls or not. Otherwise a
// scroll bar that appears while the rows load makes the list narrower or lower, and the list draws
// itself again.
export function ListGrid({ children }: { children: ReactNode }) {
  return (
    <Box
      data-list-grid
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        scrollbarGutter: 'stable',
        overflowX: 'scroll',
      }}
    >
      {children}
    </Box>
  );
}

// One row of a list, in the look of its state. The state is also an attribute, so a test and the
// styles of a module can tell the rows apart.
interface ListRowProps {
  id: string;
  state: RowState;
  isUnread: boolean;
  isSelected: boolean;
  children: ReactNode;
}

export function ListRow({ id, state, isUnread, isSelected, children }: ListRowProps) {
  return (
    <TableRow
      data-row-id={id}
      data-row-state={state}
      data-unread={isUnread}
      selected={isSelected}
      aria-selected={isSelected}
      sx={lookOfTheRow(state, isUnread)}
    >
      {children}
    </TableRow>
  );
}

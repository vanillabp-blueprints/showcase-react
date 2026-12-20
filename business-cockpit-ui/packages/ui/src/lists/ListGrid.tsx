import { TableRow } from '@mui/material';
import type { ReactNode } from 'react';
import { lookOfTheRow, type RowState } from './rowLook';

// One row of a list, in the look of its state. The state is also an attribute, so a test and the
// styles of a module can tell the rows apart. The index of the row counts from the header row,
// which is row 1. So a screen reader names the place of the row in the whole list, not in the
// drawn part.
interface ListRowProps {
  id: string;
  // The place of the row in the whole list, from 0.
  index: number;
  state: RowState;
  isUnread: boolean;
  isSelected: boolean;
  children: ReactNode;
}

export function ListRow({ id, index, state, isUnread, isSelected, children }: ListRowProps) {
  return (
    <TableRow
      data-row-id={id}
      aria-rowindex={index + 2}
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

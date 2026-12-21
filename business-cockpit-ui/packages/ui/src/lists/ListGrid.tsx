import { TableRow } from '@mui/material';
import type { ReactNode } from 'react';
import { lookOfTheRow, type RowState } from './rowLook';
import { backgroundOfTheMarker, type RowMarker } from './rowMarkers';

// One row of a list, in the look of its state and with the colour of its marker of the live updates.
// The state and the marker are also attributes, so a test and the styles of a module can tell the
// rows apart. The index of the row counts from the header row,
// which is row 1. So a screen reader names the place of the row in the whole list, not in the
// drawn part.
interface ListRowProps {
  id: string;
  // The place of the row in the whole list, from 0.
  index: number;
  state: RowState;
  marker: RowMarker;
  isUnread: boolean;
  isSelected: boolean;
  children: ReactNode;
}

export function ListRow({ id, index, state, marker, isUnread, isSelected, children }: ListRowProps) {
  return (
    <TableRow
      data-row-id={id}
      aria-rowindex={index + 2}
      data-row-state={state}
      data-row-marker={marker}
      data-unread={isUnread}
      selected={isSelected}
      aria-selected={isSelected}
      sx={{ ...lookOfTheRow(state, isUnread), ...(backgroundOfTheMarker(marker) && { backgroundColor: backgroundOfTheMarker(marker) }) }}
    >
      {children}
    </TableRow>
  );
}

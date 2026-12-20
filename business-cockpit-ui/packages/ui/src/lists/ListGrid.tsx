import { Box } from '@mui/material';
import type { ReactNode } from 'react';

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

import { Box } from '@mui/material';
import type { ReactNode } from 'react';
import { Legend } from './Legend';

// The footer of a list. It stands below the rows, does not scroll with them and stays in sight:
// the primary filters on the left and the legend of the looks of a row on the right.
export function StatusLine({ primaryFilter }: { primaryFilter: ReactNode }) {
  return (
    <Box
      component="footer"
      data-status-line
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        paddingX: 1,
        paddingY: 0.5,
        borderTop: 1,
        borderColor: 'divider',
        flexShrink: 0,
      }}
    >
      {primaryFilter}
      <Legend />
    </Box>
  );
}

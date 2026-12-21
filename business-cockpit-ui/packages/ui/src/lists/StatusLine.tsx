import { Box } from '@mui/material';
import type { ReactNode } from 'react';
import { Legend } from './Legend';

// The footer of a list. It stands below the rows, does not scroll with them and stays in sight:
// the primary filters on the left, and on the right the button that acknowledges the changes and the
// legend of the looks of a row.
export function StatusLine({ primaryFilter, acknowledge }: { primaryFilter: ReactNode; acknowledge: ReactNode }) {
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
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {acknowledge}
        <Legend />
      </Box>
    </Box>
  );
}

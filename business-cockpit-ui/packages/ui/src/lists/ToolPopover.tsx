import { Box, Popover } from '@mui/material';
import type { ReactNode } from 'react';

// The details of a tool which needs more input, for example the search for a person. They lie
// over the rows below the tool and do not move them, so the selection stays in sight.
export function ToolPopover({ label, anchor, close, children }: { label: string; anchor: HTMLElement | null; close: () => void; children: ReactNode }) {
  return (
    <Popover
      open={anchor !== null}
      anchorEl={anchor}
      onClose={close}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      slotProps={{ paper: { role: 'dialog', 'aria-label': label } }}
    >
      <Box sx={{ padding: 2, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 280 }}>{children}</Box>
    </Popover>
  );
}

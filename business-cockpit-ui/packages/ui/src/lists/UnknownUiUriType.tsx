import { Box, Typography } from '@mui/material';
import { UI_URI_TYPES } from '@acme/bc-module-kit';

/**
 * Whether this cockpit knows how to open a row of the type. The values are a convention between
 * this user interface and its modules (`Q-UI-URI-TYPE`). A module built for another user interface
 * reports a type of its own, and the server stores it without a check.
 */
export function canBeOpenedHere(uiUriType: string | undefined): boolean {
  return (UI_URI_TYPES as readonly string[]).includes(uiUriType ?? '');
}

// The title of a row whose type this cockpit does not know. The row is shown like every other row,
// but its title is no link, and a note tells the user why.
export function UnknownUiUriType({ title, note }: { title: string; note: string }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', flexDirection: 'column' }}>
      <span>{title}</span>
      <Typography component="span" variant="caption" color="text.secondary">
        {note}
      </Typography>
    </Box>
  );
}

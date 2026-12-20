import { Box, Typography } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import { useDocumentTitle } from '../useDocumentTitle';

// The screen where the user sets up notifications. Its settings are not built yet, so for now it
// shows only its name.
export function NotificationsScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.notifications'));
  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts('screens.notifications')}
      </Typography>
    </Box>
  );
}

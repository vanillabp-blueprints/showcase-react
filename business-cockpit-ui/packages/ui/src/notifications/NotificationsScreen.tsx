import { Box, Typography } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import { useDocumentTitle } from '../useDocumentTitle';
import { NotificationSettings } from './NotificationSettings';

// The screen where the user sets up notifications. The menu has an entry for it.
export function NotificationsScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.notifications'));
  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1" sx={{ marginBottom: 2 }}>
        {texts('screens.notifications')}
      </Typography>
      <NotificationSettings />
    </Box>
  );
}

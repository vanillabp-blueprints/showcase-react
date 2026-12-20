import { Box, Typography } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import { useDocumentTitle } from '../useDocumentTitle';

// The page of one user task. The form of the workflow module is not loaded yet, so for now it
// shows only that this is a task.
export function TaskScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.task'));
  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts('screens.task')}
      </Typography>
    </Box>
  );
}

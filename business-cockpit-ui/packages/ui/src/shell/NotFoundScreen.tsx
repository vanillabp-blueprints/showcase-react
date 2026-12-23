import { Box, Typography } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import { useDocumentTitle } from '../useDocumentTitle';

// An address that names no screen, for example an old bookmark. The header with the title and the
// menu stays, so the user finds the way back.
export function NotFoundScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.notFound'));
  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts('screens.notFound')}
      </Typography>
      <Typography>{texts('screens.notFoundHint')}</Typography>
    </Box>
  );
}

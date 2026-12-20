import { Box, Typography } from '@mui/material';
import { useTexts, type TextKey } from '../i18n/i18n';
import { useDocumentTitle } from '../useDocumentTitle';

// The screen of one list. Its rows are not built yet, so for now it shows only the
// name of the list.
export function ListScreen({ name }: { name: TextKey }) {
  const texts = useTexts();
  useDocumentTitle(texts(name));
  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts(name)}
      </Typography>
    </Box>
  );
}

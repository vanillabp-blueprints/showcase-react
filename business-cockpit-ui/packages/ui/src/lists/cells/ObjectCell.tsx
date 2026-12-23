import { Box, Tooltip } from '@mui/material';
import { useTexts } from '../../i18n/i18n';

// A column without a type, or of the type `value`, whose value is an object. The cockpit cannot
// draw it, so it says that the column needs a type instead of `[object Object]`.
export function ObjectCell({ path }: { path: string }) {
  const texts = useTexts();
  return (
    <Tooltip title={texts('cells.needsATypeHint', { path })}>
      <Box component="span" data-needs-a-type sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
        {texts('cells.needsAType')}
      </Box>
    </Tooltip>
  );
}

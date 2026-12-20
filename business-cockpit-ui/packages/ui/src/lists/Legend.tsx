import { Box, Stack, Typography, useTheme } from '@mui/material';
import type { ReactNode } from 'react';
import { useTexts, type TextKey } from '../i18n/i18n';
import { rowColoursOf } from './rowColours';

function Entry({ textKey, sample }: { textKey: TextKey; sample: ReactNode }) {
  const texts = useTexts();
  return (
    <Stack direction="row" spacing={0.5} component="li" data-legend={textKey} sx={{ alignItems: 'center' }}>
      {sample}
      <Typography variant="caption">{texts(textKey)}</Typography>
    </Stack>
  );
}

function Swatch({ colour }: { colour: string }) {
  return <Box aria-hidden sx={{ width: 14, height: 14, borderRadius: 0.5, backgroundColor: colour, border: 1, borderColor: 'divider' }} />;
}

// The sample of a look that changes the text: a short word drawn like the title of such a row.
function TextSample({ background, colour, struckThrough }: { background?: string; colour?: string; struckThrough?: boolean }) {
  const texts = useTexts();
  return (
    <Box
      aria-hidden
      component="span"
      sx={{
        paddingX: 0.5,
        borderRadius: 0.5,
        backgroundColor: background,
        color: colour,
        textDecoration: struckThrough ? 'line-through' : 'none',
        fontSize: 'caption.fontSize',
      }}
    >
      {texts('legend.sample')}
    </Box>
  );
}

// The legend on the right of the status line. It explains the colours of a new, a changed and a
// removed row, and the looks of a completed, a cancelled and a suspended row.
export function Legend() {
  const texts = useTexts();
  const colours = rowColoursOf(useTheme());
  return (
    <Stack
      direction="row"
      spacing={1.5}
      component="ul"
      aria-label={texts('legend.title')}
      sx={{ margin: 0, padding: 0, listStyle: 'none', flexWrap: 'wrap' }}
    >
      <Entry textKey="legend.new" sample={<Swatch colour={colours.new} />} />
      <Entry textKey="legend.changed" sample={<Swatch colour={colours.changed} />} />
      <Entry textKey="legend.removed" sample={<Swatch colour={colours.removed} />} />
      <Entry textKey="legend.completed" sample={<TextSample background={colours.ended} />} />
      <Entry textKey="legend.cancelled" sample={<TextSample background={colours.ended} struckThrough />} />
      <Entry textKey="legend.suspended" sample={<TextSample colour={colours.suspendedText} />} />
    </Stack>
  );
}

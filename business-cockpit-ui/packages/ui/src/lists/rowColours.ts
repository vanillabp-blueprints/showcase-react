import { alpha, type Theme } from '@mui/material';

// The colours of the rows of `Q-THEME`. The design system has none, so they are the defaults of MUI:
// a new, a changed and a removed row get the colour of success, warning and error as a background,
// an ended row a grey, and a suspended row the lighter colour of the text. Each has a light and a
// dark form.
export function rowColoursOf(theme: Theme) {
  const isDark = theme.palette.mode === 'dark';
  const opacity = isDark ? 0.24 : 0.12;
  return {
    new: alpha(theme.palette.success.main, opacity),
    changed: alpha(theme.palette.warning.main, opacity),
    removed: alpha(theme.palette.error.main, opacity),
    ended: isDark ? theme.palette.grey[800] : theme.palette.grey[200],
    suspendedText: theme.palette.text.secondary,
  };
}

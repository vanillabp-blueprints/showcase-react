import { createTheme, type Theme } from '@mui/material/styles';
import { colors, fonts, radii, spacingUnitInPixels, type ThemeColors } from '@acme/bc-theme';

export type Look = 'light' | 'dark';

// MUI computes shades and contrast colours from plain values, so it takes the values of the theme
// library, not its custom properties. Both come from the same design system.
export function muiThemeFor(look: Look): Theme {
  const themeColors: ThemeColors = colors[look];
  return createTheme({
    palette: {
      mode: look,
      primary: { main: themeColors.primary, dark: themeColors.primaryHover, contrastText: themeColors.onPrimary },
      secondary: { main: themeColors.accentText, contrastText: themeColors.background },
      background: { default: themeColors.background, paper: themeColors.background },
      text: { primary: themeColors.text, secondary: themeColors.textMuted },
      divider: themeColors.border,
    },
    typography: {
      fontFamily: fonts.body,
      fontWeightRegular: fonts.weightRegular,
      // Carlito has no medium weight, so text MUI draws in medium is drawn bold.
      fontWeightMedium: fonts.weightBold,
      fontWeightBold: fonts.weightBold,
    },
    shape: { borderRadius: radii.small },
    // MUI counts space in steps of two units of the design system, 8 pixels.
    spacing: 2 * spacingUnitInPixels,
  });
}
